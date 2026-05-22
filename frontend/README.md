# RNASP — Frontend (volet Entreprises et professionnels)

Interface de visualisation du **Référentiel National des Aides et Subventions Publiques**.
Stack : **Vite + React + TypeScript + DSFR** (Système de design de l'État).

Les données sont récupérées **directement dans le navigateur** depuis l'export CSV du Grist
(table `Dispositifs_aide_professionnels`), conforme au schéma Etalab
[`dispositif-aide-professionnels`](https://github.com/etalab/schema-dispositif-aide).

## Fonctionnalités

- **Catalogue** : recherche plein texte + filtres (type d'aide, portée géographique, taille
  d'entreprise, porteur), cartes paginées et fiche détaillée par dispositif.
- **Doublons potentiels** : rapprochement automatique (similarité de titres + porteurs) pour
  repérer les redondances dans la base, avec seuil ajustable.
- **Lien Grist** clair partout : la consultation se fait dans l'app, l'édition dans Grist après
  connexion **ProConnect** (droits attribués par correspondance du domaine e-mail du porteur).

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
```

## Configuration

Tout est centralisé dans [`src/config.ts`](src/config.ts) : URL d'export CSV du Grist, lien vers
le document Grist, lien vers le schéma. Les types partagés sont dans [`src/types.ts`](src/types.ts).

> Note CORS : si le serveur Grist n'autorise pas la requête depuis le navigateur, l'app affiche
> un message d'erreur clair avec un repli permettant de charger un export CSV manuellement.
