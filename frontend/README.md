# RNASP — Frontend (volet Entreprises et professionnels)

Interface de visualisation du **Référentiel National des Aides et Subventions Publiques**.
Stack : **Vite + React + TypeScript + DSFR** (Système de design de l'État).

Les données sont récupérées **directement dans le navigateur** depuis l'export CSV du Grist
(table `Dispositifs_aide_professionnels`), conforme au schéma Etalab
[`dispositif-aide-professionnels`](https://github.com/etalab/schema-dispositif-aide).

## Fonctionnalités

- **Catalogue** : recherche plein texte + filtres (type d'aide, portée géographique, taille
  d'entreprise, porteur), cartes paginées et fiche détaillée par dispositif. Export CSV/JSON
  des résultats filtrés.
- **Pilotage** : tableau de bord filtrable par porteur (volumétrie, répartitions par
  type/portée/taille/porteur/région, fraîcheur : aides clôturant sous 90 jours, à actualiser
  après 18 mois, déjà clôturées ; complétude des champs ; aides en doublon potentiel).
- **Dédoublonnage** : similarité de contenu (titre, description, éligibilité) avec seuil
  ajustable. Les rapprochements sont séparés en **doublons probables** (même territoire ou
  même URL source) et **familles territoriales** (contenu proche, territoires distincts).
  Une section **porteurs à harmoniser** regroupe les libellés qui désignent probablement
  le même organisme. Export CSV/JSON des groupes.
- **À propos** : présentation du volet, lien vers la base Grist, charte et processus de
  gouvernance.
- **Lien Grist** clair partout : la consultation se fait dans l'app, l'édition dans Grist après
  connexion **ProConnect** (droits attribués par correspondance du domaine e-mail du porteur).

## Pistes / à venir

- **Identifiant pivot partageable** (façon RNB) : id court préfixé `fr_aides_…`, base32 sans
  caractères ambigus + caractère de contrôle ; permaliens par aide (`/aides/:id`). Le minting
  (attribution + persistance) devra se faire côté pipeline/Grist, pas dans ce front read-only.
  Un prototype de calcul existe dans [`pipeline/id_pivot.py`](../pipeline/id_pivot.py) ; il
  n'est pas encore branché au pipeline, au CSV ni à cette interface.
- **Vérification automatique des sources** : tous les X mois (ou après dépassement de la
  `date_cloture`), interroger l'`url_source` pour vérifier que l'aide est toujours active et que
  la page n'a pas changé (détection de modification / lien mort), et signaler les écarts.
- **Diffusion** : widget embarquable pour les sites des porteurs.
- **Parcours bénéficiaire** : « trouver les aides pour mon entreprise » (taille, secteur NAF,
  région).
- **Carte de France** de la couverture géographique (choroplèthe).

## Démarrage

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
```

```bash
npm run typecheck  # vérification des types (tsc --noEmit)
npm run build      # typecheck + build de production dans dist/
npm run preview    # prévisualisation du build
npm run deploy     # build + déploiement Firebase Hosting
```

`npm run deploy` appelle `firebase deploy`. La CLI Firebase doit être disponible ;
le projet cible est celui de [`.firebaserc`](.firebaserc).

## Configuration

Tout est centralisé dans [`src/config.ts`](src/config.ts) : URL d'export CSV du Grist, lien vers
le document Grist, lien vers le schéma. Les types partagés sont dans [`src/types.ts`](src/types.ts).

> Note CORS : si le serveur Grist n'autorise pas la requête depuis le navigateur, l'app affiche
> un message d'erreur clair avec un repli permettant de charger un export CSV manuellement.
