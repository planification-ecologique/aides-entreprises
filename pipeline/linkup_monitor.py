"""CLI : contrôle hebdomadaire des pages source (snapshot sémantique Linkup)."""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

from pipeline.linkup.client import LinkupClient, LinkupError
from pipeline.linkup.csv_io import read_csv, write_csv
from pipeline.linkup.monitor import monitor_rows

DEFAULT_INPUT = Path("output/dispositifs-aide-professionnels.csv")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Vérifie les url_source : statut, snapshot métier et alertes "
            "(pas de hash de page entière)."
        )
    )
    parser.add_argument("-i", "--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument("-o", "--output", type=Path, default=None)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--delay", type=float, default=0.6)
    args = parser.parse_args(argv)

    if not args.input.exists():
        print(f"Fichier introuvable : {args.input}", file=sys.stderr)
        return 1

    api_key = os.environ.get("LINKUP_API_KEY", "").strip()
    if not api_key:
        print("LINKUP_API_KEY manquante.", file=sys.stderr)
        return 1

    rows = read_csv(args.input)
    with_url = sum(1 for r in rows if (r.get("url_source") or "").strip())
    print(f"{len(rows)} ligne(s), {with_url} avec url_source")

    try:
        client = LinkupClient(api_key, delay_seconds=args.delay)
        rows, updated = monitor_rows(rows, client, limit=args.limit)
    except LinkupError as exc:
        print(f"Erreur Linkup : {exc}", file=sys.stderr)
        return 1

    alerts = sum(1 for r in rows if (r.get("source_alerte") or "").strip())
    print(f"  → {updated} ligne(s) contrôlée(s), {alerts} avec alerte(s)")

    if not args.apply:
        print("Dry-run : aucune écriture. Relancez avec --apply.")
        return 0

    out = args.output or args.input
    write_csv(out, rows)
    print(f"Export : {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
