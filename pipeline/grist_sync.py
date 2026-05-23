"""Synchronisation de la table consolidée vers Grist (API REST, upsert par id).

Lit le CSV produit par le pipeline et fait un *upsert* (add-or-update) dans la
table Grist via ``PUT …/records``, en utilisant la colonne ``id`` comme clé.

Principes :
  - Aucune suppression : les lignes présentes dans Grist mais absentes du CSV
    sont laissées telles quelles.
  - Dry-run par défaut : affiche le diff sans rien écrire ; ``--apply`` pour
    pousser réellement.
  - La clé API est lue dans la variable d'environnement ``GRIST_API_KEY``
    (jamais en clair dans le code ni le dépôt).

Usage :
    export GRIST_API_KEY=...                  # ne jamais committer la clé
    python -m pipeline.grist_sync             # dry-run (diff seulement)
    python -m pipeline.grist_sync --apply     # écriture réelle
"""

from __future__ import annotations

import argparse
import csv
import os
import sys
from pathlib import Path

import requests

from pipeline.config import (
    GRIST_API_BASE,
    GRIST_DOC_ID,
    GRIST_KEY_COLUMN,
    GRIST_TABLE_ID,
    SCHEMA_COLUMNS,
)

DEFAULT_INPUT = Path("output/dispositifs-aide-professionnels.csv")


def _records_url(base: str, doc: str, table: str) -> str:
    return f"{base.rstrip('/')}/docs/{doc}/tables/{table}/records"


def _read_rows(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def _make_session(api_key: str) -> requests.Session:
    session = requests.Session()
    session.headers.update(
        {
            "Authorization": f"Bearer {api_key}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        }
    )
    return session


def _fetch_existing_keys(
    session: requests.Session, url: str, key_col: str
) -> set[str] | None:
    """Valeurs de la colonne clé déjà présentes dans Grist.

    Renvoie ``None`` si Grist est injoignable (dry-run hors ligne).
    """
    try:
        resp = session.get(url, timeout=60)
        resp.raise_for_status()
    except requests.RequestException as exc:
        print(f"  ⚠ lecture Grist impossible ({exc}) — diff non calculé", file=sys.stderr)
        return None
    keys: set[str] = set()
    for record in resp.json().get("records", []):
        value = record.get("fields", {}).get(key_col)
        if value:
            keys.add(str(value))
    return keys


def _chunks(seq: list, size: int):
    for i in range(0, len(seq), size):
        yield seq[i : i + size]


def sync(
    input_path: Path,
    *,
    apply: bool,
    doc: str,
    table: str,
    base: str,
    key_col: str,
    batch_size: int,
    api_key: str,
) -> int:
    rows = [r for r in _read_rows(input_path) if (r.get(key_col) or "").strip()]
    print(f"{len(rows)} ligne(s) lues depuis {input_path}")

    url = _records_url(base, doc, table)
    session = _make_session(api_key) if api_key else None

    existing = _fetch_existing_keys(session, url, key_col) if session else None
    if existing is not None:
        incoming = {(r.get(key_col) or "").strip() for r in rows}
        creations = len(incoming - existing)
        updates = len(incoming & existing)
        print(f"  → {creations} création(s), {updates} mise(s) à jour (clé « {key_col} »)")
    else:
        print(f"  → {len(rows)} upsert(s) au total (clé « {key_col} »)")

    if not apply:
        print("Dry-run : aucune écriture. Relancez avec --apply pour pousser dans Grist.")
        return 0

    if session is None:
        print("GRIST_API_KEY manquante : impossible d'écrire.", file=sys.stderr)
        return 1

    sent = 0
    for chunk in _chunks(rows, batch_size):
        payload = {
            "records": [
                {
                    "require": {key_col: (r.get(key_col) or "").strip()},
                    "fields": {c: r.get(c, "") for c in SCHEMA_COLUMNS if c != key_col},
                }
                for r in chunk
            ]
        }
        resp = session.put(url, json=payload, timeout=120)
        if resp.status_code >= 400:
            print(f"Erreur Grist {resp.status_code} : {resp.text[:300]}", file=sys.stderr)
            return 1
        sent += len(chunk)
        print(f"  … {sent}/{len(rows)} upsert(s)")

    print(f"Synchronisation terminée : {sent} enregistrement(s) poussé(s).")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Synchronise le CSV consolidé vers Grist (upsert par id)."
    )
    parser.add_argument("-i", "--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Écrit réellement dans Grist (sinon dry-run).",
    )
    parser.add_argument("--doc", default=GRIST_DOC_ID)
    parser.add_argument("--table", default=GRIST_TABLE_ID)
    parser.add_argument("--base", default=GRIST_API_BASE)
    parser.add_argument("--key", default=GRIST_KEY_COLUMN)
    parser.add_argument("--batch-size", type=int, default=100)
    args = parser.parse_args(argv)

    if not args.input.exists():
        print(f"Fichier introuvable : {args.input}", file=sys.stderr)
        return 1

    api_key = os.environ.get("GRIST_API_KEY", "").strip()
    if not api_key:
        print(
            "ℹ GRIST_API_KEY non définie — dry-run hors ligne uniquement "
            "(définissez-la pour calculer le diff ou écrire).",
            file=sys.stderr,
        )

    return sync(
        args.input,
        apply=args.apply,
        doc=args.doc,
        table=args.table,
        base=args.base,
        key_col=args.key,
        batch_size=args.batch_size,
        api_key=api_key,
    )


if __name__ == "__main__":
    raise SystemExit(main())
