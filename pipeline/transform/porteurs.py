"""Canonicalisation des porteurs (harmonisation inter-sources).

Les sources expriment un même organisme différemment :
  - aides-entreprises.fr : casse propre / forme courte (« Bpifrance », « ADEME »)
  - catalogue TEE        : MAJUSCULES / nom long (« BPIFRANCE »,
                           « AGENCE DE L ENVIRONNEMENT … (ADEME) »)

Cette passe (à exécuter APRÈS la fusion des sources) regroupe les variantes et
réécrit le champ `porteurs` de chaque dispositif avec une forme canonique.

Signaux de regroupement :
  - forme normalisée identique (casse / accents / ponctuation) ;
  - acronyme entre parenthèses « …(ADEME) » ↔ libellé « ADEME » ;
  - SIREN identique (quand renseigné).

Choix de la forme canonique :
  - une table d'override (`PORTEUR_OVERRIDES`) est prioritaire ;
  - sinon on privilégie la forme la plus COMPLÈTE (la plus longue) ; la
    fréquence ne départage qu'entre variantes de taille similaire
    (`PORTEUR_SIMILAR_RATIO`), surtout pour retenir la bonne casse.
"""

from __future__ import annotations

import json
import re
import unicodedata
from collections import Counter

from pipeline.config import (
    PORTEUR_OVERRIDES,
    PORTEUR_SIMILAR_RATIO,
)

_PAREN = re.compile(r"\(([^)]{2,15})\)")
_NON_ALNUM = re.compile(r"[^a-z0-9\s]")
_WS = re.compile(r"\s+")
_HAS_LOWER = re.compile(r"[a-z]")
_HAS_UPPER = re.compile(r"[A-Z]")


def _normalize(value: str) -> str:
    text = unicodedata.normalize("NFD", (value or "").lower())
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = _NON_ALNUM.sub(" ", text)
    return _WS.sub(" ", text).strip()


def _acronym_keys(nom: str) -> set[str]:
    keys: set[str] = set()
    for match in _PAREN.finditer(nom):
        key = _normalize(match.group(1))
        if key and _HAS_LOWER.search(key) and len(key) >= 3:
            keys.add(key)
    token = nom.strip()
    if " " not in token:
        norm = _normalize(token)
        is_upper = token == token.upper() and bool(_HAS_UPPER.search(token))
        if norm and _HAS_LOWER.search(norm) and (is_upper or len(norm) <= 5):
            keys.add(norm)
    return keys


def _parse(raw: str | None) -> list:
    if not raw or not str(raw).strip() or str(raw).strip() == "[]":
        return []
    try:
        value = json.loads(raw)
    except (ValueError, TypeError):
        return []
    return value if isinstance(value, list) else []


class _UnionFind:
    def __init__(self) -> None:
        self.parent: dict[str, str] = {}

    def find(self, x: str) -> str:
        self.parent.setdefault(x, x)
        root = x
        while self.parent[root] != root:
            root = self.parent[root]
        while self.parent[x] != root:
            self.parent[x], x = root, self.parent[x]
        return root

    def union(self, a: str, b: str) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[ra] = rb


def _pick_canonical(
    members: list[str],
    count: Counter,
    sirens: dict[str, set[str]],
    norm_overrides: dict[str, dict[str, str]],
) -> dict[str, str]:
    # 1) Override prioritaire.
    for member in members:
        override = norm_overrides.get(_normalize(member))
        if override:
            return {"nom": override["nom"], "siren": override.get("siren", "")}

    # 2) Forme la plus complète ; fréquence pour départager les tailles proches.
    max_len = max(len(m) for m in members)
    band = [m for m in members if len(m) >= PORTEUR_SIMILAR_RATIO * max_len]
    band.sort(key=lambda m: (-count[m], -len(m), m))
    chosen = band[0]

    merged_sirens: set[str] = set()
    for member in members:
        merged_sirens |= sirens.get(member, set())
    siren = next(iter(merged_sirens)) if len(merged_sirens) == 1 else ""
    return {"nom": chosen, "siren": siren}


def canonicalize_porteurs(
    rows: list[dict[str, str]],
    overrides: dict[str, dict[str, str]] | None = None,
) -> list[dict[str, str]]:
    """Réécrit le champ `porteurs` de chaque ligne avec une forme canonique."""
    overrides = PORTEUR_OVERRIDES if overrides is None else overrides
    norm_overrides = {_normalize(k): v for k, v in overrides.items()}

    # 1) Collecte des libellés (fréquence + SIREN).
    count: Counter = Counter()
    sirens: dict[str, set[str]] = {}
    parsed: list[list] = []
    for row in rows:
        porteurs = _parse(row.get("porteurs", ""))
        parsed.append(porteurs)
        for entry in porteurs:
            if not isinstance(entry, dict):
                continue
            nom = (entry.get("nom") or "").strip()
            if not nom:
                continue
            count[nom] += 1
            siren = str(entry.get("siren") or "").strip()
            if siren:
                sirens.setdefault(nom, set()).add(siren)

    names = list(count)
    if not names:
        return rows

    # 2) Regroupement des variantes.
    uf = _UnionFind()
    by_norm: dict[str, list[str]] = {}
    by_acro: dict[str, list[str]] = {}
    by_siren: dict[str, list[str]] = {}
    for nom in names:
        uf.find(nom)
        by_norm.setdefault(_normalize(nom), []).append(nom)
        for key in _acronym_keys(nom):
            by_acro.setdefault(key, []).append(nom)
        for siren in sirens.get(nom, set()):
            by_siren.setdefault(siren, []).append(nom)
    for index in (by_norm, by_acro, by_siren):
        for group in index.values():
            for other in group[1:]:
                uf.union(group[0], other)

    groups: dict[str, list[str]] = {}
    for nom in names:
        groups.setdefault(uf.find(nom), []).append(nom)

    # 3) Forme canonique par groupe.
    canonical: dict[str, dict[str, str]] = {}
    for members in groups.values():
        chosen = _pick_canonical(members, count, sirens, norm_overrides)
        for member in members:
            canonical[member] = chosen

    # 4) Réécriture des porteurs.
    for row, porteurs in zip(rows, parsed):
        if not porteurs:
            continue
        out: list[dict] = []
        seen: set[str] = set()
        for entry in porteurs:
            if not isinstance(entry, dict):
                continue
            nom = (entry.get("nom") or "").strip()
            canon = canonical.get(nom)
            new_nom = canon["nom"] if canon else nom
            if not new_nom or new_nom in seen:
                continue
            seen.add(new_nom)
            new_entry: dict = {"nom": new_nom, "roles": entry.get("roles") or []}
            siren = (canon.get("siren") if canon else "") or str(entry.get("siren") or "").strip()
            if siren:
                new_entry["siren"] = siren
            out.append(new_entry)
        row["porteurs"] = json.dumps(out, ensure_ascii=False) if out else "[]"

    return rows
