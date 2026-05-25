"""Transformation aides-entreprises.fr → dispositif-aide-professionnels."""

from __future__ import annotations

import json
import re
from typing import Any

from pipeline.config import (
    DOMAIN_TO_SECTEUR,
    NATURE_TO_TYPES_AIDES,
    PROFIL_TO_SECTEUR,
    PROFIL_TO_TAILLE,
    REGION_CODE_TO_COG,
)
from pipeline.transform.common import (
    empty_professionnels_fields,
    extract_url,
    iso_from_date,
    iso_now,
    stable_id,
    truncate,
)


def _map_natures(nature_ids: str, natures_by_id: dict[str, str]) -> str:
    labels: list[str] = []
    for raw_id in (nature_ids or "").split(","):
        raw_id = raw_id.strip()
        if not raw_id:
            continue
        label = natures_by_id.get(raw_id, "").strip()
        if label and label not in labels:
            labels.append(label)
    types: list[str] = []
    for label in labels:
        mapped = NATURE_TO_TYPES_AIDES.get(label.lower())
        if mapped:
            for part in mapped.split("|"):
                if part not in types:
                    types.append(part)
    return "|".join(types) if types else "financement"


def _format_porteurs(financeur_ids: str, financeurs_by_id: dict[str, str]) -> str:
    porteurs: list[dict[str, Any]] = []
    for raw_id in (financeur_ids or "").split(","):
        raw_id = raw_id.strip()
        if not raw_id:
            continue
        nom = financeurs_by_id.get(raw_id, "").strip()
        if not nom:
            continue
        porteurs.append({"nom": nom, "roles": ["financeur"]})
    if not porteurs:
        return "[]"
    return json.dumps(porteurs, ensure_ascii=False)


def _territoire_to_cog(ter: dict[str, str]) -> str | None:
    t = ter.get("ter_fk_type", "")
    code = (ter.get("ter_code") or "").strip()
    insee = (ter.get("insee") or "").strip()
    if t == "1":
        return "PAYS-99100"
    if t == "3" and code:
        return f"DEP-{code.zfill(2)}"
    if t == "4" and insee:
        return f"COM-{insee}"
    if t == "-1":
        reg = REGION_CODE_TO_COG.get(code)
        if reg:
            return f"REG-{reg}"
    return None


def _department_from_territoire(
    ter_id: str, territoires: dict[str, dict[str, str]]
) -> str | None:
    current = territoires.get(ter_id.strip())
    visited: set[str] = set()
    while current and current.get("id_ter") not in visited:
        visited.add(current["id_ter"])
        if current.get("ter_fk_type") == "3" and current.get("ter_code"):
            return f"DEP-{current['ter_code'].zfill(2)}"
        parent_id = (current.get("ter_parent") or "").strip()
        if not parent_id or parent_id == "0":
            break
        current = territoires.get(parent_id)
    return None


def _eligibilite_geographique(
    aide: dict[str, str],
    territoires: dict[str, dict[str, str]],
) -> str:
    couverture = (aide.get("couverture_geo") or "").strip().lower()
    if couverture in ("aide nationale", "aide européenne"):
        return "PAYS-99100"

    cogs: list[str] = []
    for raw_id in (aide.get("territoires") or "").split(","):
        ter = territoires.get(raw_id.strip())
        if not ter:
            continue
        cog = _territoire_to_cog(ter)
        if cog and cog not in cogs:
            cogs.append(cog)

    if len(cogs) > 50:
        deps: list[str] = []
        for raw_id in (aide.get("territoires") or "").split(","):
            dep = _department_from_territoire(raw_id, territoires)
            if dep and dep not in deps:
                deps.append(dep)
        if deps:
            return "|".join(sorted(deps))

    if cogs:
        return "|".join(cogs[:30])

    return "PAYS-99100"


def _build_description(aide: dict[str, str]) -> str:
    parts: list[str] = []
    objet = (aide.get("aid_objet") or "").strip()
    operations = (aide.get("aid_operations_el") or "").strip()
    montant = (aide.get("aid_montant") or "").strip()
    if objet:
        parts.append(objet)
    if operations:
        parts.append(f"Opérations éligibles : {operations}")
    if montant:
        parts.append(f"Montant : {montant}")
    return truncate("\n\n".join(parts), 5000)


def _parse_effectifs(effectif: str) -> tuple[str, str, str]:
    text = (effectif or "").strip().lower()
    if not text:
        return "", "", ""

    mins: list[int] = []
    maxs: list[int] = []
    categories: list[str] = []

    if "micro" in text:
        categories.append("MIC")
        mins.append(0)
        maxs.append(9)

    for token in re.split(r",\s*", text):
        token = token.strip()
        if not token:
            continue
        if token.startswith("-") and token[1:].isdigit():
            upper = int(token[1:]) - 1
            mins.append(0)
            maxs.append(upper)
            if upper < 10:
                categories.append("MIC")
        elif token == "250 et plus":
            mins.append(250)
            categories.append("GE")
        elif re.match(r"^\d+-\d+$", token):
            low, high = (int(x) for x in token.split("-"))
            mins.append(low)
            maxs.append(high)
            if high <= 9:
                categories.append("MIC")
            elif high <= 249:
                categories.append("PME")
            else:
                categories.append("ETI")

    effectif_min = str(min(mins)) if mins else ""
    effectif_max = str(max(maxs)) if maxs and "250 et plus" not in text else ""
    taille = "|".join(dict.fromkeys(categories))
    return effectif_min, effectif_max, taille


def _parse_age_entreprise(age: str) -> str:
    text = (age or "").strip().lower()
    if "+ de 3 ans" in text and "- de 3 ans" not in text:
        return "3"
    return ""


def _format_bases_juridiques(reglements: str) -> str:
    text = (reglements or "").strip()
    if not text:
        return ""
    entries: list[dict[str, str]] = []
    for match in re.finditer(r"https?://[^\s\"'<>]+", text):
        url = match.group(0).rstrip(".,;)")
        start = max(0, match.start() - 120)
        label = text[start : match.start()].strip().split("\n")[-1].strip(" :;-")
        if not label or len(label) > 200:
            label = url
        entries.append({"libelle": truncate(label, 200), "lien": url})
    return json.dumps(entries, ensure_ascii=False) if entries else ""


def _ciblage_secteurs(
    domaine: str,
    profil_ids: str,
    profils_by_id: dict[str, str],
) -> str:
    profil_labels = [
        profils_by_id.get(pid.strip(), "").strip()
        for pid in (profil_ids or "").split(",")
        if pid.strip()
    ]
    if any("pme tous secteurs" in label.lower() for label in profil_labels):
        return "tous secteurs d'activités"
    if len(profil_labels) >= 6:
        return "tous secteurs d'activités"

    secteurs: list[str] = []
    domain_key = (domaine or "").strip()
    if domain_key in DOMAIN_TO_SECTEUR:
        for part in DOMAIN_TO_SECTEUR[domain_key].split("|"):
            if part not in secteurs:
                secteurs.append(part)

    for label in profil_labels:
        mapped = PROFIL_TO_SECTEUR.get(label)
        if mapped:
            for part in mapped.split("|"):
                if part not in secteurs:
                    secteurs.append(part)

    return "|".join(secteurs) if secteurs else "tous secteurs d'activités"


def _categorie_taille_from_profils(profil_ids: str, profils_by_id: dict[str, str]) -> str:
    categories: list[str] = []
    for pid in (profil_ids or "").split(","):
        label = profils_by_id.get(pid.strip(), "")
        mapped = PROFIL_TO_TAILLE.get(label.strip())
        if mapped:
            for part in mapped.split("|"):
                if part not in categories:
                    categories.append(part)
    return "|".join(categories)


def _professionnels_fields(
    aide: dict[str, str],
    profils_by_id: dict[str, str],
) -> dict[str, str]:
    effectif_min, effectif_max, taille_effectif = _parse_effectifs(aide.get("effectif", ""))
    taille_profils = _categorie_taille_from_profils(aide.get("profils", ""), profils_by_id)
    return empty_professionnels_fields(
        bases_juridiques=_format_bases_juridiques(aide.get("complements_reglements", "")),
        eligibilite_effectifs_minimum=effectif_min,
        eligibilite_effectifs_maximum=effectif_max,
        eligibilite_categorie_taille_entreprise=taille_profils or taille_effectif,
        eligibilite_minimum_annees_existence=_parse_age_entreprise(
            aide.get("age_entreprise", "")
        ),
        ciblage_secteurs_activite=_ciblage_secteurs(
            aide.get("id_domaine", ""),
            aide.get("profils", ""),
            profils_by_id,
        ),
    )


def _build_eligibilite(aide: dict[str, str]) -> str:
    bullets: list[str] = []
    for field, label in (
        ("aid_conditions", "Conditions"),
        ("aid_benef", "Bénéficiaires"),
        ("aid_validation", "Validation"),
        ("effectif", "Effectif"),
        ("duree_projet", "Durée du projet"),
        ("age_entreprise", "Âge de l'entreprise"),
    ):
        value = (aide.get(field) or "").strip()
        if value:
            bullets.append(f"• {label} : {value}")
    return "\n".join(bullets) if bullets else "• Non renseigné"


def transform(data: dict[str, Any]) -> list[dict[str, str]]:
    """Convertit aides-entreprises.fr vers dispositif-aide-professionnels."""
    natures_by_id = {r["id_typ"]: r["typ_libelle"] for r in data["natures"]}
    financeurs_by_id = {r["id_org"]: r["org_nom"] for r in data["financeurs"]}
    profils_by_id = {r["id_tut"]: r["tut_libelle"] for r in data["profils"]}
    territoires = {r["id_ter"]: r for r in data["territoires"]}
    now = iso_now()
    rows: list[dict[str, str]] = []

    for aide in data["aides"]:
        external_id = (aide.get("id_aid") or "").strip()
        if not external_id:
            continue

        titre = (aide.get("aid_nom") or "").strip() or f"Dispositif {external_id}"
        url_source = extract_url(aide.get("complements_sources", ""))
        if not url_source:
            url_source = extract_url(aide.get("complements_formulaires", ""))
        source_url_origine = "open_data" if url_source else ""

        rows.append(
            {
                "id": stable_id("aides-entreprises", external_id),
                "titre": titre,
                "promesse": "",
                "description": _build_description(aide),
                "eligibilite": _build_eligibilite(aide),
                "types_aides": _map_natures(aide.get("natures", ""), natures_by_id),
                "porteurs": _format_porteurs(aide.get("financeurs", ""), financeurs_by_id),
                "programmes_parents": "",
                "url_source": url_source,
                "source_url_origine": source_url_origine,
                "cibles": "professionnels",
                "eligibilite_geographique": _eligibilite_geographique(aide, territoires),
                "eligibilite_geographique_exclusions": "",
                "date_ouverture": "",
                "date_cloture": iso_from_date(aide.get("date_fin", "")),
                "date_mise_a_jour": now,
                **_professionnels_fields(aide, profils_by_id),
            }
        )

    return rows
