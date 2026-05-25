"""Tests du snapshot sémantique (sans appel API)."""

from pipeline.linkup.snapshot import (
    canonical_snapshot,
    diff_snapshot_fields,
    serialize_snapshot,
    snapshot_hash,
)


def test_snapshot_hash_ignores_whitespace_and_case():
    a = {"titre_sur_page": "  Prime  Verte  ", "statut_dispositif": "Actif"}
    b = {"titre_sur_page": "prime verte", "statut_dispositif": "actif"}
    assert snapshot_hash(a) == snapshot_hash(b)


def test_diff_detects_eligibility_change_only():
    old = serialize_snapshot(
        {
            "criteres_eligibilite": "PME de moins de 250 salariés",
            "montants_mentions": "jusqu'à 10 000 €",
        }
    )
    new = {
        "criteres_eligibilite": "PME de moins de 50 salariés",
        "montants_mentions": "jusqu'à 10 000 €",
    }
    alerts = diff_snapshot_fields(old, new)
    assert alerts == ["eligibilite"]


def test_diff_empty_when_unchanged():
    snap = canonical_snapshot({"statut_dispositif": "actif"})
    assert diff_snapshot_fields(serialize_snapshot(snap), snap) == []


if __name__ == "__main__":
    test_snapshot_hash_ignores_whitespace_and_case()
    test_diff_detects_eligibility_change_only()
    test_diff_empty_when_unchanged()
    print("ok")
