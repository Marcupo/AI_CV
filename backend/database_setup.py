# Database Setup - Migrations and Initialization
import sqlite3
from pathlib import Path
from config import settings

def init_database():
    """Initialize SQLite database with required tables"""
    db_path = Path(settings.storage_path) / "cv_generator.db"
    db_path.parent.mkdir(parents=True, exist_ok=True)
    
    conn = sqlite3.connect(str(db_path))
    cursor = conn.cursor()
    
    # User settings table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_settings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            openrouter_api_key TEXT,
            model TEXT DEFAULT 'anthropic/claude-3.5-sonnet',
            cache_enabled INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Documents table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS documents (
            id TEXT PRIMARY KEY,
            filename TEXT NOT NULL,
            content TEXT NOT NULL,
            chunks INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # CV history table — full snapshot schema
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS cv_history (
            id TEXT PRIMARY KEY,
            job_title TEXT,
            company TEXT,
            job_description_text TEXT,
            cv_data TEXT NOT NULL,
            pdf_path TEXT,
            ats_score INTEGER,
            gatekeeper_validation TEXT,
            generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Cache table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS cache (
            key TEXT PRIMARY KEY,
            agent TEXT NOT NULL,
            response TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMP
        )
    """)
    
    # Applications Tracker table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS applications (
            id TEXT PRIMARY KEY,
            job_title TEXT NOT NULL,
            company TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'sans_reponse',
            application_date TEXT NOT NULL,
            interview_date TEXT,
            contact_person TEXT,
            documents_sent TEXT DEFAULT '[]',
            job_posting TEXT,
            notes TEXT,
            cv_history_id TEXT,
            applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Create indexes
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_cache_expires ON cache(expires_at)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_documents_created ON documents(created_at)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_cv_history_generated ON cv_history(generated_at DESC)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_applications_applied ON applications(applied_at DESC)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_documents_created ON documents(created_at)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_cv_history_generated ON cv_history(generated_at DESC)")
    
    # Run migrations for existing databases
    _migrate_cv_history(cursor)
    _migrate_sessions(cursor)
    _migrate_document_library(cursor)
    _migrate_applications(cursor)
    _migrate_emails(cursor)

    conn.commit()
    conn.close()

    print(f"✓ Database initialized: {db_path}")
    return db_path

def _migrate_cv_history(cursor) -> None:
    """Add new columns to cv_history if upgrading from an older schema.
    SQLite does not support IF NOT EXISTS for ADD COLUMN, so we catch errors."""
    new_columns = [
        ("job_description_text", "TEXT"),
        ("ats_score", "INTEGER"),
        ("gatekeeper_validation", "TEXT"),
        ("generated_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP"),
    ]
    for col_name, col_def in new_columns:
        try:
            cursor.execute(f"ALTER TABLE cv_history ADD COLUMN {col_name} {col_def}")
        except Exception:
            pass  # Column already exists


def _migrate_sessions(cursor) -> None:
    """Create the suspended_sessions table for Two-Step CV Gen state persistence.

    Replaces the in-memory TTLCache previously used in services.py.  TTL
    (30 minutes) is enforced at READ time in services.py — SQLite has no
    native TTL mechanism so expiry is a WHERE-clause filter.
    A separate purge_expired_sessions() function handles GC.
    """
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS suspended_sessions (
            session_id TEXT PRIMARY KEY,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            session_data TEXT NOT NULL  -- JSON blob (CVBlueprint, CV draft, Job text, etc.)
        )
    """)
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_sessions_created ON suspended_sessions(created_at)"
    )


def _migrate_document_library(cursor) -> None:
    """Create the document_library table for the persistent Profile Document Library.

    Stores metadata about user-uploaded supporting documents (certificates,
    contracts, etc.).  Files are stored on disk in ``storage/library/``;
    this table only holds the metadata + relative path.
    """
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS document_library (
            id TEXT PRIMARY KEY,
            filename TEXT NOT NULL,
            file_path TEXT NOT NULL,
            mime_type TEXT NOT NULL,
            file_hash TEXT UNIQUE,
            uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_library_uploaded ON document_library(uploaded_at DESC)"
    )
    # Migration: add file_hash column to existing databases
    # NOTE: ALTER TABLE ADD COLUMN does not support UNIQUE constraint in SQLite,
    # so we add the column first, then create a unique index separately.
    try:
        cursor.execute("ALTER TABLE document_library ADD COLUMN file_hash TEXT")
    except Exception:
        pass  # Column already exists
    cursor.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_library_hash ON document_library(file_hash)"
    )


def _migrate_applications(cursor) -> None:
    """Add new columns to the applications table for existing databases.

    Handles upgrades from the initial schema (id, job_title, company,
    job_posting_text, cv_history_id, status, notes, applied_at, updated_at)
    to the full Application Tracker schema with application_date,
    interview_date, contact_person, documents_sent, and renamed job_posting.
    """
    new_columns = [
        ("application_date", "TEXT NOT NULL DEFAULT ''"),
        ("interview_date", "TEXT"),
        ("contact_person", "TEXT"),
        ("documents_sent", "TEXT DEFAULT '[]'"),
        ("job_posting", "TEXT"),
    ]
    for col_name, col_def in new_columns:
        try:
            cursor.execute(f"ALTER TABLE applications ADD COLUMN {col_name} {col_def}")
        except Exception:
            pass  # Column already exists

    # Migrate legacy job_posting_text → job_posting for rows that still use the old column
    try:
        cursor.execute(
            "UPDATE applications SET job_posting = job_posting_text "
            "WHERE job_posting IS NULL AND job_posting_text IS NOT NULL"
        )
    except Exception:
        pass  # job_posting_text column may not exist in fresh installs


def _migrate_emails(cursor) -> None:
    """Create the application_emails table for storing parsed .eml files.

    Each row links to an application via ``application_id`` (CASCADE delete).
    Physical .eml files are stored in ``storage/emails/``; this table holds
    the parsed metadata + relative file path.
    """
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS application_emails (
            id TEXT PRIMARY KEY,
            application_id TEXT NOT NULL,
            sender TEXT DEFAULT '',
            recipient TEXT DEFAULT '',
            subject TEXT DEFAULT '',
            date TEXT DEFAULT '',
            body_text TEXT DEFAULT '',
            file_path TEXT DEFAULT '',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
        )
    """)
    cursor.execute(
        "CREATE INDEX IF NOT EXISTS idx_emails_app_id ON application_emails(application_id)"
    )


def purge_expired_sessions(ttl_seconds: int = 1800) -> int:
    """Garbage-collect expired suspended sessions (default TTL = 30 min).

    Called opportunistically — safe to invoke at any time.  Returns the
    number of rows deleted.
    """
    from pathlib import Path
    from config import settings

    db_path = Path(settings.storage_path) / "cv_generator.db"
    if not db_path.exists():
        return 0

    conn = __import__('sqlite3').connect(str(db_path))
    try:
        cursor = conn.cursor()
        cursor.execute(
            "DELETE FROM suspended_sessions "
            "WHERE created_at < datetime('now', ? || ' seconds')",
            (f"-{ttl_seconds}",),
        )
        deleted = cursor.rowcount
        conn.commit()
    finally:
        conn.close()

    if deleted > 0:
        import logging
        logging.getLogger(__name__).info(
            "[GC] Purged %d expired suspended session(s)", deleted
        )
    return deleted


def clear_cache():
    """Clear expired cache entries"""
    db_path = Path(settings.storage_path) / "cv_generator.db"
    
    if not db_path.exists():
        return
    
    conn = sqlite3.connect(str(db_path))
    cursor = conn.cursor()
    
    # Delete expired cache
    cursor.execute("DELETE FROM cache WHERE expires_at < datetime('now')")
    deleted = cursor.rowcount
    
    # Delete old logs (keep last 100)
    # cursor.execute("DELETE FROM logs WHERE id NOT IN (SELECT id FROM logs ORDER BY created_at DESC LIMIT 100)")
    
    conn.commit()
    conn.close()
    
    if deleted > 0:
        print(f"✓ Cleared {deleted} expired cache entries")
    
    return deleted

if __name__ == "__main__":
    init_database()
    clear_cache()
