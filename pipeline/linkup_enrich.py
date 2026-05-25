"""CLI : recherche d'URL via Linkup pour les dispositifs sans url_source."""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

from pipeline.linkup.client import LinkupClient, LinkupError
from pipeline.linkup.csv_io import read_csv, write_csv
from pipeline.linkup.enrich import enrich_rows

DEFAULT_INPUT = Path("output/dispositifs-aide-professionnels.csv")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Complète url_source via Linkup (confiance haute uniquement)."
    )
    parser.add_argument("-i", "--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=None,
        help="CSV de sortie (défaut : écrase --input).",
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Écrit le CSV (sinon dry-run).",
    )
    parser.add_argument("--limit", type=int, default=None, help="Nombre max de lignes.")
    parser.add_argument(
        "--delay",
        type=float,
        default=0.6,
        help="Pause entre appels API (secondes).",
    )
    args = parser.parse_args(argv)

    if not args.input.exists():
        print(f"Fichier introuvable : {args.input}", file=sys.stderr)
        return 1

    api_key = os.environ.get("LINKUP_API_KEY", "").strip()
    if not api_key:
        print("LINKUP_API_KEY manquante.", file=sys.stderr)
        return 1

    rows = read_csv(args.input)
    missing = sum(1 for r in rows if not (r.get("url_source") or "").strip())
    print(f"{len(rows)} ligne(s), {missing} sans url_source")

    try:
        client = LinkupClient(api_key, delay_seconds=args.delay)
        rows, updated = enrich_rows(rows, client, limit=args.limit)
    except LinkupError as exc:
        print(f"Erreur Linkup : {exc}", file=sys.stderr)
        return 1

    print(f"  → {updated} URL proposée(s) (confiance haute + lien joignable)")

    if not args.apply:
        print("Dry-run : aucune écriture. Relancez avec --apply.")
        return 0

    out = args.output or args.input
    write_csv(out, rows)
    print(f"Export : {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
