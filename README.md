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
| [les-aides.fr (CCI)](https://les-aides.fr/api) | API gratuite mais **non Licence Ouverte** : la CCI Hauts-de-France revendique la PI sur tout le contenu ; téléchargement intégral interdit, quota 720 req/jour (au-delà : convention), attribution « Contenu produit par Les-aides.fr » obligatoire, usage non lucratif. Recouvrement probablement fort avec `aides-entreprises.fr`. Intégration uniquement via convention CCI + arrangement de licence. |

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

### Vérification des sources

Colonnes : `source_url_origine`, `source_verifie_le`, `source_statut`,
`source_contenu_hash`, `source_snapshot`, `source_alerte` (à créer aussi dans Grist).

**Liens morts (sans Linkup)** — requêtes HTTP HEAD/GET, gratuit, parallélisable :

```bash
poetry run aides-check-links              # dry-run
poetry run aides-check-links --apply --workers 12
```

404 / erreur réseau → `source_statut=lien_mort`. 403 / timeout → `incertain`
(souvent pare-feu, pas forcément mort).

**Linkup (optionnel)** — URL manquantes + changements de contenu métier.
Clé : `LINKUP_API_KEY`. Hash = instantané sémantique (éligibilité, dates…), pas HTML brut.

```bash
export LINKUP_API_KEY=…
poetry run aides-linkup-enrich --apply --limit 20
poetry run aides-linkup-monitor --apply
```

CI hebdo : `.github/workflows/linkup-verify.yml` — `aides-check-links` toujours ;
`aides-linkup-monitor` seulement si le secret `LINKUP_API_KEY` est défini.

### Synchronisation vers Grist (optionnelle)

Pousse le CSV consolidé dans la table Grist par **upsert sur la colonne `id`**
(ajout / mise à jour, aucune suppression). La clé API se lit dans
`GRIST_API_KEY` — **ne jamais la committer ni la coller ailleurs**.

```bash
export GRIST_API_KEY=…                 # clé personnelle Grist
poetry run aides-grist-sync            # dry-run : affiche le diff, n'écrit rien
poetry run aides-grist-sync --apply    # écriture réelle (upsert)
```

Doc/table/base ciblés et colonne pivot : voir `GRIST_*` dans
[`pipeline/config.py`](pipeline/config.py) (surcharge possible via
`--doc/--table/--base/--key`). À lancer depuis une machine ayant accès au
serveur Grist.

## Architecture

```
pipeline/transform/
  common.py            # utilitaires partagés (dates, ids, déduplication)
  aides_entreprises.py # transform(data) — aides-entreprises.fr
  tee.py               # transform(rows) — catalogue TEE
  porteurs.py          # canonicalize_porteurs() — harmonisation inter-sources des porteurs
```

Nouvelle source : ajouter `pipeline/transform/<source>.py` + export dans `__init__.py`.

Après la fusion des sources, `canonicalize_porteurs` harmonise les libellés de
porteurs désignant le même organisme (TEE en MAJUSCULES / nom long vs
aides-entreprises en casse propre / forme courte). Forme canonique : la plus
complète (la plus longue) ; la fréquence ne départage qu'entre variantes de
taille similaire (réglage `PORTEUR_SIMILAR_RATIO`). Table d'override prioritaire :
`PORTEUR_OVERRIDES` dans `config.py`.

## Schéma cible

Référence : [`schema/dispositif-aide-professionnels.json`](schema/dispositif-aide-professionnels.json)

Extension **professionnels** (PR #8) : effectifs, taille, secteurs, NAF, bases juridiques, chaînage paiement, etc.

## Licence des données

[Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)
