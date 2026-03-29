# Database — Data Access Layer (SQLite native, no ORM)
# Handles read/write operations on the cv_generator.db SQLite database.
# Schema initialisation is in database_setup.py.

import json
import sqlite3
import logging
import shutil
from pathlib import Path
from typing import Optional

from config import settings
from models import UserProfile

logger = logging.getLogger(__name__)

# TTL for suspended CV-generation sessions (30 minutes)
_SESSION_TTL_SECONDS = 1800


def _db_path() -> Path:
    """Return the canonical path of the SQLite database file."""
    return Path(settings.storage_path) / "cv_generator.db"


def _ensure_db() -> Path:
    """Return the DB path, initialising the schema if the file does not yet exist."""
    db = _db_path()
    if not db.exists():
        from database_setup import init_database  # avoid circular import at module level
        init_database()
    return db


# ── Suspended Sessions interface ──────────────────────────────────────────────


def save_suspended_session(session_id: str, session_data: dict) -> None:
    """Insère ou remplace une session dans la table.

    ``session_data`` est sérialisé en JSON avant stockage.  Si une entrée
    avec le même ``session_id`` existe déjà, elle est écrasée (idempotent).
    """
    db = _ensure_db()
    payload = json.dumps(session_data, ensure_ascii=False)
    conn = sqlite3.connect(str(db))
    try:
        conn.execute(
            """
            INSERT OR REPLACE INTO suspended_sessions (session_id, session_data)
            VALUES (?, ?)
            """,
            (session_id, payload),
        )
        conn.commit()
        logger.debug("save_suspended_session: session_id=%s persisted", session_id)
    finally:
        conn.close()


def get_suspended_session(
    session_id: str,
    ttl_seconds: int = _SESSION_TTL_SECONDS,
) -> Optional[dict]:
    """Récupère la session.

    Règle métier : Si ``CURRENT_TIMESTAMP - created_at > 30 minutes``,
    retourne ``None`` et supprime la ligne (Lazy Expiration).

    Returns:
        Le dict de session désérialisé, ou ``None`` si absent / expiré.
    """
    db = _db_path()
    if not db.exists():
        return None

    conn = sqlite3.connect(str(db))
    try:
        row = conn.execute(
            """
            SELECT session_data
            FROM suspended_sessions
            WHERE session_id = ?
              AND created_at >= datetime('now', ? || ' seconds')
            """,
            (session_id, f"-{ttl_seconds}"),
        ).fetchone()

        if row is None:
            # Lazy expiration: delete the row if it exists but is expired
            conn.execute(
                "DELETE FROM suspended_sessions WHERE session_id = ?",
                (session_id,),
            )
            conn.commit()
            logger.debug(
                "get_suspended_session: session_id=%s absent or expired (TTL=%ds)",
                session_id,
                ttl_seconds,
            )
            return None

        return json.loads(row[0])
    finally:
        conn.close()


def delete_suspended_session(session_id: str) -> None:
    """Supprime explicitement la session après une Phase 2 réussie.

    Applique la règle d'idempotence : un deuxième appel POST /generate-cv/resume
    avec le même session_id obtiendra un ``None`` de get_suspended_session et
    recevra donc une 404, empêchant toute attaque par rejeu ou doublon.
    """
    db = _db_path()
    if not db.exists():
        return
    conn = sqlite3.connect(str(db))
    try:
        conn.execute(
            "DELETE FROM suspended_sessions WHERE session_id = ?",
            (session_id,),
        )
        conn.commit()
        logger.debug("delete_suspended_session: session_id=%s removed", session_id)
    finally:
        conn.close()


# ── Document Library interface ────────────────────────────────────────────────


def save_library_document(
    doc_id: str, filename: str, file_path: str, mime_type: str,
    file_hash: str | None = None,
) -> None:
    """Persist metadata for a library document.

    The physical file must already exist on disk at ``file_path``.
    """
    db = _ensure_db()
    conn = sqlite3.connect(str(db))
    try:
        conn.execute(
            """
            INSERT INTO document_library (id, filename, file_path, mime_type, file_hash)
            VALUES (?, ?, ?, ?, ?)
            """,
            (doc_id, filename, file_path, mime_type, file_hash),
        )
        conn.commit()
        logger.debug("save_library_document: id=%s filename=%s hash=%s", doc_id, filename, file_hash)
    finally:
        conn.close()


def find_library_document_by_hash(file_hash: str) -> dict | None:
    """Return a library document matching the given MD5 hash, or ``None``."""
    db = _db_path()
    if not db.exists():
        return None

    conn = sqlite3.connect(str(db))
    conn.row_factory = sqlite3.Row
    try:
        row = conn.execute(
            "SELECT id, filename, file_path, mime_type, file_hash, uploaded_at "
            "FROM document_library WHERE file_hash = ?",
            (file_hash,),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def list_library_documents() -> list[dict]:
    """Return all library document metadata, newest first."""
    db = _db_path()
    if not db.exists():
        return []

    conn = sqlite3.connect(str(db))
    conn.row_factory = sqlite3.Row
    try:
        rows = conn.execute(
            "SELECT id, filename, file_path, mime_type, file_hash, uploaded_at "
            "FROM document_library ORDER BY uploaded_at DESC"
        ).fetchall()
        return [dict(row) for row in rows]
    finally:
        conn.close()


def get_library_document(doc_id: str) -> dict | None:
    """Return a single library document's metadata, or ``None`` if not found."""
    db = _db_path()
    if not db.exists():
        return None

    conn = sqlite3.connect(str(db))
    conn.row_factory = sqlite3.Row
    try:
        row = conn.execute(
            "SELECT id, filename, file_path, mime_type, file_hash, uploaded_at "
            "FROM document_library WHERE id = ?",
            (doc_id,),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def delete_library_document(doc_id: str) -> bool:
    """Delete a library document row.  Returns True if a row was deleted."""
    db = _db_path()
    if not db.exists():
        return False

    conn = sqlite3.connect(str(db))
    try:
        cursor = conn.execute(
            "DELETE FROM document_library WHERE id = ?",
            (doc_id,),
        )
        conn.commit()
        deleted = cursor.rowcount > 0
        if deleted:
            logger.debug("delete_library_document: id=%s removed", doc_id)
        return deleted
    finally:
        conn.close()


def sync_library_storage() -> dict:
    """Reconcile ``storage/library/`` files with the ``document_library`` table.

    1. Delete physical files that have no corresponding DB entry (orphan files).
    2. Delete DB entries whose physical file is missing on disk (orphan rows).

    Returns a summary dict ``{"orphan_files_deleted": int, "orphan_rows_deleted": int}``.
    """
    from config import settings as _settings

    library_dir = Path(_settings.storage_path) / "library"
    library_dir.mkdir(parents=True, exist_ok=True)

    db = _db_path()
    if not db.exists():
        return {"orphan_files_deleted": 0, "orphan_rows_deleted": 0}

    conn = sqlite3.connect(str(db))
    conn.row_factory = sqlite3.Row
    try:
        rows = conn.execute(
            "SELECT id, file_path FROM document_library"
        ).fetchall()
        db_file_paths: set[str] = set()
        orphan_row_ids: list[str] = []
        for row in rows:
            fp = row["file_path"]
            db_file_paths.add(fp)
            if not (library_dir / fp).exists():
                orphan_row_ids.append(row["id"])

        # Delete orphan DB rows
        for rid in orphan_row_ids:
            conn.execute("DELETE FROM document_library WHERE id = ?", (rid,))
        if orphan_row_ids:
            conn.commit()

        # Delete orphan physical files
        orphan_files_deleted = 0
        for child in library_dir.iterdir():
            if child.is_file() and child.name not in db_file_paths:
                child.unlink(missing_ok=True)
                orphan_files_deleted += 1

        summary = {
            "orphan_files_deleted": orphan_files_deleted,
            "orphan_rows_deleted": len(orphan_row_ids),
        }
        if orphan_files_deleted or orphan_row_ids:
            logger.info("[sync_library_storage] %s", summary)
        return summary
    finally:
        conn.close()


# ── Application Tracker interface ─────────────────────────────────────────────

_APP_COLUMNS = (
    "id, job_title, company, status, application_date, interview_date, "
    "contact_person, documents_sent, job_posting, notes, cv_history_id, "
    "applied_at, updated_at"
)


def _deserialize_app(row: dict) -> dict:
    """Post-process a raw SQLite row into an API-ready dict.

    ``documents_sent`` is stored as a JSON string in SQLite; this helper
    parses it back into a Python list.
    """
    row = dict(row)
    raw = row.get("documents_sent")
    if isinstance(raw, str):
        try:
            row["documents_sent"] = json.loads(raw)
        except (json.JSONDecodeError, TypeError):
            row["documents_sent"] = []
    elif raw is None:
        row["documents_sent"] = []
    return row


def create_application(
    app_id: str,
    job_title: str,
    company: str,
    status: str,
    application_date: str,
    interview_date: str | None = None,
    contact_person: str | None = None,
    documents_sent: list[str] | None = None,
    job_posting: str | None = None,
    notes: str | None = None,
    cv_history_id: str | None = None,
) -> None:
    """Insert a new application record."""
    db = _ensure_db()
    conn = sqlite3.connect(str(db))
    docs_json = json.dumps(documents_sent or [], ensure_ascii=False)
    try:
        conn.execute(
            """
            INSERT INTO applications
                (id, job_title, company, status, application_date, interview_date,
                 contact_person, documents_sent, job_posting, notes, cv_history_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (app_id, job_title, company, status, application_date, interview_date,
             contact_person, docs_json, job_posting, notes, cv_history_id),
        )
        conn.commit()
        logger.debug("create_application: id=%s title=%s", app_id, job_title)
    finally:
        conn.close()


def get_applications() -> list[dict]:
    """Return all applications, newest first."""
    db = _db_path()
    if not db.exists():
        return []

    conn = sqlite3.connect(str(db))
    conn.row_factory = sqlite3.Row
    try:
        rows = conn.execute(
            f"SELECT {_APP_COLUMNS} FROM applications ORDER BY applied_at DESC"
        ).fetchall()
        return [_deserialize_app(row) for row in rows]
    finally:
        conn.close()


def get_application_by_id(app_id: str) -> dict | None:
    """Return a single application by UUID, or ``None`` if not found."""
    db = _db_path()
    if not db.exists():
        return None

    conn = sqlite3.connect(str(db))
    conn.row_factory = sqlite3.Row
    try:
        row = conn.execute(
            f"SELECT {_APP_COLUMNS} FROM applications WHERE id = ?",
            (app_id,),
        ).fetchone()
        return _deserialize_app(row) if row else None
    finally:
        conn.close()


def update_application(app_id: str, fields: dict) -> bool:
    """Partial update of an application row.

    ``fields`` must be a dict of column→value pairs (already validated by
    Pydantic upstream).  ``documents_sent`` is serialized to JSON automatically.
    Returns True if a row was updated.
    """
    if not fields:
        return False

    db = _db_path()
    if not db.exists():
        return False

    # Serialize list field
    if "documents_sent" in fields and fields["documents_sent"] is not None:
        fields["documents_sent"] = json.dumps(fields["documents_sent"], ensure_ascii=False)

    # Build SET clause dynamically
    set_parts = [f"{col} = ?" for col in fields]
    set_parts.append("updated_at = CURRENT_TIMESTAMP")
    values = list(fields.values()) + [app_id]

    conn = sqlite3.connect(str(db))
    try:
        cursor = conn.execute(
            f"UPDATE applications SET {', '.join(set_parts)} WHERE id = ?",
            values,
        )
        conn.commit()
        updated = cursor.rowcount > 0
        if updated:
            logger.debug("update_application: id=%s fields=%s", app_id, list(fields.keys()))
        return updated
    finally:
        conn.close()


def delete_application(app_id: str) -> bool:
    """Delete an application row.  Returns True if a row was deleted."""
    db = _db_path()
    if not db.exists():
        return False

    conn = sqlite3.connect(str(db))
    try:
        cursor = conn.execute(
            "DELETE FROM applications WHERE id = ?",
            (app_id,),
        )
        conn.commit()
        deleted = cursor.rowcount > 0
        if deleted:
            logger.debug("delete_application: id=%s removed", app_id)
        return deleted
    finally:
        conn.close()


# ── Application Emails interface ──────────────────────────────────────────────


def create_email_record(
    email_id: str,
    application_id: str,
    sender: str = "",
    recipient: str = "",
    subject: str = "",
    date: str = "",
    body_text: str = "",
    file_path: str = "",
) -> None:
    """Insert a parsed .eml record linked to an application."""
    db = _ensure_db()
    conn = sqlite3.connect(str(db))
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute(
            """
            INSERT INTO application_emails
                (id, application_id, sender, recipient, subject, date, body_text, file_path)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (email_id, application_id, sender, recipient, subject, date, body_text, file_path),
        )
        conn.commit()
        logger.debug("create_email_record: id=%s app=%s subject=%s", email_id, application_id, subject)
    finally:
        conn.close()


def get_emails_for_application(application_id: str) -> list[dict]:
    """Return all email records for an application, newest first."""
    db = _db_path()
    if not db.exists():
        return []

    conn = sqlite3.connect(str(db))
    conn.row_factory = sqlite3.Row
    try:
        rows = conn.execute(
            "SELECT id, application_id, sender, recipient, subject, date, body_text, file_path "
            "FROM application_emails WHERE application_id = ? ORDER BY date DESC",
            (application_id,),
        ).fetchall()
        return [dict(row) for row in rows]
    finally:
        conn.close()


def wipe_user_data() -> None:
    """Réinitialisation complète (Factory Reset).
    
    Vide les tables cv_history, applications, application_emails, document_library, suspended_sessions.
    Vide les dossiers exports/, storage/library/, imports/, storage/vectors/.
    Écrase storage/profile.json avec un profil vide.
    """
    db = _db_path()
    if db.exists():
        conn = sqlite3.connect(str(db))
        try:
            conn.execute("DELETE FROM cv_history")
            conn.execute("DELETE FROM applications")
            conn.execute("DELETE FROM application_emails")
            conn.execute("DELETE FROM document_library")
            conn.execute("DELETE FROM suspended_sessions")
            conn.commit()
            logger.info("wipe_user_data: SQLite tables cleared.")
        except Exception as e:
            logger.error("wipe_user_data: Error clearing tables: %s", e)
        finally:
            conn.close()

    # Empty directories
    dirs_to_empty = [
        Path(settings.exports_path),
        Path(settings.storage_path) / "library",
        Path(settings.imports_path),
        Path(settings.storage_path) / "vectors",
    ]
    
    for d in dirs_to_empty:
        if d.exists() and d.is_dir():
            for child in d.iterdir():
                try:
                    if child.is_file() or child.is_symlink():
                        child.unlink()
                    elif child.is_dir():
                        shutil.rmtree(child)
                except Exception as e:
                    logger.warning("Could not delete %s: %s", child, e)
    
    logger.info("wipe_user_data: Directories emptied.")

    # Reset profile
    profile_path = Path(settings.storage_path) / "profile.json"
    empty_profile = UserProfile()
    profile_path.parent.mkdir(parents=True, exist_ok=True)
    profile_path.write_text(
        empty_profile.model_dump_json(indent=2, ensure_ascii=False),
        encoding='utf-8'
    )
    logger.info("wipe_user_data: Profile reset.")