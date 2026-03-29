"""
End-to-end integration tests — Job Hunter module.

Covers:
  • Database: insert + FTS5 search round-trip
  • Extraction Fast Path: mock ``requests.get``, verify orchestration
  • Extraction Stealth Fallback: 403 / short-text triggers Playwright path
  • Scraper Logging: insert + retrieve round-trip

All tests use a **temporary SQLite database** (``tmp_path``) so they never
touch the production ``storage/jobs.db``.

Run::

    cd backend
    python -m pytest tests/test_job_hunter_e2e.py -v
"""

from __future__ import annotations

import importlib
import sqlite3
import sys
import uuid
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio  # noqa: F401 — registers the plugin

# ── Ensure backend/ is on sys.path ─────────────────────────────────────────
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from jobs_database import (
    init_jobs_db,
    upsert_job,
    search_jobs,
    log_scraper_run,
    get_latest_scraper_status,
)

# Detect bs4 availability — some tests need it, others can mock around it.
_HAS_BS4 = importlib.util.find_spec("bs4") is not None


# ── Fixtures ──────────────────────────────────────────────────────────────────


@pytest.fixture(autouse=True)
def _redirect_jobs_db(tmp_path, monkeypatch):
    """Redirect ``_jobs_db_path`` to a fresh temp DB for every test."""
    temp_db = tmp_path / "jobs_test.db"
    monkeypatch.setattr(
        "jobs_database._jobs_db_path",
        lambda: temp_db,
    )
    # Initialise schema
    init_jobs_db()
    return temp_db


# ===========================================================================
# 1.  DATABASE — FTS5
# ===========================================================================


class TestDatabaseFTS5:
    """Insert mock jobs and verify FTS5 full-text search."""

    def test_fts5_insert_and_search(self):
        """A job inserted via ``upsert_job`` is found by FTS5 title search."""
        job_id = str(uuid.uuid4())
        upsert_job(
            job_id=job_id,
            title="Développeur Python Senior",
            url=f"https://example.com/{job_id}",
            location="Genève",
            company="TestCorp",
            source="TestSource",
        )

        result = search_jobs(query="Python", location="", limit=50, offset=0)
        assert result["total"] >= 1
        ids = [j["id"] for j in result["results"]]
        assert job_id in ids

    def test_fts5_search_by_location(self):
        """FTS5 location filter returns the correct job."""
        job_id = str(uuid.uuid4())
        upsert_job(
            job_id=job_id,
            title="Data Engineer",
            url=f"https://example.com/{job_id}",
            location="Zürich",
            company="AlpineTech",
            source="TestSource",
        )

        result = search_jobs(query="", location="Zürich", limit=50, offset=0)
        assert result["total"] >= 1
        ids = [j["id"] for j in result["results"]]
        assert job_id in ids

    def test_fts5_no_false_positive(self):
        """Searching an unrelated term returns zero results."""
        upsert_job(
            job_id=str(uuid.uuid4()),
            title="Développeur Python",
            url="https://example.com/unique-url-432",
            location="Berne",
        )

        result = search_jobs(query="Astronaut", location="", limit=50, offset=0)
        assert result["total"] == 0

    def test_upsert_idempotent(self):
        """Duplicate URL insertion is silently skipped (no error)."""
        job_id = str(uuid.uuid4())
        url = "https://example.com/dup-test"
        assert upsert_job(job_id=job_id, title="Job A", url=url) is True
        assert upsert_job(job_id=str(uuid.uuid4()), title="Job B", url=url) is False


# ===========================================================================
# 2.  EXTRACTION — FAST PATH
# ===========================================================================


class TestExtractFast:
    """Mock ``requests.get`` and validate the fast extraction path.

    ``_clean_html`` is mocked to avoid a hard dependency on ``bs4`` in CI.
    This isolates the test to the HTTP orchestration logic only.
    """

    @pytest.mark.asyncio
    async def test_extract_fast_happy_path(self):
        """Fast path returns cleaned text when request succeeds."""
        import requests as req_module

        mock_resp = MagicMock()
        mock_resp.text = "<html><body><main>Job details here</main></body></html>"
        mock_resp.raise_for_status = MagicMock()

        with patch.object(req_module, "get", return_value=mock_resp), \
             patch("scrapers.extractor._clean_html", return_value="Job details here"):
            from scrapers.extractor import _extract_fast
            result = await _extract_fast("https://example.com/job/123")

        assert result["error"] is None
        assert result["text"] == "Job details here"

    @pytest.mark.asyncio
    async def test_extract_fast_timeout(self):
        """Fast path returns 'timeout' error on request timeout."""
        import requests as req_module

        with patch.object(
            req_module, "get", side_effect=req_module.exceptions.Timeout("timed out")
        ):
            from scrapers.extractor import _extract_fast
            result = await _extract_fast("https://example.com/slow")

        assert result["error"] == "timeout"
        assert result["text"] is None
        assert result.get("status_code") == 408

    @pytest.mark.asyncio
    async def test_extract_fast_403(self):
        """Fast path returns 'proxy_failed' on HTTP 403."""
        import requests as req_module

        mock_resp = MagicMock()
        mock_resp.status_code = 403
        error = req_module.exceptions.HTTPError(response=mock_resp)

        with patch.object(req_module, "get", side_effect=error):
            from scrapers.extractor import _extract_fast
            result = await _extract_fast("https://example.com/blocked")

        assert result["error"] == "proxy_failed"
        assert result["text"] is None


@pytest.mark.skipif(not _HAS_BS4, reason="beautifulsoup4 not installed")
class TestCleanHTML:
    """Unit tests for the ``_clean_html`` helper (requires bs4)."""

    def test_removes_noise_tags(self):
        """Script, style, nav, footer, header, aside tags are stripped."""
        from scrapers.extractor import _clean_html

        html = "<body><script>x</script><style>b{}</style><nav>N</nav><main>Content</main><footer>F</footer></body>"
        text = _clean_html(html)
        assert "Content" in text
        assert "x" not in text
        assert "b{}" not in text
        assert "N" not in text
        assert "F" not in text

    def test_prefers_main_tag(self):
        """Text is extracted from <main> when present."""
        from scrapers.extractor import _clean_html

        html = "<body><div>Outside</div><main>Inside Main</main></body>"
        text = _clean_html(html)
        assert "Inside Main" in text


# ===========================================================================
# 3.  EXTRACTION — STEALTH FALLBACK
# ===========================================================================


class TestExtractStealthFallback:
    """Verify that ``extract_job_details`` triggers the stealth fallback."""

    @pytest.mark.asyncio
    async def test_fallback_on_http_error(self):
        """If fast path returns an error, stealth fallback is triggered."""
        import requests as req_module

        mock_403 = MagicMock()
        mock_403.status_code = 403
        http_error = req_module.exceptions.HTTPError(response=mock_403)

        with patch.object(req_module, "get", side_effect=http_error), \
             patch(
                "scrapers.extractor._extract_stealth",
                new_callable=AsyncMock,
                return_value={"text": "Stealth content here", "error": None},
             ) as mock_stealth:
            from scrapers.extractor import extract_job_details
            result = await extract_job_details("https://example.com/spa")

        mock_stealth.assert_called_once_with("https://example.com/spa")
        assert result["error"] is None
        assert result["text"] == "Stealth content here"

    @pytest.mark.asyncio
    async def test_fallback_on_short_text(self):
        """If fast path returns text shorter than _MIN_TEXT_LENGTH, stealth is triggered."""
        import requests as req_module
        from scrapers.extractor import _MIN_TEXT_LENGTH

        mock_resp = MagicMock()
        mock_resp.text = "<html><body><div id='app'></div></body></html>"
        mock_resp.raise_for_status = MagicMock()

        # _clean_html returns short text (simulates SPA shell)
        with patch.object(req_module, "get", return_value=mock_resp), \
             patch("scrapers.extractor._clean_html", return_value="Loading..."), \
             patch(
                "scrapers.extractor._extract_stealth",
                new_callable=AsyncMock,
                return_value={"text": "Full rendered content " * 30, "error": None},
             ) as mock_stealth:
            from scrapers.extractor import extract_job_details
            result = await extract_job_details("https://example.com/spa-app")

        mock_stealth.assert_called_once()
        assert result["error"] is None
        assert len(result["text"]) >= _MIN_TEXT_LENGTH

    @pytest.mark.asyncio
    async def test_stealth_failure_propagates(self):
        """If both fast AND stealth fail, stealth error is returned."""
        import requests as req_module

        with patch.object(
            req_module, "get", side_effect=req_module.exceptions.Timeout("timeout")
        ), patch(
            "scrapers.extractor._extract_stealth",
            new_callable=AsyncMock,
            return_value={"text": None, "error": "stealth_failed", "details": "Browser crash"},
        ):
            from scrapers.extractor import extract_job_details
            result = await extract_job_details("https://example.com/dead")

        assert result["error"] == "stealth_failed"
        assert result["text"] is None


# ===========================================================================
# 4.  SCRAPER LOGGING
# ===========================================================================


class TestScraperLog:
    """Validate scraper log insertion and retrieval."""

    def test_insert_and_retrieve_success(self):
        """``log_scraper_run`` stores an entry retrievable by ``get_latest_scraper_status``."""
        log_id = log_scraper_run(status="success", jobs_added=42)
        assert log_id  # non-empty UUID string

        latest = get_latest_scraper_status()
        assert latest is not None
        assert latest["id"] == log_id
        assert latest["status"] == "success"
        assert latest["jobs_added"] == 42
        assert latest["error_message"] is None

    def test_insert_error_with_message(self):
        """Error logs store the error message correctly."""
        log_scraper_run(status="error", jobs_added=0, error_message="Connection refused")

        latest = get_latest_scraper_status()
        assert latest is not None
        assert latest["status"] == "error"
        assert latest["error_message"] == "Connection refused"

    def test_latest_returns_most_recent(self):
        """``get_latest_scraper_status`` returns the most recent entry."""
        import time

        log_scraper_run(status="error", jobs_added=0, error_message="old")
        time.sleep(1.1)  # SQLite has second-level precision on datetime('now')
        log_id_2 = log_scraper_run(status="success", jobs_added=10)

        latest = get_latest_scraper_status()
        assert latest is not None
        assert latest["id"] == log_id_2
        assert latest["status"] == "success"

    def test_no_logs_returns_none(self):
        """``get_latest_scraper_status`` returns None when table is empty."""
        latest = get_latest_scraper_status()
        assert latest is None


# ===========================================================================
# Runner
# ===========================================================================


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
