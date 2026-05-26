"""CLI : détection des liens morts par requêtes HTTP (sans Linkup)."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from pipeline.linkup.csv_io import read_csv, write_csv
from pipeline.source_urls import check_rows_links

DEFAULT_INPUT = Path("output/dispositifs-aide-professionnels.csv")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Vérifie url_source par HTTP (404, erreurs réseau) — sans Linkup."
    )
    parser.add_argument("-i", "--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument("-o", "--output", type=Path, default=None)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument(
        "--workers",
        type=int,
        default=6,
        help="Requêtes HTTP parallèles (défaut : 6, évite les resets .gouv.fr).",
    )
    args = parser.parse_args(argv)

    if not args.input.exists():
        print(f"Fichier introuvable : {args.input}", file=sys.stderr)
        return 1

    rows = read_csv(args.input)
    with_url = sum(1 for r in rows if (r.get("url_source") or "").strip())
    print(f"{len(rows)} ligne(s), {with_url} avec url_source")

    rows, updated, dead = check_rows_links(
        rows,
        limit=args.limit,
        workers=max(1, args.workers),
    )
    print(f"  → {updated} ligne(s) mise(s) à jour, {dead} lien(s) mort(s)")

    if not args.apply:
        print("Dry-run : aucune écriture. Relancez avec --apply.")
        return 0

    out = args.output or args.input
    write_csv(out, rows)
    print(f"Export : {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
