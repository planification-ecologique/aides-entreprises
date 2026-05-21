# Aides entreprises — pipeline open data

Pipeline qui agrège les **aides publiques aux entreprises** en open data et produit un CSV au format **`dispositif-aide-professionnels`** ([PR #8](https://github.com/etalab/schema-dispositif-aide/pull/8)).

## Sources (entreprises)

| Source | Accès | Dispositifs |
|--------|--------|-------------|
| [Aides entreprises](https://www.data.gouv.fr/datasets/aides-entreprises/) | CSV publics `data.aides-entreprises.fr` | ~2 400 |
| [Catalogue TEE](https://www.data.gouv.fr/datasets/catalogue-des-dispositifs-daides-a-la-transition-ecologique-pour-les-entreprises/) | CSV data.gouv.fr | ~220 |

### Hors périmètre actuel

| Source | Statut |
|--------|--------|
| [Aides Territoires](https://www.data.gouv.fr/dataservices/api-aides-territoires/) | Retiré — périmètre territorial large, JWT requis |
| [Aides Agri](https://aides-agri.beta.gouv.fr/) | Pas de jeu open data public ; export CSV admin interne seulement ([`interop.py`](https://github.com/betagouv/aides-agri/blob/main/apps/aides/interop.py)). À intégrer quand publié sur data.gouv.fr |

## Prérequis

- Python 3.10+
- [Poetry](https://python-poetry.org/)

## Installation

```bash
poetry install
```

## Utilisation

```bash
poetry run aides-pipeline
# → output/dispositifs-aide-professionnels.csv
```

## Architecture

```
pipeline/transform/
  common.py            # utilitaires partagés (dates, ids, déduplication)
  aides_entreprises.py # transform(data) — aides-entreprises.fr
  tee.py               # transform(rows) — catalogue TEE
```

Nouvelle source : ajouter `pipeline/transform/<source>.py` + export dans `__init__.py`.

## Schéma cible

Référence : [`schema/dispositif-aide-professionnels.json`](schema/dispositif-aide-professionnels.json)

Extension **professionnels** (PR #8) : effectifs, taille, secteurs, NAF, bases juridiques, chaînage paiement, etc.

## Licence des données

[Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)
