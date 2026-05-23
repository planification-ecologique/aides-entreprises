"""Orchestration : collecte → transformation → export CSV."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import requests

from pipeline.export import write_csv
from pipeline.sources import fetch_aides_entreprises, fetch_tee
from pipeline.transform import (
    canonicalize_porteurs,
    deduplicate_rows,
    ensure_schema_columns,
    transform_aides_entreprises,
    transform_tee,
)

DEFAULT_OUTPUT = Path("output/dispositifs-aide-professionnels.csv")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Consolide les aides aux entreprises en open data "
            "au format dispositif-aide-professionnels (PR #8)"
        )
    )
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help=f"Fichier CSV de sortie (défaut : {DEFAULT_OUTPUT})",
    )
    args = parser.parse_args(argv)

    session = requests.Session()
    rows: list[dict[str, str]] = []

    print("Téléchargement aides-entreprises.fr…")
    data = fetch_aides_entreprises(session)
    ae_rows = transform_aides_entreprises(data)
    rows.extend(ae_rows)
    print(f"  → {len(ae_rows)} dispositifs (aides-entreprises)")

    print("Téléchargement catalogue TEE (data.gouv.fr)…")
    try:
        tee_data = fetch_tee(session)
        tee_rows = transform_tee(tee_data)
        rows.extend(tee_rows)
        print(f"  → {len(tee_rows)} dispositifs (TEE)")
    except requests.HTTPError as exc:
        print(f"  ⚠ TEE ignoré : {exc}", file=sys.stderr)

    rows = ensure_schema_columns(deduplicate_rows(rows))
    rows = canonicalize_porteurs(rows)
    write_csv(rows, args.output)
    print(f"Export : {args.output} ({len(rows)} lignes, UTF-8)")
    return 0
