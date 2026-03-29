#!/usr/bin/env python3
"""
CLI debug harness for the job-posting HTML extractor.

Usage
-----
    # From the backend/ directory
    python -m scrapers.debug_extractor
    python -m scrapers.debug_extractor --file path/to/urls.txt
    python -m scrapers.debug_extractor --verbose

The script reads a text file of URLs (one per line), calls
``extract_job_details`` for each, and prints a human-readable report.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path


async def _run(file_path: str, verbose: bool) -> None:
    # Import here so that the module can be imported without triggering
    # heavy dependencies at parse time.
    from scrapers.extractor import extract_job_details

    path = Path(file_path)
    if not path.exists():
        print(f"❌ Fichier introuvable : {path}")
        sys.exit(1)

    urls: list[str] = []
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        urls.append(line)

    if not urls:
        print("⚠️  Aucune URL trouvée dans le fichier.")
        sys.exit(0)

    print(f"\n📋 {len(urls)} URL(s) à traiter\n{'─' * 60}")

    success = 0
    failure = 0

    for url in urls:
        result = await extract_job_details(url)

        if result["error"] is None:
            text: str = result["text"] or ""
            char_count = len(text)
            print(f"🟢 [SUCCÈS] {url} — Extrait: {char_count} caractères.")
            if verbose and text:
                snippet = text[:100].replace("\n", " ")
                print(f"   ↳ Snippet: {snippet}…")
            success += 1
        else:
            status = result.get("status_code", "?")
            print(f"🔴 [ÉCHEC] {url} — Erreur: {result['error']} (HTTP {status}).")
            failure += 1

    print(f"\n{'─' * 60}")
    print(f"✅ {success} succès — ❌ {failure} échec(s)")


def main() -> None:
    default_file = str(
        Path(__file__).resolve().parent.parent / "tests" / "fixtures" / "debug_urls.txt"
    )

    parser = argparse.ArgumentParser(
        description="Debug harness for job-posting HTML extraction.",
    )
    parser.add_argument(
        "--file",
        default=default_file,
        help="Path to a text file containing URLs (one per line). "
        f"Default: {default_file}",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Show a 100-char snippet of extracted text for each success.",
    )

    args = parser.parse_args()
    asyncio.run(_run(args.file, args.verbose))


if __name__ == "__main__":
    main()
