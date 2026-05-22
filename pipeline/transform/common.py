"""Utilitaires partagés entre transformateurs de sources."""

from __future__ import annotations

import re
import unicodedata
import uuid
from datetime import datetime, timezone
from urllib.parse import urlparse

from pipeline.config import NAMESPACE_AIDES_ENTREPRISES, SCHEMA_COLUMNS

# Octets CP1252 souvent lus à tort en ISO-8859-1 (ex. 0x92 → U+0092 → "")
_CP1252_REPAIRS: dict[str, str] = {
    "\x82": "\u201a",
    "\x85": "\u2026",
    "\x91": "\u2018",
    "\x92": "\u2019",
    "\x93": "\u201c",
    "\x94": "\u201d",
    "\x96": "\u2013",
    "\x97": "\u2014",
}


def sanitize_text(value: str | None) -> str:
    """Normalise le texte pour un export UTF-8 propre."""
    if not value:
        return ""
    text = str(value)
    for bad, good in _CP1252_REPAIRS.items():
        text = text.replace(bad, good)
    text = text.replace("\ufffd", "")
    text = "".join(
        char
        for char in text
        if char in "\n\r\t" or not unicodedata.category(char).startswith("C")
    )
    return unicodedata.normalize("NFC", text).strip()


def stable_id(source: str, external_id: str) -> str:
    return str(
        uuid.uuid5(
            uuid.NAMESPACE_URL,
            f"{NAMESPACE_AIDES_ENTREPRISES}:{source}:{external_id}",
        )
    )


def truncate(text: str, max_len: int) -> str:
    text = sanitize_text(text)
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


def clean_row(row: dict[str, str]) -> dict[str, str]:
    return {key: sanitize_text(value) for key, value in row.items()}


def ensure_schema_columns(rows: list[dict[str, str]]) -> list[dict[str, str]]:
    cleaned = [clean_row(row) for row in rows]
    return [{col: row.get(col, "") for col in SCHEMA_COLUMNS} for row in cleaned]
