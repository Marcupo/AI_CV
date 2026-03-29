# Jobs Database — Data Access Layer (SQLite native, no ORM)
# Handles read/write operations on the dedicated storage/jobs.db database.
# Completely separate from cv_generator.db to avoid interference.

import sqlite3
import logging
from pathlib import Path
from datetime import datetime, timedelta
from typing import Optional

from config import settings

logger = logging.getLogger(__name__)


def _jobs_db_path() -> Path:
    """Return the canonical path of the jobs SQLite database file."""
    return Path(settings.storage_path) / "jobs.db"


# ── Schema Initialization ─────────────────────────────────────────────────────


def init_jobs_db() -> Path:
    """Initialize the jobs database with required tables and FTS5 index.

    Enables WAL journal mode for concurrent read/write access
    (scraper writes while FastAPI reads).
    """
    db_path = _jobs_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(str(db_path))
    try:
        # Enable WAL mode for concurrency between scraper and API server
        conn.execute("PRAGMA journal_mode=WAL;")

        # Main table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS job_listings (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                company TEXT,
                location TEXT NOT NULL DEFAULT '',
                url TEXT UNIQUE NOT NULL,
                source TEXT NOT NULL DEFAULT 'Unknown',
                published_at TIMESTAMP,
                scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # FTS5 virtual table for full-text search on title and location
        conn.execute("""
            CREATE VIRTUAL TABLE IF NOT EXISTS job_listings_fts
            USING fts5(title, location, content='job_listings', content_rowid='rowid')
        """)

        # Triggers to keep FTS in sync with the main table
        conn.executescript("""
            CREATE TRIGGER IF NOT EXISTS job_listings_ai AFTER INSERT ON job_listings BEGIN
                INSERT INTO job_listings_fts(rowid, title, location)
                VALUES (new.rowid, new.title, new.location);
            END;

            CREATE TRIGGER IF NOT EXISTS job_listings_ad AFTER DELETE ON job_listings BEGIN
                INSERT INTO job_listings_fts(job_listings_fts, rowid, title, location)
                VALUES ('delete', old.rowid, old.title, old.location);
            END;

            CREATE TRIGGER IF NOT EXISTS job_listings_au AFTER UPDATE ON job_listings BEGIN
                INSERT INTO job_listings_fts(job_listings_fts, rowid, title, location)
                VALUES ('delete', old.rowid, old.title, old.location);
                INSERT INTO job_listings_fts(rowid, title, location)
                VALUES (new.rowid, new.title, new.location);
            END;
        """)

        # Scraper monitoring table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS scraper_logs (
                id TEXT PRIMARY KEY,
                run_date TIMESTAMP NOT NULL,
                status TEXT NOT NULL CHECK(status IN ('success', 'warning', 'error')),
                jobs_added INTEGER NOT NULL DEFAULT 0,
                error_message TEXT
            )
        """)

        # Indexes
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_jobs_scraped ON job_listings(scraped_at DESC)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_jobs_source ON job_listings(source)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_scraper_logs_date ON scraper_logs(run_date DESC)"
        )

        try:
            # Retroactive cleanup for HTML entities in title and company
            entities = [
                ("&amp;", "&"),
                ("&quot;", '"'),
                ("&#39;", "'"),
                ("&lt;", "<"),
                ("&gt;", ">"),
            ]
            for entity, replacement in entities:
                conn.execute(
                    """
                    UPDATE job_listings
                    SET title = REPLACE(title, ?, ?),
                        company = REPLACE(company, ?, ?)
                    WHERE title LIKE ? OR company LIKE ?
                    """,
                    (entity, replacement, entity, replacement, f"%{entity}%", f"%{entity}%")
                )
        except Exception as e:
            logger.warning("Failed to run retroactive HTML entities cleanup: %s", e)

        conn.commit()
        logger.info("Jobs database initialized: %s", db_path)
    finally:
        conn.close()

    return db_path


# ── Upsert ────────────────────────────────────────────────────────────────────


def upsert_job(
    job_id: str,
    title: str,
    url: str,
    location: str = "",
    company: str | None = None,
    source: str = "Unknown",
    published_at: str | None = None,
) -> bool:
    """Insert a job listing or silently skip if the URL already exists.

    Returns True if a new row was inserted, False if skipped (duplicate URL).
    """
    db = _jobs_db_path()
    conn = sqlite3.connect(str(db))
    try:
        cursor = conn.execute(
            """
            INSERT OR IGNORE INTO job_listings
                (id, title, company, location, url, source, published_at, scraped_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            """,
            (job_id, title, company, location, url, source, published_at),
        )
        conn.commit()
        inserted = cursor.rowcount > 0
        if inserted:
            logger.debug("upsert_job: inserted id=%s title=%s", job_id, title)
        return inserted
    finally:
        conn.close()


# ── Search ────────────────────────────────────────────────────────────────────


def search_jobs(
    query: str = "",
    location: str = "",
    limit: int = 50,
    offset: int = 0,
) -> dict:
    """Search job listings using FTS5.

    When both query and location are empty, returns the most recent listings.
    Returns ``{ "results": [...], "total": int }``.
    """
    db = _jobs_db_path()
    if not db.exists():
        return {"results": [], "total": 0}

    conn = sqlite3.connect(str(db))
    conn.row_factory = sqlite3.Row
    try:
        fts_terms = []
        if query.strip():
            # Escape double quotes in user input for FTS5
            safe_q = query.strip().replace('"', '""')
            fts_terms.append(f'title:"{safe_q}"')
        if location.strip():
            safe_l = location.strip().replace('"', '""')
            fts_terms.append(f'location:"{safe_l}"')

        if fts_terms:
            fts_query = " AND ".join(fts_terms)
            # Count total matches
            count_row = conn.execute(
                """
                SELECT COUNT(*) FROM job_listings
                WHERE rowid IN (
                    SELECT rowid FROM job_listings_fts WHERE job_listings_fts MATCH ?
                )
                """,
                (fts_query,),
            ).fetchone()
            total = count_row[0] if count_row else 0

            rows = conn.execute(
                """
                SELECT jl.id, jl.title, jl.company, jl.location, jl.url,
                       jl.source, jl.published_at, jl.scraped_at
                FROM job_listings jl
                WHERE jl.rowid IN (
                    SELECT rowid FROM job_listings_fts WHERE job_listings_fts MATCH ?
                )
                ORDER BY jl.scraped_at DESC
                LIMIT ? OFFSET ?
                """,
                (fts_query, limit, offset),
            ).fetchall()
        else:
            # No search query — return most recent
            count_row = conn.execute(
                "SELECT COUNT(*) FROM job_listings"
            ).fetchone()
            total = count_row[0] if count_row else 0

            rows = conn.execute(
                """
                SELECT id, title, company, location, url,
                       source, published_at, scraped_at
                FROM job_listings
                ORDER BY scraped_at DESC
                LIMIT ? OFFSET ?
                """,
                (limit, offset),
            ).fetchall()

        return {
            "results": [dict(row) for row in rows],
            "total": total,
        }
    finally:
        conn.close()


# ── Single Job ────────────────────────────────────────────────────────────────


def get_job_by_id(job_id: str) -> dict | None:
    """Return a single job listing by its ID, or None."""
    db = _jobs_db_path()
    if not db.exists():
        return None

    conn = sqlite3.connect(str(db))
    conn.row_factory = sqlite3.Row
    try:
        row = conn.execute(
            """
            SELECT id, title, company, location, url,
                   source, published_at, scraped_at
            FROM job_listings WHERE id = ?
            """,
            (job_id,),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


# ── TTL Purge ─────────────────────────────────────────────────────────────────


def purge_expired_jobs(days: int = 30) -> int:
    """Delete job listings older than ``days`` days.

    Returns the number of rows deleted.
    """
    db = _jobs_db_path()
    if not db.exists():
        return 0

    conn = sqlite3.connect(str(db))
    try:
        cursor = conn.execute(
            "DELETE FROM job_listings WHERE scraped_at < datetime('now', ? || ' days')",
            (f"-{days}",),
        )
        conn.commit()
        deleted = cursor.rowcount
        if deleted > 0:
            logger.info("[TTL] Purged %d expired job listing(s) (older than %d days)", deleted, days)
        return deleted
    finally:
        conn.close()


def clear_all_jobs() -> int:
    """Clear all job listings from the database cache (Dev only).
    
    Returns the number of rows deleted.
    """
    db = _jobs_db_path()
    if not db.exists():
        return 0

    conn = sqlite3.connect(str(db))
    try:
        cursor = conn.execute("DELETE FROM job_listings")
        conn.commit()
        deleted = cursor.rowcount
        logger.info("[Dev] Cleared %d job listing(s) from cache", deleted)
        return deleted
    finally:
        conn.close()


# ── Stats ─────────────────────────────────────────────────────────────────


def get_job_stats() -> dict:
    """Return aggregate stats: total listing count and unique active sources.

    Returns ``{ "total": int, "sources": list[str] }``.
    """
    db = _jobs_db_path()
    if not db.exists():
        return {"total": 0, "sources": []}

    conn = sqlite3.connect(str(db))
    try:
        count_row = conn.execute("SELECT COUNT(*) FROM job_listings").fetchone()
        total = count_row[0] if count_row else 0

        source_rows = conn.execute(
            "SELECT DISTINCT source FROM job_listings ORDER BY source"
        ).fetchall()
        sources = [row[0] for row in source_rows]

        return {"total": total, "sources": sources}
    finally:
        conn.close()


# ── Scraper Logging ───────────────────────────────────────────────────────────


def log_scraper_run(
    status: str,
    jobs_added: int = 0,
    error_message: str | None = None,
) -> str:
    """Insert a scraper run log entry.

    Args:
        status: One of ``'success'``, ``'warning'``, ``'error'``.
        jobs_added: Number of new job rows inserted during this run.
        error_message: Error details (only for ``'error'`` status).

    Returns:
        The generated UUID of the log entry.
    """
    import uuid as _uuid

    db = _jobs_db_path()
    conn = sqlite3.connect(str(db))
    log_id = str(_uuid.uuid4())
    try:
        conn.execute(
            """
            INSERT INTO scraper_logs (id, run_date, status, jobs_added, error_message)
            VALUES (?, datetime('now'), ?, ?, ?)
            """,
            (log_id, status, jobs_added, error_message),
        )
        conn.commit()
        logger.info(
            "Scraper run logged: id=%s status=%s jobs_added=%d",
            log_id, status, jobs_added,
        )
        return log_id
    finally:
        conn.close()


def get_latest_scraper_status() -> dict | None:
    """Return the most recent scraper run log, or None if no runs exist."""
    db = _jobs_db_path()
    if not db.exists():
        return None

    conn = sqlite3.connect(str(db))
    conn.row_factory = sqlite3.Row
    try:
        row = conn.execute(
            """
            SELECT id, run_date, status, jobs_added, error_message
            FROM scraper_logs
            ORDER BY run_date DESC
            LIMIT 1
            """
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()
