"""Utilitaires partagés entre transformateurs de sources."""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from urllib.parse import urlparse

from pipeline.config import NAMESPACE_AIDES_ENTREPRISES, SCHEMA_COLUMNS


def stable_id(source: str, external_id: str) -> str:
    return str(
        uuid.uuid5(
            uuid.NAMESPACE_URL,
            f"{NAMESPACE_AIDES_ENTREPRISES}:{source}:{external_id}",
        )
    )


def truncate(text: str, max_len: int) -> str:
    text = (text or "").strip()
    if len(text) <= max_len:
        return text
    return text[: max_len - 1].rstrip() + "…"


def extract_url(text: str) -> str:
    match = re.search(r"https?://[^\s\"'<>]+", text or "")
    if not match:
        return ""
    url = match.group(0).rstrip(".,;)")
    try:
        parsed = urlparse(url)
        if parsed.scheme in ("http", "https") and parsed.netloc:
            return url
    except ValueError:
        pass
    return ""


def iso_now() -> str:
    return (
        datetime.now(timezone.utc)
        .replace(microsecond=0)
        .isoformat()
        .replace("+00:00", "Z")
    )


def iso_from_date(value: str) -> str:
    value = (value or "").strip()
    if not value or value.startswith("0000"):
        return ""
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            dt = datetime.strptime(value[:19], fmt).replace(tzinfo=timezone.utc)
            return dt.isoformat().replace("+00:00", "Z")
        except ValueError:
            continue
    return ""


def empty_professionnels_fields(**overrides: str) -> dict[str, str]:
    """Champs extension professionnels (PR #8) avec valeurs par défaut."""
    fields = {
        "bases_juridiques": "",
        "eligibilite_effectifs_minimum": "",
        "eligibilite_effectifs_maximum": "",
        "eligibilite_categorie_taille_entreprise": "",
        "eligibilite_minimum_annees_existence": "",
        "eligibilite_forme_juridique": "",
        "eligibilite_forme_juridique_exclusions": "",
        "ciblage_secteurs_activite": "tous secteurs d'activités",
        "ciblage_naf": "",
        "ciblage_naf_exclusions": "",
        "chainage_paiement": "",
    }
    fields.update(overrides)
    return fields


def deduplicate_rows(rows: list[dict[str, str]]) -> list[dict[str, str]]:
    """Conserve une ligne par identifiant (priorité à la première occurrence)."""
    seen: set[str] = set()
    unique: list[dict[str, str]] = []
    for row in rows:
        row_id = row["id"]
        if row_id in seen:
            continue
        seen.add(row_id)
        unique.append(row)
    return unique


def ensure_schema_columns(rows: list[dict[str, str]]) -> list[dict[str, str]]:
    return [{col: row.get(col, "") for col in SCHEMA_COLUMNS} for row in rows]
