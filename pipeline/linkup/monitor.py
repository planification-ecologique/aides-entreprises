"""Contrôle périodique des pages source (snapshot sémantique, pas hash HTML)."""

from __future__ import annotations

from typing import Any

from pipeline.linkup.client import LinkupClient, LinkupError
from pipeline.source_urls import check_row_link, make_http_session
from pipeline.linkup.snapshot import (
    SNAPSHOT_SCHEMA,
    diff_snapshot_fields,
    map_statut_dispositif,
    serialize_snapshot,
    snapshot_hash,
)
from pipeline.transform.common import extract_url, iso_now


def _first_porteur_name(porteurs_raw: str) -> str:
    import re

    raw = (porteurs_raw or "").strip()
    if not raw:
        return ""
    m = re.search(r'"nom"\s*:\s*"([^"]+)"', raw)
    if m:
        return m.group(1).strip()
    return raw.split("|")[0].strip()[:120]


def build_snapshot_query(row: dict[str, str], url: str) -> str:
    titre = (row.get("titre") or "").strip()
    porteur = _first_porteur_name(row.get("porteurs") or "")
    parts = [
        f"Lire la page {url} et extraire uniquement les informations stables",
        f'du dispositif d\'aide « {titre} »',
    ]
    if porteur:
        parts.append(f"(porteur : {porteur})")
    parts.append(
        "Ignorer menus, cookies, pied de page, actualités latérales et bannières. "
        "Ne retenir que titre, statut (actif/cloture/suspendu), dates, critères "
        "d'éligibilité et montants mentionnés."
    )
    return " ".join(parts)


def extract_snapshot(
    client: LinkupClient,
    row: dict[str, str],
    url: str,
) -> dict[str, Any] | None:
    try:
        return client.search_structured(
            build_snapshot_query(row, url),
            SNAPSHOT_SCHEMA,
            depth="standard",
        )
    except LinkupError:
        return None


def monitor_row(
    client: LinkupClient,
    row: dict[str, str],
    *,
    http_session: requests.Session,
) -> dict[str, str] | None:
    url = extract_url(row.get("url_source") or "")
    if not url:
        return None

    link_patch = check_row_link(row, http_session)
    if link_patch and link_patch.get("source_statut") == "lien_mort":
        return link_patch

    snapshot = extract_snapshot(client, row, url)
    if not snapshot:
        return {
            "source_verifie_le": iso_now(),
            "source_statut": row.get("source_statut") or "incertain",
        }

    new_hash = snapshot_hash(snapshot)
    old_hash = (row.get("source_contenu_hash") or "").strip()
    old_snapshot_raw = row.get("source_snapshot") or ""

    alerts = diff_snapshot_fields(old_snapshot_raw, snapshot) if old_hash else []

    statut = map_statut_dispositif(str(snapshot.get("statut_dispositif") or ""))
    updates: dict[str, str] = {
        "source_verifie_le": iso_now(),
        "source_contenu_hash": new_hash,
        "source_snapshot": serialize_snapshot(snapshot),
        "source_alerte": "|".join(alerts) if alerts else "",
    }
    if statut:
        updates["source_statut"] = statut
    elif not row.get("source_statut"):
        updates["source_statut"] = "actif"
    return updates


def monitor_rows(
    rows: list[dict[str, str]],
    client: LinkupClient,
    *,
    limit: int | None = None,
    only_with_url: bool = True,
) -> tuple[list[dict[str, str]], int]:
    http = make_http_session()
    updated = 0
    processed = 0

    for row in rows:
        if only_with_url and not (row.get("url_source") or "").strip():
            continue
        if limit is not None and processed >= limit:
            break
        processed += 1
        patch = monitor_row(client, row, http_session=http)
        if patch:
            row.update(patch)
            updated += 1

    return rows, updated
