"""Recherche d'URL officielles pour les dispositifs sans url_source."""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

from pipeline.linkup.client import LinkupClient
from pipeline.source_urls import check_url_status, make_http_session
from pipeline.linkup.snapshot import URL_DISCOVERY_SCHEMA, map_statut_dispositif
from pipeline.transform.common import extract_url, iso_now

# Domaines prioritaires (pages officielles).
PREFERRED_DOMAINS = [
    "gouv.fr",
    "service-public.fr",
    "ademe.fr",
    "bpifrance.fr",
    "franceagrimer.fr",
    "agriculture.gouv.fr",
    "culture.gouv.fr",
    "economie.gouv.fr",
]

_EXCLUDED_DOMAINS = ("les-aides.fr",)


def _first_porteur_name(porteurs_raw: str) -> str:
    raw = (porteurs_raw or "").strip()
    if not raw:
        return ""
    m = re.search(r'"nom"\s*:\s*"([^"]+)"', raw)
    if m:
        return m.group(1).strip()
    return raw.split("|")[0].strip()[:120]


def _normalize_confidence(raw: str | None) -> str:
    value = (raw or "").strip().lower()
    if value in ("haute", "high", "elevee"):
        return "haute"
    if value in ("moyenne", "medium", "moyen"):
        return "moyenne"
    return "basse"


def build_discovery_query(row: dict[str, str]) -> str:
    titre = (row.get("titre") or "").strip()
    porteur = _first_porteur_name(row.get("porteurs") or "")
    parts = [
        "Trouver la page officielle française du dispositif d'aide",
        f'« {titre} »',
    ]
    if porteur:
        parts.append(f"porté ou financé par {porteur}")
    parts.append(
        "pour les entreprises. Exclure les-aides.fr. Répondre uniquement avec "
        "l'URL de la fiche officielle du dispositif."
    )
    return " ".join(parts)


def discover_url(
    client: LinkupClient,
    row: dict[str, str],
    *,
    http_session,
) -> dict[str, str] | None:
    """Retourne les mises à jour de colonnes ou None si rien à écrire."""
    if (row.get("url_source") or "").strip():
        return None

    try:
        result: dict[str, Any] = client.search_structured(
            build_discovery_query(row),
            URL_DISCOVERY_SCHEMA,
            depth="standard",
            include_domains=PREFERRED_DOMAINS,
        )
    except Exception:
        return None

    url = extract_url(str(result.get("url_officielle") or ""))
    if not url:
        return None
    host = urlparse(url).netloc.lower()
    if any(ex in host for ex in _EXCLUDED_DOMAINS):
        return None
    if _normalize_confidence(str(result.get("confiance") or "")) != "haute":
        return None
    if check_url_status(url, http_session) != "ok":
        return None

    statut = map_statut_dispositif(str(result.get("statut_dispositif") or ""))
    updates: dict[str, str] = {
        "url_source": url,
        "source_url_origine": "linkup",
        "source_verifie_le": iso_now(),
    }
    if statut:
        updates["source_statut"] = statut
    return updates


def enrich_rows(
    rows: list[dict[str, str]],
    client: LinkupClient,
    *,
    limit: int | None = None,
    only_missing_url: bool = True,
) -> tuple[list[dict[str, str]], int]:
    http = make_http_session()
    updated = 0
    processed = 0

    for row in rows:
        if only_missing_url and (row.get("url_source") or "").strip():
            continue
        if limit is not None and processed >= limit:
            break
        processed += 1
        patch = discover_url(client, row, http_session=http)
        if patch:
            row.update(patch)
            updated += 1

    return rows, updated
