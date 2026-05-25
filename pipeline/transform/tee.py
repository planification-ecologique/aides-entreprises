"""Transformation catalogue TEE (data.gouv.fr) → dispositif-aide-professionnels."""

from __future__ import annotations

import re

from pipeline.transform.common import (
    empty_professionnels_fields,
    iso_from_date,
    iso_now,
    truncate,
)


def _parse_eligibilite(text: str) -> dict[str, str]:
    """Extrait champs professionnels depuis le texte structuré TEE."""
    result = {
        "eligibilite_minimum_annees_existence": "",
        "ciblage_secteurs_activite": "tous secteurs d'activités",
        "ciblage_naf": "",
        "ciblage_naf_exclusions": "",
    }
    if not text:
        return result

    sector_match = re.search(
        r"Eligibilité Sectorielle\s*:\s*(.+?)(?:\n|$)", text, re.IGNORECASE
    )
    if sector_match and "tous secteurs" in sector_match.group(1).lower():
        result["ciblage_secteurs_activite"] = "tous secteurs d'activités"

    naf_match = re.search(
        r"Secteurs principalement concernés[^:\n]*:\s*([A-Z0-9.|]+)",
        text,
        re.IGNORECASE,
    )
    if naf_match:
        result["ciblage_naf"] = naf_match.group(1).strip()

    years_match = re.search(r"Au moins (\d+) ans", text, re.IGNORECASE)
    if years_match:
        result["eligibilite_minimum_annees_existence"] = years_match.group(1)

    return result


def transform(rows: list[dict[str, str]]) -> list[dict[str, str]]:
    """
    Enrichit l'export TEE (déjà au format dispositif-aide core) avec l'extension professionnels.
    """
    now = iso_now()
    output: list[dict[str, str]] = []

    for source in rows:
        row_id = (source.get("id") or "").strip()
        if not row_id:
            continue

        eligibilite = (source.get("eligibilite") or "").strip()
        parsed = _parse_eligibilite(eligibilite)
        date_maj = iso_from_date(source.get("date_mise_a_jour", "")) or now
        url_source = (source.get("url_source") or "").strip()

        output.append(
            {
                "id": row_id,
                "titre": (source.get("titre") or "").strip(),
                "promesse": (source.get("promesse") or "").strip(),
                "description": truncate((source.get("description") or "").strip(), 5000),
                "eligibilite": eligibilite or "• Non renseigné",
                "types_aides": (source.get("types_aides") or "financement").strip(),
                "porteurs": (source.get("porteurs") or "[]").strip(),
                "programmes_parents": (source.get("programmes_parents") or "").strip(),
                "url_source": url_source,
                "source_url_origine": "open_data" if url_source else "",
                "cibles": "professionnels",
                "eligibilite_geographique": (
                    source.get("eligibilite_geographique") or "PAYS-99100"
                ).strip(),
                "eligibilite_geographique_exclusions": (
                    source.get("eligibilite_geographique_exclusions") or ""
                ).strip(),
                "date_ouverture": iso_from_date(source.get("date_ouverture", "")),
                "date_cloture": iso_from_date(source.get("date_cloture", "")),
                "date_mise_a_jour": date_maj,
                **empty_professionnels_fields(**parsed),
            }
        )

    return output
