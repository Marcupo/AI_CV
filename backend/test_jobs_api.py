"""
Integration tests for Job Hunter endpoints (GET /jobs, GET /jobs/{id}/details).

Tests:
- GET /jobs — empty results, FTS search, pagination
- GET /jobs/{id}/details — not found, proxy failure mock
- purge_expired_jobs — TTL cleanup
"""

import sys
import uuid
from pathlib import Path
from unittest.mock import patch, MagicMock

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parent))

from api import app
from jobs_database import init_jobs_db, upsert_job, purge_expired_jobs, _jobs_db_path

# ── Ensure DB is initialized before any test seeds data ────────────────────────

init_jobs_db()

# ── Shared client ──────────────────────────────────────────────────────────────

client = TestClient(app, raise_server_exceptions=False)


# ── Helpers ────────────────────────────────────────────────────────────────────


def _seed_job(**overrides) -> str:
    """Insert a test job and return its ID."""
    job_id = overrides.pop("job_id", str(uuid.uuid4()))
    defaults = {
        "job_id": job_id,
        "title": "Développeur Python Senior",
        "url": f"https://example.com/jobs/{job_id}",
        "location": "Genève",
        "company": "SwissTech SA",
        "source": "JobRoom",
        "published_at": "2026-03-20T10:00:00",
    }
    defaults.update(overrides)
    upsert_job(**defaults)
    return job_id


# ── GET /jobs ──────────────────────────────────────────────────────────────────


class TestGetJobs:

    def test_returns_200_with_empty_results(self):
        """GET /jobs returns 200 even with no data."""
        response = client.get("/jobs")
        assert response.status_code == 200
        data = response.json()
        assert "results" in data
        assert "total" in data
        assert isinstance(data["results"], list)

    def test_returns_matching_jobs_by_title(self):
        """GET /jobs?query=Python returns jobs with 'Python' in title."""
        jid = _seed_job(title="Développeur Python Senior", location="Zurich")
        try:
            response = client.get("/jobs", params={"query": "Python"})
            assert response.status_code == 200
            data = response.json()
            titles = [j["title"] for j in data["results"]]
            assert any("Python" in t for t in titles)
        finally:
            # Cleanup
            import sqlite3
            conn = sqlite3.connect(str(_jobs_db_path()))
            conn.execute("DELETE FROM job_listings WHERE id = ?", (jid,))
            conn.commit()
            conn.close()

    def test_returns_matching_jobs_by_location(self):
        """GET /jobs?location=Genève returns jobs in Genève."""
        jid = _seed_job(title="Data Engineer", location="Genève")
        try:
            response = client.get("/jobs", params={"location": "Genève"})
            assert response.status_code == 200
            data = response.json()
            locations = [j["location"] for j in data["results"]]
            assert any("Genève" in loc for loc in locations)
        finally:
            import sqlite3
            conn = sqlite3.connect(str(_jobs_db_path()))
            conn.execute("DELETE FROM job_listings WHERE id = ?", (jid,))
            conn.commit()
            conn.close()

    def test_pagination_limit_offset(self):
        """GET /jobs with limit=1&offset=0 returns at most 1 result."""
        jid1 = _seed_job(title="Job A", url="https://example.com/a")
        jid2 = _seed_job(title="Job B", url="https://example.com/b")
        try:
            response = client.get("/jobs", params={"limit": 1, "offset": 0})
            assert response.status_code == 200
            data = response.json()
            assert len(data["results"]) <= 1
        finally:
            import sqlite3
            conn = sqlite3.connect(str(_jobs_db_path()))
            conn.execute("DELETE FROM job_listings WHERE id IN (?, ?)", (jid1, jid2))
            conn.commit()
            conn.close()


# ── GET /jobs/{id}/details ─────────────────────────────────────────────────────


class TestGetJobDetails:

    def test_returns_404_for_nonexistent_job(self):
        """GET /jobs/{id}/details returns 404 for unknown ID."""
        response = client.get("/jobs/nonexistent-uuid-xyz/details")
        assert response.status_code == 404

    def test_returns_proxy_failed_on_request_error(self):
        """GET /jobs/{id}/details returns proxy_failed when scrape fails."""
        jid = _seed_job(title="Test Job", url="https://blocked.example.com/job")
        try:
            # Mock requests.get to raise an exception
            import requests as req_mod
            with patch.object(req_mod, "get", side_effect=Exception("403 Forbidden")):
                response = client.get(f"/jobs/{jid}/details")
            assert response.status_code == 200
            data = response.json()
            assert data.get("error") == "proxy_failed"
            assert "blocked.example.com" in data.get("url", "")
        finally:
            import sqlite3
            conn = sqlite3.connect(str(_jobs_db_path()))
            conn.execute("DELETE FROM job_listings WHERE id = ?", (jid,))
            conn.commit()
            conn.close()


# ── purge_expired_jobs ─────────────────────────────────────────────────────────


class TestPurgeExpiredJobs:

    def test_purges_old_listings(self):
        """purge_expired_jobs removes listings older than N days."""
        import sqlite3

        jid = str(uuid.uuid4())
        conn = sqlite3.connect(str(_jobs_db_path()))
        # Insert with an old scraped_at
        conn.execute(
            """
            INSERT INTO job_listings (id, title, url, location, source, scraped_at)
            VALUES (?, 'Old Job', ?, 'Berne', 'Test', datetime('now', '-60 days'))
            """,
            (jid, f"https://example.com/{jid}"),
        )
        conn.commit()
        conn.close()

        deleted = purge_expired_jobs(days=30)
        assert deleted >= 1

        conn = sqlite3.connect(str(_jobs_db_path()))
        row = conn.execute(
            "SELECT id FROM job_listings WHERE id = ?", (jid,)
        ).fetchone()
        conn.close()
        assert row is None


# ── Scraper Logging ────────────────────────────────────────────────────────────


def _clear_scraper_logs():
    """Delete all rows from scraper_logs to isolate tests."""
    import sqlite3
    conn = sqlite3.connect(str(_jobs_db_path()))
    conn.execute("DELETE FROM scraper_logs")
    conn.commit()
    conn.close()


class TestLogScraperRun:

    def setup_method(self):
        _clear_scraper_logs()

    def test_log_and_retrieve(self):
        """log_scraper_run creates a row that get_latest_scraper_status retrieves."""
        from jobs_database import log_scraper_run, get_latest_scraper_status

        log_id = log_scraper_run(status="success", jobs_added=42)
        assert log_id  # non-empty string

        latest = get_latest_scraper_status()
        assert latest is not None
        assert latest["id"] == log_id
        assert latest["status"] == "success"
        assert latest["jobs_added"] == 42
        assert latest["error_message"] is None

    def test_log_error_with_message(self):
        """log_scraper_run stores error messages."""
        from jobs_database import log_scraper_run, get_latest_scraper_status

        log_scraper_run(status="error", jobs_added=0, error_message="Connection timeout")
        latest = get_latest_scraper_status()
        assert latest is not None
        assert latest["status"] == "error"
        assert latest["error_message"] == "Connection timeout"


# ── GET /jobs/status ───────────────────────────────────────────────────────────


class TestScraperStatus:

    def setup_method(self):
        _clear_scraper_logs()

    def test_returns_204_when_no_runs(self):
        """GET /jobs/status returns 204 when no scraper runs exist."""
        response = client.get("/jobs/status")
        assert response.status_code == 204

    def test_returns_200_after_log(self):
        """GET /jobs/status returns 200 with data after a log entry."""
        from jobs_database import log_scraper_run

        log_scraper_run(status="warning", jobs_added=0)
        response = client.get("/jobs/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "warning"
        assert data["jobs_added"] == 0

    def test_returns_latest_run(self):
        """GET /jobs/status returns the most recent log entry."""
        from jobs_database import log_scraper_run
        import time

        log_scraper_run(status="error", jobs_added=0, error_message="old error")
        time.sleep(1.1)  # Ensure different run_date (SQLite second-level precision)
        log_scraper_run(status="success", jobs_added=10)
        response = client.get("/jobs/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
        assert data["jobs_added"] == 10


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
