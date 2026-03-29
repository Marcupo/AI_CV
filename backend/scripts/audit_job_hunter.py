#!/usr/bin/env python3
"""
Audit script — Job Hunter module health check.

Connects to the local environment and generates a Markdown report in the
console summarising the state of critical components:

  • storage/jobs.db schema & row counts
  • API  GET /jobs/status  availability

Usage::

    cd backend
    python scripts/audit_job_hunter.py
"""

from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

# ---------------------------------------------------------------------------
# Resolve the project root so the script works from any working directory.
# ---------------------------------------------------------------------------
SCRIPT_DIR = Path(__file__).resolve().parent          # backend/scripts/
BACKEND_DIR = SCRIPT_DIR.parent                       # backend/
PROJECT_ROOT = BACKEND_DIR.parent                     # ProjectPostulationAuto/
JOBS_DB_PATH = PROJECT_ROOT / "storage" / "jobs.db"

# ---------------------------------------------------------------------------
# DB checks
# ---------------------------------------------------------------------------

def _check_table(conn: sqlite3.Connection, table: str) -> tuple[bool, int]:
    """Return (exists, row_count) for the given table."""
    try:
        row = conn.execute(
            "SELECT COUNT(*) FROM sqlite_master WHERE type IN ('table','view') AND name = ?",
            (table,),
        ).fetchone()
        exists = row[0] > 0 if row else False
        if not exists:
            return False, 0
        count = conn.execute(f"SELECT COUNT(*) FROM [{table}]").fetchone()[0]  # noqa: S608
        return True, count
    except Exception:
        return False, 0


def _check_fts5(conn: sqlite3.Connection) -> bool:
    """Return True if job_listings_fts is a valid FTS5 virtual table."""
    try:
        row = conn.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='job_listings_fts'"
        ).fetchone()
        if row is None:
            return False
        return "fts5" in (row[0] or "").lower()
    except Exception:
        return False


def check_database() -> list[str]:
    """Run all DB checks and return a list of Markdown lines."""
    lines: list[str] = []
    lines.append("## 🗄️  Base de données (`storage/jobs.db`)")
    lines.append("")

    if not JOBS_DB_PATH.exists():
        lines.append("❌ **Fichier introuvable** : `{}`".format(JOBS_DB_PATH))
        return lines

    lines.append("✅ Fichier trouvé : `{}`".format(JOBS_DB_PATH))
    lines.append("")

    conn = sqlite3.connect(str(JOBS_DB_PATH))
    try:
        # job_listings
        exists, count = _check_table(conn, "job_listings")
        icon = "✅" if exists else "❌"
        lines.append(f"{icon} Table `job_listings` — {'présente' if exists else 'ABSENTE'} — **{count}** ligne(s)")

        # FTS5
        fts_ok = _check_fts5(conn)
        icon = "✅" if fts_ok else "❌"
        lines.append(f"{icon} Table FTS5 `job_listings_fts` — {'présente (FTS5)' if fts_ok else 'ABSENTE ou non-FTS5'}")

        # scraper_logs
        exists_logs, count_logs = _check_table(conn, "scraper_logs")
        icon = "✅" if exists_logs else "❌"
        lines.append(f"{icon} Table `scraper_logs` — {'présente' if exists_logs else 'ABSENTE'} — **{count_logs}** entrée(s)")
    finally:
        conn.close()

    return lines

# ---------------------------------------------------------------------------
# API check
# ---------------------------------------------------------------------------

def check_api(base_url: str = "http://localhost:8000") -> list[str]:
    """Ping GET /jobs/status and return Markdown lines."""
    lines: list[str] = []
    lines.append("")
    lines.append("## 🌐  API (`GET /jobs/status`)")
    lines.append("")

    try:
        import requests
        resp = requests.get(f"{base_url}/jobs/status", timeout=3)
        if resp.status_code == 200:
            data = resp.json()
            lines.append(f"✅ Réponse **200** — dernier run : `{data.get('status')}`, jobs ajoutés : **{data.get('jobs_added', '?')}**")
        elif resp.status_code == 204:
            lines.append("⚠️  Réponse **204** — aucun run de scraper enregistré")
        else:
            lines.append(f"❌ Réponse inattendue : HTTP **{resp.status_code}**")
    except ImportError:
        lines.append("❌ Module `requests` non installé — impossible de vérifier l'API")
    except Exception as exc:
        lines.append(f"❌ Serveur injoignable — `{exc}`")

    return lines

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> None:
    report: list[str] = []
    report.append("# 🔍 Audit — Job Hunter Module")
    report.append("")

    report.extend(check_database())
    report.extend(check_api())

    report.append("")
    report.append("---")
    report.append("_Audit terminé._")

    print("\n".join(report))


if __name__ == "__main__":
    main()
