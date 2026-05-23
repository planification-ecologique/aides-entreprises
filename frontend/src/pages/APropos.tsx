import { GRIST_DOC_URL, SCHEMA_URL, APP_NAME, APP_TITLE, APP_SEGMENT } from "../config";
import GovernanceTabs from "./Gouvernance";

export default function APropos() {
  return (
    <div className="fr-container fr-py-6w" style={{ maxWidth: 820 }}>
      <h1 className="fr-h2">À propos du {APP_NAME}</h1>
      <p className="fr-text--lead">
        {APP_TITLE} — volet «&nbsp;{APP_SEGMENT}&nbsp;».
      </p>

      <p>
        Le {APP_NAME} vise une approche transverse du recensement des aides et subventions
        publiques. Ce premier volet couvre les <strong>entreprises et professionnels</strong>&nbsp;:
        il agrège les dispositifs d'aide dans une base unique, conforme au schéma de données
        ouvert <em>dispositif-aide-professionnels</em>, et en propose une visualisation simple.
      </p>

      <h2 className="fr-h4 fr-mt-4w">Une base éditable par les porteurs</h2>
      <p>
        Les données sont hébergées dans un document <strong>Grist</strong> partagé. La base est
        configurée pour que <strong>chaque porteur puisse éditer les aides qui le concernent</strong>,
        une fois authentifié via <strong>ProConnect</strong>&nbsp;: les droits d'édition sont
        attribués en faisant correspondre le <strong>domaine de l'adresse e-mail</strong> du porteur
        connecté à l'organisme porteur du dispositif. Chacun reste ainsi autonome sur ses propres
        aides, dans un cadre commun garantissant la cohérence de l'ensemble.
      </p>

      <div className="fr-callout fr-callout--blue-cumulus fr-my-4w">
        <h3 className="fr-callout__title fr-h5">Consulter et éditer la base</h3>
        <p className="fr-callout__text">
          La consultation se fait ici&nbsp;; l'édition se fait directement dans Grist après
          connexion ProConnect.
        </p>
        <a
          className="fr-btn fr-icon-external-link-line fr-btn--icon-right"
          href={GRIST_DOC_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          Ouvrir la base Grist
        </a>
      </div>

      <h2 className="fr-h4 fr-mt-4w">Deux usages clés</h2>
      <p>
        Le <strong>catalogue</strong> permet de rechercher et filtrer les dispositifs par type
        d'aide, portée géographique, taille d'entreprise ciblée et porteur. La page{" "}
        <strong>dédoublonnage</strong> aide à la qualité de la base&nbsp;: elle rapproche
        automatiquement les dispositifs aux intitulés très proches, afin de repérer les
        redondances entre opérateurs et de les traiter à la source dans Grist.
      </p>

      <h2 className="fr-h4 fr-mt-4w">Données et licence</h2>
      <p>
        Le schéma cible est maintenu par Etalab (
        <a href={SCHEMA_URL} target="_blank" rel="noopener noreferrer">
          schema-dispositif-aide
        </a>
        ). Sauf mention contraire, les données sont diffusées sous{" "}
        <a
          href="https://www.etalab.gouv.fr/licence-ouverte-open-licence/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Licence Ouverte 2.0
        </a>
        . Cette interface est un démonstrateur de visualisation&nbsp;; elle ne modifie jamais la
        base&nbsp;: toute édition passe par Grist.
      </p>

      <h2 className="fr-h4 fr-mt-6w" id="gouvernance">Gouvernance</h2>
      <p>
        Ce qui transforme un assemblage de sources en un véritable référentiel&nbsp;: la charte que
        les porteurs s'engagent à respecter, et le processus de fonctionnement (rôles et droits,
        cycle de vie des fiches, déduplication des sources de vérité, diffusion des mises à jour et
        éditorialisation partagée).
      </p>
      <GovernanceTabs />
    </div>
  );
}
