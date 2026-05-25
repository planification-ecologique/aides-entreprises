"""Instantané sémantique d'une page source (pas de hash HTML brut).

Les changements de menu, bannière cookies ou pied de page ne doivent pas
déclencher d'alerte : on ne hash que des champs métier extraits (titre page,
statut, dates, éligibilité, montants).
"""

from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from typing import Any

# Champs extraits par Linkup (structured output) — seule base du hash et des alertes.
SNAPSHOT_FIELD_KEYS = (
    "titre_sur_page",
    "statut_dispositif",
    "date_cloture_detectee",
    "date_ouverture_detectee",
    "criteres_eligibilite",
    "montants_mentions",
)

SNAPSHOT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "titre_sur_page": {
            "type": "string",
            "description": "Titre principal du dispositif tel qu'affiché sur la page",
        },
        "statut_dispositif": {
            "type": "string",
            "description": "actif, cloture, suspendu ou inconnu",
        },
        "date_cloture_detectee": {
            "type": "string",
            "description": "Date de fin si mentionnée (YYYY-MM-DD ou vide)",
        },
        "date_ouverture_detectee": {
            "type": "string",
            "description": "Date d'ouverture si mentionnée (YYYY-MM-DD ou vide)",
        },
        "criteres_eligibilite": {
            "type": "string",
            "description": "Résumé des critères d'éligibilité (texte stable, sans navigation)",
        },
        "montants_mentions": {
            "type": "string",
            "description": "Montants, taux ou plafonds mentionnés pour l'aide",
        },
    },
    "required": list(SNAPSHOT_FIELD_KEYS),
}

URL_DISCOVERY_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "url_officielle": {
            "type": "string",
            "description": "URL de la page officielle du dispositif (https)",
        },
        "confiance": {
            "type": "string",
            "description": "haute, moyenne ou basse",
        },
        "statut_dispositif": {
            "type": "string",
            "description": "actif, cloture, suspendu ou inconnu",
        },
    },
    "required": ["url_officielle", "confiance", "statut_dispositif"],
}

# Libellés courts pour source_alerte (CSV).
ALERT_LABELS: dict[str, str] = {
    "titre_sur_page": "titre",
    "statut_dispositif": "statut",
    "date_cloture_detectee": "date_cloture",
    "date_ouverture_detectee": "date_ouverture",
    "criteres_eligibilite": "eligibilite",
    "montants_mentions": "montants",
}

_WS_RE = re.compile(r"\s+")


def normalize_snapshot_text(value: str | None) -> str:
    if not value:
        return ""
    text = str(value).strip().lower()
    text = unicodedata.normalize("NFD", text)
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    text = _WS_RE.sub(" ", text)
    # Dates ISO homogènes
    m = re.search(r"(\d{4})[-/](\d{1,2})[-/](\d{1,2})", text)
    if m:
        y, mo, d = m.group(1), m.group(2).zfill(2), m.group(3).zfill(2)
        text = re.sub(
            r"\d{4}[-/]\d{1,2}[-/]\d{1,2}",
            f"{y}-{mo}-{d}",
            text,
            count=1,
        )
    return text.strip()


def canonical_snapshot(data: dict[str, Any] | None) -> dict[str, str]:
    data = data or {}
    return {
        key: normalize_snapshot_text(str(data.get(key) or ""))
        for key in SNAPSHOT_FIELD_KEYS
    }


def snapshot_hash(data: dict[str, Any] | None) -> str:
    """Hash SHA-256 tronqué du snapshot canonique (pas de la page entière)."""
    payload = json.dumps(canonical_snapshot(data), sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:32]


def parse_snapshot(raw: str | None) -> dict[str, str]:
    if not raw or not str(raw).strip():
        return canonical_snapshot({})
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, dict):
            return canonical_snapshot(parsed)
    except json.JSONDecodeError:
        pass
    return canonical_snapshot({})


def serialize_snapshot(data: dict[str, Any] | None) -> str:
    return json.dumps(canonical_snapshot(data), ensure_ascii=False)


def diff_snapshot_fields(
    previous: dict[str, Any] | str | None,
    current: dict[str, Any] | None,
) -> list[str]:
    """Noms de champs métier modifiés (pour source_alerte)."""
    if isinstance(previous, str):
        prev = parse_snapshot(previous)
    else:
        prev = canonical_snapshot(previous)
    cur = canonical_snapshot(current)
    changed: list[str] = []
    for key in SNAPSHOT_FIELD_KEYS:
        if prev.get(key) != cur.get(key):
            label = ALERT_LABELS.get(key, key)
            if label not in changed:
                changed.append(label)
    return changed


def map_statut_dispositif(raw: str | None) -> str:
    """Valeurs CSV : actif | cloturee | lien_mort | incertain."""
    value = normalize_snapshot_text(raw)
    if value in ("actif", "active", "ouvert"):
        return "actif"
    if value in ("cloture", "cloturee", "ferme", "termine", "expire"):
        return "cloturee"
    if value in ("suspendu", "suspendue"):
        return "incertain"
    return "incertain" if value else ""
