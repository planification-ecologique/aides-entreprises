# Aides entreprises — frontend RNASP & pipeline open data

<img width="1163" height="876" alt="Screenshot 2026-11-12 at 3 23 51 PM" src="https://github.com/user-attachments/assets/6e3e6ca4-3df1-42bf-b837-325a3397f7a6" />

Monorepo qui expose une **interface de consultation** (RNASP — volet Entreprises et professionnels), agrège les **aides publiques aux entreprises** en open data, et produit un CSV au format **`dispositif-aide-professionnels`** ([PR #8](https://github.com/etalab/schema-dispositif-aide/pull/8)).

| Volet | Rôle | Stack |
|-------|------|-------|
| [`frontend/`](frontend/) | Catalogue, pilotage, dédoublonnage | Vite, React, TypeScript, DSFR |
| [`pipeline/`](pipeline/) | Agrégation, normalisation, export CSV, sync Grist | Python 3.10+, Poetry |

Le frontend charge l'export CSV **directement dans le navigateur** (consultation read-only, édition dans Grist via ProConnect). Le pipeline alimente la table Grist `Dispositifs_aide_professionnels`.

## Prérequis

- Node.js 18+ et npm — frontend
- Python 3.10+ et [Poetry](https://python-poetry.org/) — pipeline

## Frontend (RNASP)

Interface de visualisation du référentiel : **catalogue** (recherche, filtres, fiches),
**pilotage** (volumétrie, répartitions, fraîcheur et complétude), **dédoublonnage**
(doublons probables, familles territoriales, porteurs à harmoniser), **à propos**
(charte et gouvernance). Export CSV/JSON des résultats filtrés et des groupes de
dédoublonnage.

### Démarrage

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
```

```bash
npm run typecheck   # vérification des types
npm run build       # build de production dans dist/
npm run preview     # prévisualisation du build
npm run deploy      # build + déploiement Firebase Hosting
```

`npm run deploy` appelle `firebase deploy` : la CLI Firebase doit être
disponible, et le projet cible est celui de [`frontend/.firebaserc`](frontend/.firebaserc).

Configuration (URL export Grist, liens document/schéma) : [`frontend/src/config.ts`](frontend/src/config.ts).
Détails fonctionnels et pistes à venir : [`frontend/README.md`](frontend/README.md).

> **CORS** : si Grist bloque la requête depuis le navigateur, l'app propose un repli
> (chargement manuel d'un export CSV).

## Pipeline

### Installation

```bash
poetry install
```

### Utilisation

```bash
poetry run aides-pipeline
# → output/dispositifs-aide-professionnels.csv
```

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

## Architecture

### Frontend

```
frontend/src/
  pages/          # Catalogue, Pilotage, Doublons, À propos (dont gouvernance)
  components/     # cartes, graphiques, filtres, export
  lib/            # chargement CSV, stats, dédoublonnage, géo
  config.ts       # URLs Grist et métadonnées app
```

### Pipeline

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

Extension **professionnels** ([PR #8](https://github.com/etalab/schema-dispositif-aide/pull/8), fusionnée dans `etalab/schema-dispositif-aide`) : effectifs, taille, secteurs, NAF, bases juridiques, chaînage paiement, etc.

## Licences

- Code : [MIT](LICENSE)
- Données : [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)
