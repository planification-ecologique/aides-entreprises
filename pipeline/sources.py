"""Téléchargement des fichiers open data."""

from __future__ import annotations

import csv
import io
from typing import Any

import requests

from pipeline.config import (
    AIDES_ENTREPRISES_BASE,
    AIDES_ENTREPRISES_FILES,
    TEE_CSV_URL,
)


def _decode_legacy_csv(content: bytes) -> str:
    """
    Fichiers aides-entreprises.fr : CP1252 (apostrophes typographiques 0x92, etc.).
    ISO-8859-1 transforme ces octets en caractères de contrôle (affichés ).
    """
    try:
        return content.decode("cp1252")
    except UnicodeDecodeError:
        return content.decode("iso-8859-1")


def _fetch_csv_semicolon(url: str, session: requests.Session) -> list[dict[str, str]]:
    response = session.get(url, timeout=120)
    response.raise_for_status()
    text = _decode_legacy_csv(response.content)
    return list(csv.DictReader(io.StringIO(text), delimiter=";"))


def _fetch_csv_comma(url: str, session: requests.Session) -> list[dict[str, str]]:
    response = session.get(url, timeout=120)
    response.raise_for_status()
    text = response.content.decode("utf-8")
    return list(csv.DictReader(io.StringIO(text)))


def fetch_aides_entreprises(session: requests.Session | None = None) -> dict[str, Any]:
    """Charge les tables aides-entreprises.fr."""
    session = session or requests.Session()
    data: dict[str, Any] = {}
    for name in AIDES_ENTREPRISES_FILES:
        url = f"{AIDES_ENTREPRISES_BASE}/{name}.csv"
        data[name] = _fetch_csv_semicolon(url, session)
    return data


def fetch_tee(session: requests.Session | None = None) -> list[dict[str, str]]:
    """
    Catalogue TEE (Transition écologique des entreprises) sur data.gouv.fr.
    Déjà au format dispositif-aide (schéma core).
    """
    session = session or requests.Session()
    return _fetch_csv_comma(TEE_CSV_URL, session)
