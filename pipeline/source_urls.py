"""Contrôle HTTP des url_source (sans Linkup)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Literal

import requests

from pipeline.transform.common import extract_url, iso_now

LinkStatus = Literal["ok", "lien_mort", "incertain"]

# Plusieurs sites .gouv.fr coupent HEAD avec un UA « bot » (ex. travail-emploi).
# UA navigateur + repli GET si HEAD échoue.
DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (compatible; RNASP-link-check/1.0; "
        "+https://github.com/etalab/aides-entreprises)"
    ),
    "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "fr-FR,fr;q=0.9",
}


def make_http_session() -> requests.Session:
    session = requests.Session()
    session.headers.update(DEFAULT_HEADERS)
    return session


def classify_http_status(code: int) -> LinkStatus:
    if code in (404, 410):
        return "lien_mort"
    if code in (403, 408, 425, 429, 500, 502, 503, 504):
        return "incertain"
    if code >= 400:
        return "lien_mort"
    return "ok"


def _request_status(
    session: requests.Session,
    url: str,
    *,
    method: str,
) -> int:
    if method == "head":
        resp = session.head(url, allow_redirects=True, timeout=15)
    else:
        resp = session.get(url, allow_redirects=True, timeout=25, stream=True)
        resp.close()
    return resp.status_code


def _check_once(url: str, session: requests.Session) -> LinkStatus:
    """HEAD puis GET ; erreurs réseau → incertain (pas lien_mort)."""
    methods = ("head", "get")
    saw_error = False
    last_status: LinkStatus = "incertain"

    for method in methods:
        try:
            code = _request_status(session, url, method=method)
        except requests.Timeout:
            saw_error = True
            continue
        except requests.RequestException:
            saw_error = True
            continue

        status = classify_http_status(code)
        last_status = status
        if status == "ok":
            return "ok"
        if status == "lien_mort":
            return "lien_mort"
        if method == "head":
            continue
        return status

    return "incertain" if saw_error else last_status


def check_url_status(url: str, session: requests.Session) -> LinkStatus:
    """Deux passages pour limiter les faux « morts » (reset TCP sous charge)."""
    last = "incertain"
    for _ in range(2):
        last = _check_once(url, session)
        if last == "ok":
            return "ok"
        if last == "lien_mort":
            return "lien_mort"
    return last


def patch_link_check(row: dict[str, str], status: LinkStatus) -> dict[str, str] | None:
    """Mises à jour CSV pour source_statut / source_alerte / source_verifie_le."""
    now = iso_now()
    prev_statut = (row.get("source_statut") or "").strip()
    prev_alerte = (row.get("source_alerte") or "").strip()
    alert_parts = [p for p in prev_alerte.split("|") if p]

    if status == "lien_mort":
        return {
            "source_statut": "lien_mort",
            "source_verifie_le": now,
            "source_alerte": "lien_mort",
        }

    if status == "incertain":
        updates: dict[str, str] = {"source_verifie_le": now}
        if prev_statut != "lien_mort":
            updates["source_statut"] = "incertain"
        return updates

    # ok
    if prev_statut == "lien_mort" or "lien_mort" in alert_parts:
        new_alerts = [a for a in alert_parts if a != "lien_mort"]
        updates = {
            "source_verifie_le": now,
            "source_alerte": "|".join(new_alerts),
        }
        if prev_statut == "lien_mort":
            updates["source_statut"] = "actif"
        return updates

    return {"source_verifie_le": now}


def check_row_link(
    row: dict[str, str],
    session: requests.Session,
) -> dict[str, str] | None:
    url = extract_url(row.get("url_source") or "")
    if not url:
        return None
    status = check_url_status(url, session)
    return patch_link_check(row, status)


def check_rows_links(
    rows: list[dict[str, str]],
    *,
    limit: int | None = None,
    workers: int = 8,
    only_with_url: bool = True,
) -> tuple[list[dict[str, str]], int, int]:
    """Retourne (rows, nb_mises_a_jour, nb_liens_morts)."""
    targets: list[tuple[int, dict[str, str]]] = []
    for idx, row in enumerate(rows):
        if only_with_url and not (row.get("url_source") or "").strip():
            continue
        targets.append((idx, row))
        if limit is not None and len(targets) >= limit:
            break

    if not targets:
        return rows, 0, 0

    updated = 0
    dead = 0
    workers = max(1, min(workers, 16))

    if workers <= 1 or len(targets) == 1:
        session = make_http_session()
        for _idx, row in targets:
            patch = check_row_link(row, session)
            if patch:
                row.update(patch)
                updated += 1
                if patch.get("source_statut") == "lien_mort":
                    dead += 1
        return rows, updated, dead

    def _job(item: tuple[int, dict[str, str]]) -> tuple[int, dict[str, str] | None]:
        _idx, row = item
        return _idx, check_row_link(row, make_http_session())

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(_job, item): item for item in targets}
        for future in as_completed(futures):
            _idx, patch = future.result()
            if not patch:
                continue
            row = rows[_idx]
            row.update(patch)
            updated += 1
            if patch.get("source_statut") == "lien_mort":
                dead += 1

    return rows, updated, dead
