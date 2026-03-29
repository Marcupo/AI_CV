"""
Standalone HTML extraction for job posting URLs.

Shared by the FastAPI route ``GET /jobs/{id}/details`` **and** the CLI debug
harness ``debug_extractor.py``.  Keeping the logic in one place avoids
duplication and makes it easy to test in isolation.

Strategy
--------
1. **Fast path** (``_extract_fast``) — lightweight ``requests`` + BeautifulSoup
   call with random browser-profile rotation.  ~95 % of pages are served fine.
2. **Stealth fallback** (``_extract_stealth``) — headless Chromium via
   Playwright with the *playwright-stealth* plugin.  Activated automatically
   when the fast path returns an error **or** suspiciously short text (< 250
   chars), which usually signals a SPA shell or a WAF challenge page.
"""

from __future__ import annotations

import logging
import random
from typing import Optional

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Realistic browser profiles — rotated at random on every request so that
# basic WAF / bot-detection layers see varied fingerprints instead of the
# same static User-Agent string.
# ---------------------------------------------------------------------------
BROWSER_PROFILES: list[dict[str, str]] = [
    # ── Profile 1: Chrome 124 · Windows 11 ──────────────────────────────
    {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/124.0.0.0 Safari/537.36"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,fr;q=0.8,de;q=0.7",
        "Accept-Encoding": "gzip, deflate, br",
        "Sec-Ch-Ua": '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
        "Sec-Ch-Ua-Mobile": "?0",
        "Sec-Ch-Ua-Platform": '"Windows"',
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
        "Upgrade-Insecure-Requests": "1",
        "Cache-Control": "max-age=0",
    },
    # ── Profile 2: Firefox 125 · macOS ──────────────────────────────────
    {
        "User-Agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:125.0) "
            "Gecko/20100101 Firefox/125.0"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7",
        "Accept-Encoding": "gzip, deflate, br",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
        "Upgrade-Insecure-Requests": "1",
        "DNT": "1",
        "Connection": "keep-alive",
    },
    # ── Profile 3: Safari 17.4 · macOS Sonoma ───────────────────────────
    {
        "User-Agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/605.1.15 (KHTML, like Gecko) "
            "Version/17.4 Safari/605.1.15"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "de-CH,de;q=0.9,fr-CH;q=0.8,en;q=0.7",
        "Accept-Encoding": "gzip, deflate, br",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Connection": "keep-alive",
    },
    # ── Profile 4: Chrome 124 · Android (Mobile) ────────────────────────
    {
        "User-Agent": (
            "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/124.0.0.0 Mobile Safari/537.36"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
        "Accept-Language": "en-GB,en;q=0.9,fr;q=0.8",
        "Accept-Encoding": "gzip, deflate, br",
        "Sec-Ch-Ua": '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
        "Sec-Ch-Ua-Mobile": "?1",
        "Sec-Ch-Ua-Platform": '"Android"',
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
        "Upgrade-Insecure-Requests": "1",
    },
]

# Minimum character count below which we consider the extraction as a likely
# empty SPA shell and trigger the Playwright fallback.
_MIN_TEXT_LENGTH = 250


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _clean_html(raw_html: str) -> str:
    """Parse *raw_html* with BeautifulSoup, strip noise, and return clean text."""
    try:
        from bs4 import BeautifulSoup
    except ImportError as exc:
        raise ImportError(
            "beautifulsoup4 is required for HTML extraction. "
            "Install it with:  pip install beautifulsoup4 lxml"
        ) from exc

    soup = BeautifulSoup(raw_html, "lxml")

    for tag in soup(["script", "style", "nav", "footer", "header", "aside"]):
        tag.decompose()

    main = soup.find("main") or soup.find("article") or soup.find("body")
    return (
        main.get_text(separator="\n", strip=True)
        if main
        else soup.get_text(separator="\n", strip=True)
    )


async def _extract_fast(url: str) -> dict:
    """Fast path — plain HTTP request with browser-profile rotation.

    ATTENTION TECHNIQUE: Les URLs JobRoom nécessitent un rendu JavaScript.
    Le Fast Path échouera silencieusement et délèguera au Stealth Path.

    Keeps exactly the same behaviour as the original ``extract_job_details``:
    random profile, 10 s timeout, BeautifulSoup cleaning.
    """
    if "job-room.ch" in url:
        logger.info("Skipping fast path for JobRoom URL, JS required")
        return {"text": None, "error": "js_required_jobroom", "status_code": None}

    try:
        import requests as req

        profile = random.choice(BROWSER_PROFILES)

        resp = req.get(url, headers=profile, timeout=10.0)
        resp.raise_for_status()

        text = _clean_html(resp.text)
        return {"text": text, "error": None}

    except Exception as exc:
        # Distinguish timeouts from other HTTP errors
        import requests as req  # noqa: F811 — re-import safe (cached)

        if isinstance(exc, req.exceptions.Timeout):
            logger.warning("Fast path timeout for %s", url)
            return {"text": None, "error": "timeout", "status_code": 408}

        status_code: Optional[int] = None
        if hasattr(exc, "response") and exc.response is not None:
            status_code = exc.response.status_code

        logger.warning("Fast path failed for %s: %s", url, exc)
        return {"text": None, "error": "proxy_failed", "status_code": status_code}


async def _extract_stealth(url: str) -> dict:
    """Stealth fallback — headless Chromium with playwright-stealth plugin.

    Used when the fast path returns an error or suspiciously short text,
    which usually indicates a SPA waiting for JS or a WAF challenge page.
    """
    from playwright.async_api import async_playwright
    from playwright_stealth import stealth_async

    browser = None
    try:
        pw = await async_playwright().start()
        browser = await pw.chromium.launch(headless=True)
        context = await browser.new_context()
        page = await context.new_page()
        await stealth_async(page)

        await page.goto(url, wait_until="domcontentloaded", timeout=15000)
        # Give JS frameworks (React / Angular / Vue) time to hydrate the DOM
        await page.wait_for_timeout(1000)

        html = await page.content()
        text = _clean_html(html)

        return {"text": text, "error": None}

    except Exception as exc:
        logger.warning("Stealth fallback failed for %s: %s", url, exc)
        return {"text": None, "error": "stealth_failed", "details": str(exc)}

    finally:
        if browser is not None:
            await browser.close()


# ---------------------------------------------------------------------------
# Public API (signature unchanged)
# ---------------------------------------------------------------------------

async def extract_job_details(url: str) -> dict:
    """Fetch *url* and return a standardised extraction result.

    The function tries the lightweight HTTP fast path first.  If that fails
    (error **or** very short text indicating a SPA / WAF block), it
    transparently falls back to a headless Chromium session with stealth
    patches applied.

    Returns
    -------
    dict
        On success::

            {"text": "<cleaned page text>", "error": None}

        On fast-path failure (timeout)::

            {"text": None, "error": "timeout", "status_code": 408}

        On fast-path failure (other)::

            {"text": None, "error": "proxy_failed", "status_code": <int|None>}

        On stealth failure::

            {"text": None, "error": "stealth_failed", "details": "<message>"}
    """
    result = await _extract_fast(url)

    # Decide whether the fast-path result is good enough
    needs_fallback = (
        result["error"] is not None
        or (result["text"] is not None and len(result["text"]) < _MIN_TEXT_LENGTH)
    )

    if needs_fallback:
        logger.warning("Fallback Playwright triggered for %s", url)
        return await _extract_stealth(url)

    return result
