import { useRef, useState } from "react";
import { GRIST_DOC_URL, APP_NAME } from "../config";

// Onglets DSFR pilotés en React : le JS DSFR n'étant pas chargé (seul le CSS
// l'est, cf. main.tsx), on ne rend que le panneau actif et on gère nous-mêmes
// l'état + la navigation clavier, tout en conservant le balisage et l'ARIA DSFR.

interface Tab {
  id: string;
  label: string;
  icon: string;
  render: () => JSX.Element;
}

function Charte() {
  return (
    <>
      <p className="fr-text--lead">
        Le {APP_NAME} est une base partagée&nbsp;: sa valeur pour les entreprises dépend de ce que
        chaque porteur n'y inscrive qu'une information <strong>juste, unique et à jour</strong>.
      </p>
      <p>
        Cette charte est le texte de référence consultable par tous. Son acceptation formelle
        intervient dans le parcours d'édition&nbsp;: au moment où un porteur revendique ses
        dispositifs après connexion ProConnect. En contribuant au référentiel, le porteur s'engage
        à&nbsp;:
      </p>

      <ol className="fr-mb-4w">
        <li className="fr-mb-2w">
          <strong>Exactitude.</strong> Tenir à jour les informations de ses dispositifs
          (éligibilité, montants, dates d'ouverture et de clôture, contact, lien source) et les
          corriger sans délai en cas de changement.
        </li>
        <li className="fr-mb-2w">
          <strong>Unicité.</strong> Déclarer chaque dispositif <em>une seule fois</em>, ne pas
          recréer une fiche déjà existante, et signaler les doublons qu'il repère.
        </li>
        <li className="fr-mb-2w">
          <strong>Périmètre.</strong> N'éditer que les dispositifs portés par son organisme&nbsp;;
          pour une erreur sur une fiche tierce, la signaler au référent plutôt que de la modifier
          lui-même.
        </li>
        <li className="fr-mb-2w">
          <strong>Conformité.</strong> Respecter le schéma de données commun (champs, vocabulaires
          contrôlés, formats) et le libellé normalisé de son organisme.
        </li>
        <li className="fr-mb-2w">
          <strong>Neutralité éditoriale.</strong> Rédiger de façon factuelle et non promotionnelle,
          dans un style homogène avec le reste de la base.
        </li>
        <li className="fr-mb-2w">
          <strong>Source officielle.</strong> Fournir et maintenir un lien vers la page de référence
          faisant autorité sur le dispositif.
        </li>
        <li className="fr-mb-2w">
          <strong>Ouverture.</strong> Accepter la publication et la réutilisation des données sous
          Licence Ouverte 2.0.
        </li>
        <li className="fr-mb-2w">
          <strong>Traçabilité.</strong> Accepter l'historisation de ses contributions et la
          consultation publique des fiches.
        </li>
      </ol>

      <div className="fr-callout fr-callout--blue-cumulus">
        <h3 className="fr-callout__title fr-h6">En résumé</h3>
        <p className="fr-callout__text fr-text--sm">
          Une information juste (1, 6), déclarée une seule fois (2, 3) et rédigée de façon homogène
          (4, 5)&nbsp;: ce sont les trois conditions qui font d'un assemblage de sources un véritable
          référentiel.
        </p>
      </div>
    </>
  );
}

function Fonctionnement() {
  return (
    <>
      <p className="fr-text--lead">
        Trois principes structurent le fonctionnement&nbsp;: une <strong>source de vérité unique</strong>{" "}
        par dispositif, une <strong>diffusion</strong> des mises à jour faite une seule fois, et une{" "}
        <strong>éditorialisation</strong> homogène et partagée.
      </p>

      <h3 className="fr-h5 fr-mt-4w">Rôles et droits d'accès</h3>
      <p>
        Quatre rôles suffisent, du plus large au plus restreint. Concrètement, ces droits se
        traduisent par des règles d'accès Grist&nbsp;: un porteur ne peut éditer que les lignes dont
        l'organisme correspond au domaine de son adresse e-mail&nbsp;; tout le reste lui est
        accessible en lecture.
      </p>
      <ul className="fr-mb-4w">
        <li className="fr-mb-1w">
          <strong>Lecteur (public)</strong> — tout le monde, via cette interface en lecture seule.
          Aucune authentification, aucune écriture.
        </li>
        <li className="fr-mb-1w">
          <strong>Porteur (éditeur)</strong> — authentifié via ProConnect, droits limités à ses
          propres dispositifs (correspondance du domaine e-mail). Crée, édite et clôture ses fiches.
        </li>
        <li className="fr-mb-1w">
          <strong>Référent {APP_NAME}</strong> — arbitre les doublons entre porteurs, valide les
          fusions, gère la canonicalisation des porteurs, anime l'éditorialisation.
        </li>
        <li className="fr-mb-1w">
          <strong>Source automatique (compte technique)</strong> — le pipeline d'import qui
          pré-remplit la base, sans jamais écraser ce qu'un porteur a validé.
        </li>
      </ul>

      <h3 className="fr-h5 fr-mt-4w">Cycle de vie d'une fiche</h3>
      <p>
        Un statut simple rend l'ensemble lisible&nbsp;:{" "}
        <em>importée → revendiquée → validée → publiée → en maintenance → clôturée</em>. Une fiche
        naît d'un import automatique ou d'une saisie porteur&nbsp;; elle est «&nbsp;revendiquée&nbsp;»
        lorsqu'un porteur en prend la responsabilité (et devient dès lors la source de vérité, le
        pipeline cessant de la réécrire)&nbsp;; elle est «&nbsp;clôturée&nbsp;» quand sa date de
        clôture est dépassée, mais conservée pour l'historique.
      </p>

      <h3 className="fr-h5 fr-mt-4w">Pilier 1 — Déduplication des sources de vérité</h3>
      <p>
        Deux flux coexistent (import automatique et saisie porteur), d'où une règle de priorité
        explicite&nbsp;: <strong>le porteur officiel prime sur l'import automatique</strong>. Le
        pipeline complète, mais ne touche plus un champ qu'un porteur a validé. L'outil de
        dédoublonnage tourne en continu et <em>signale</em> les groupes&nbsp;; il ne fusionne jamais
        seul&nbsp;: le référent arbitre (fusionner, lier comme variantes, ou ignorer). L'identifiant
        pivot <code>fr_aides_…</code> sert d'ancrage stable pour tracer les fusions et rediriger les
        anciens identifiants sans casser les liens partagés.
      </p>

      <h3 className="fr-h5 fr-mt-4w">Pilier 2 — Diffusion des mises à jour</h3>
      <p>
        Grist reste la base de référence unique&nbsp;; cette interface la lit en quasi temps réel.
        Vers l'extérieur, la diffusion passe par des exports ouverts (CSV/JSON, API) sous Licence
        Ouverte, réutilisables par les sites des porteurs et un éventuel widget embarquable&nbsp;:
        une mise à jour faite une fois dans Grist se propage partout, au lieu d'être ressaisie sur
        dix sites. Deux mécanismes complètent cela&nbsp;: la vérification automatique des sources
        (re-contrôle du lien source après la date de clôture ou tous les quelques mois, avec
        signalement des écarts) et l'horodatage visible des fiches.
      </p>

      <h3 className="fr-h5 fr-mt-4w">Pilier 3 — Éditorialisation homogène et partagée</h3>
      <p>
        Trois leviers, du plus contraignant au plus souple. Le <strong>schéma Etalab</strong> comme
        colonne vertébrale (vocabulaires contrôlés sous forme de listes de choix plutôt que de texte
        libre). La <strong>canonicalisation des porteurs</strong>, pilotée par le référent, pour
        qu'un même organisme s'écrive toujours de la même manière. Et un{" "}
        <strong>guide de rédaction commun</strong> (ton neutre, longueurs cibles, pas de jargon),
        court et illustré d'un exemple. Le tableau de bord <em>Pilotage</em> sert de garde-fou{" "}
        <em>a posteriori</em> en rendant visibles les fiches sans porteur, à actualiser ou clôturant
        bientôt.
      </p>

      <h3 className="fr-h5 fr-mt-4w">Arbitrage</h3>
      <p>
        Une boucle simple suffit&nbsp;: le porteur édite librement dans son périmètre&nbsp;; tout ce
        qui le dépasse (doublon entre organismes, litige de propriété, ajout d'un nouveau porteur)
        remonte au référent, qui tranche et conserve la trace de la décision.
      </p>

      <div className="fr-callout fr-my-4w">
        <h3 className="fr-callout__title fr-h6">Éditer la base</h3>
        <p className="fr-callout__text fr-text--sm">
          La consultation se fait ici&nbsp;; l'édition se fait dans Grist après connexion ProConnect,
          dans le périmètre de votre organisme.
        </p>
        <a
          className="fr-btn fr-btn--sm fr-icon-external-link-line fr-btn--icon-right"
          href={GRIST_DOC_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          Ouvrir la base Grist
        </a>
      </div>
    </>
  );
}

const TABS: Tab[] = [
  { id: "charte", label: "Charte d'engagement", icon: "fr-icon-quill-pen-line", render: Charte },
  { id: "fonctionnement", label: "Fonctionnement", icon: "fr-icon-road-map-line", render: Fonctionnement },
];

export default function GovernanceTabs() {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const focusTab = (i: number) => {
    const next = (i + TABS.length) % TABS.length;
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      focusTab(active + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusTab(active - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusTab(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusTab(TABS.length - 1);
    }
  };

  const current = TABS[active];

  return (
    <div className="fr-tabs">
      <ul
        className="fr-tabs__list"
        role="tablist"
        aria-label="Gouvernance du référentiel"
        onKeyDown={onKeyDown}
      >
        {TABS.map((t, i) => (
          <li key={t.id} role="presentation">
            <button
              ref={(el) => (tabRefs.current[i] = el)}
              id={`tab-${t.id}`}
              className={`fr-tabs__tab ${t.icon} fr-tabs__tab--icon-left`}
              tabIndex={active === i ? 0 : -1}
              role="tab"
              aria-selected={active === i}
              aria-controls={`panel-${t.id}`}
              onClick={() => setActive(i)}
            >
              {t.label}
            </button>
          </li>
        ))}
      </ul>
      <div
        id={`panel-${current.id}`}
        className="fr-tabs__panel fr-tabs__panel--selected"
        role="tabpanel"
        aria-labelledby={`tab-${current.id}`}
        tabIndex={0}
      >
        {current.render()}
      </div>
    </div>
  );
}
