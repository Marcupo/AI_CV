#!/usr/bin/env python3
"""JobRoom Scraper — Autonomous job collector for storage/jobs.db.

This script is designed to be run independently (cron / Task Scheduler),
NOT imported by FastAPI. It writes directly to storage/jobs.db using the
jobs_database module.

Usage:
    python scrapers/jobroom_scraper.py --query "Développeur Python" --location "Genève"
    python scrapers/jobroom_scraper.py --query "Data Engineer" --max-scrolls 5

Target: Swiss SECO JobRoom public search API.
"""

import argparse
import asyncio
import logging
import random
import re
import sys
import uuid
import html
from pathlib import Path

# Ensure the parent directory (backend/) is on sys.path so we can import
# jobs_database when running this file as a standalone script.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from jobs_database import init_jobs_db, upsert_job, purge_expired_jobs, log_scraper_run
from playwright.async_api import async_playwright

try:
    from playwright_stealth import stealth_async
except ImportError:
    stealth_async = None
    logging.getLogger(__name__).warning("playwright_stealth missing. Running without stealth.")


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger(__name__)


class JobRoomScraper:
    """Stealth Playwright Scraper for JobRoom API via Network Interception."""

    def __init__(self):
        self.api_responses = []

    def _parse_job(self, raw: dict) -> dict | None:
        """Extract a normalized job dict from a raw JobRoom result (new schema)."""
        ad = raw.get("jobAdvertisement")
        if not ad:
            return None
            
        job_id = ad.get("id") or str(uuid.uuid4())
        
        content = ad.get("jobContent", {})
        descriptions = content.get("jobDescriptions", [])
        title = descriptions[0].get("title", "") if descriptions else ""
        if title:
            title = re.sub(r'<[^>]+>', '', title)
            title = html.unescape(title)
        if not title:
            return None

        # Utilisation systématique de l'URL canonique JobRoom
        url = f"https://www.job-room.ch/job-search/{job_id}"

        loc_obj = content.get("location") or {}
        parts = [loc_obj.get("city", ""), loc_obj.get("cantonCode", "")]
        location_str = ", ".join(p for p in parts if p)

        company = content.get("company") or {}
        company_name = company.get("name", "")
        if company_name:
            company_name = re.sub(r'<[^>]+>', '', company_name)
            company_name = html.unescape(company_name)

        pub = ad.get("publication") or {}
        published_at = pub.get("startDate", "")

        return {
            "job_id": str(job_id),
            "title": title,
            "url": url,
            "location": location_str,
            "company": company_name or None,
            "source": "JobRoom",
            "published_at": published_at,
        }

    async def _handle_response(self, response):
        """Playwright network response interceptor."""
        if "/jobAdvertisements/_search" in response.url and response.request.method == "POST":
            try:
                json_data = await response.json()
                # Ensure it's the expected format (a list of job ads or equivalent wrapper)
                # Note: Previous requests API returned a direct list. Let's assume it still does or we append it.
                if isinstance(json_data, list):
                    self.api_responses.append(json_data)
                elif isinstance(json_data, dict) and "content" in json_data:
                    # In case the new API payload is paginated under a key like 'content'
                    self.api_responses.append(json_data["content"])
                else:
                    self.api_responses.append(json_data)
            except Exception as e:
                logger.debug("Failed to parse intercepted response as JSON: %s", e)

    async def scrape(self, query: str, location: str, max_scrolls: int) -> dict:
        """Run the extraction asynchronously."""
        logger.info("[Playwright] Starting Stealth + Network Interception scraper...")
        
        total_fetched = 0
        total_inserted = 0
        
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            context = await browser.new_context(
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36",
                viewport={"width": 1280, "height": 800}
            )
            page = await context.new_page()
            
            if stealth_async:
                await stealth_async(page)
                
            page.on("response", self._handle_response)

            logger.info("[Playwright] Navigating to job-search page...")
            try:
                await page.goto("https://www.job-room.ch/jobs", wait_until="networkidle", timeout=30000)
                await page.wait_for_timeout(3000)

                # Fill inputs and trigger search
                if query:
                    await page.fill('input[id*="keywords.placeholder"]', query)
                if location:
                    await page.fill('input[id*="localities.placeholder"]', location)
                
                await page.click('button.search-button')
                await page.wait_for_timeout(5000)
                
            except Exception as e:
                logger.error("[Playwright] Failed during initial navigation/search: %s", e)
                await browser.close()
                return {"total_fetched": total_fetched, "total_inserted": total_inserted, "total_purged": 0}

            # Scroll Loop for infinite loading
            for current_scroll in range(max_scrolls):
                logger.info("[Playwright] Processing scroll %d/%d", current_scroll + 1, max_scrolls)
                
                # Wait for any API response to be intercepted
                wait_time = 0
                while not self.api_responses and wait_time < 15:
                    await asyncio.sleep(1)
                    wait_time += 1
                    
                if not self.api_responses:
                    logger.warning("[Playwright] No valid API response intercepted for scroll %d. End of results reached.", current_scroll + 1)
                    break
                    
                data = self.api_responses.pop(0)
                
                if not isinstance(data, list):
                    logger.warning("[Playwright] Intercepted data is not a list. Type: %s", type(data))
                    break
                    
                if not data:
                    logger.info("[Playwright] Empty jobs list returned by API. End of results.")
                    break
                    
                for raw_job in data:
                    parsed = self._parse_job(raw_job)
                    if parsed:
                        total_fetched += 1
                        if upsert_job(**parsed):
                            total_inserted += 1

                # If we're not on the last scroll, scroll down to trigger next load
                if current_scroll < max_scrolls - 1:
                    self.api_responses.clear()
                    
                    logger.info("[Playwright] Scrolling to the bottom to load more results...")
                    await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
                    
                    # Random delay to simulate human workflow and allow API request to trigger
                    await asyncio.sleep(random.uniform(1.5, 3.0))

            await browser.close()
            
        return {
            "total_fetched": total_fetched,
            "total_inserted": total_inserted,
        }

def run(query: str = "Développeur", location: str = "", max_scrolls: int = 3) -> dict:
    """Module-level entry point for API and Cron."""
    
    # FIX WINDOWS SUBPROCESS: Force ProactorEventLoopPolicy in secondary threads
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

    init_jobs_db()
    
    scraper = JobRoomScraper()
    
    # Run the async extraction in a safe manner depending on the current context.
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None

    if loop and loop.is_running():
        # If there's already a running loop (e.g. FastAPI event loop and we block it or nest it)
        try:
            import nest_asyncio
            nest_asyncio.apply()
        except ImportError:
            logging.getLogger(__name__).warning("nest_asyncio not installed. This may fail if run in a running loop.")
        
    results = asyncio.run(scraper.scrape(query=query, location=location, max_scrolls=max_scrolls))

    purged = purge_expired_jobs(days=30)
    if purged:
        logger.info("Purged %d expired listings", purged)

    total_inserted = results.get("total_inserted", 0)
    total_fetched = results.get("total_fetched", 0)

    summary = {
        "total_fetched": total_fetched,
        "total_inserted": total_inserted,
        "total_purged": purged or 0,
    }
    
    logger.info("Scraper run complete: %s", summary)

    if total_inserted > 0:
        log_scraper_run(status="success", jobs_added=total_inserted)
    else:
        log_scraper_run(status="warning", jobs_added=0)

    return summary


# ── CLI ───────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="JobRoom scraper — fetch Swiss job listings")
    parser.add_argument("--query", "-q", type=str, default="Développeur", help="Search keywords")
    parser.add_argument("--location", "-l", type=str, default="", help="Location filter")
    parser.add_argument("--max-scrolls", "--max-pages", "-p", dest="max_scrolls", type=int, default=3, help="Max scrolls (conceptually pages) to fetch")
    args = parser.parse_args()

    run(query=args.query, location=args.location, max_scrolls=args.max_scrolls)
