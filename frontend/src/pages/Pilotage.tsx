import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAides } from "../App";
import DataState from "../components/DataState";
import BarChart from "../components/BarChart";
import { computeKpis, countValues, regionsDistribution } from "../lib/stats";
import { TYPE_LABELS, TAILLE_LABELS } from "../lib/data";
import { GRIST_DOC_URL } from "../config";

function PilotageInner() {
  const { aides } = useAides();

  const kpis = useMemo(() => computeKpis(aides), [aides]);
  const byType = useMemo(() => countValues(aides, (a) => a._types, TYPE_LABELS), [aides]);
  const byTaille = useMemo(() => countValues(aides, (a) => a._tailles, TAILLE_LABELS), [aides]);
  const byScope = useMemo(() => countValues(aides, (a) => a._scopes), [aides]);
  const byPorteur = useMemo(
    () => countValues(aides, (a) => a._porteurNames).slice(0, 12),
    [aides]
  );
  const byRegion = useMemo(() => regionsDistribution(aides).slice(0, 12), [aides]);

  return (
    <>
      <section className="rnasp-hero fr-py-6w fr-mb-4w">
        <div className="fr-container">
          <h1 className="fr-h2 fr-mb-1w">Pilotage du référentiel</h1>
          <p className="fr-text--lead" style={{ maxWidth: "62ch" }}>
            Vue d'ensemble des dispositifs d'aide recensés : volumétrie, répartitions et
            indicateurs de fraîcheur. Données en direct depuis la base Grist.
          </p>
        </div>
      </section>

      <div className="fr-container fr-mb-8w">
        {/* Indicateurs clés */}
        <div className="rnasp-stats fr-mb-5w">
          <div className="rnasp-stat">
            <div className="rnasp-stat__num">{kpis.total.toLocaleString("fr-FR")}</div>
            <div className="rnasp-stat__label">dispositifs référencés</div>
          </div>
          <div className="rnasp-stat">
            <div className="rnasp-stat__num">{kpis.porteurs.toLocaleString("fr-FR")}</div>
            <div className="rnasp-stat__label">porteurs d'aides</div>
          </div>
          <div className="rnasp-stat">
            <div className="rnasp-stat__num">{kpis.national.toLocaleString("fr-FR")}</div>
            <div className="rnasp-stat__label">aides nationales</div>
          </div>
          <div className="rnasp-stat">
            <div className="rnasp-stat__num">{kpis.territorial.toLocaleString("fr-FR")}</div>
            <div className="rnasp-stat__label">aides territoriales</div>
          </div>
          <div className="rnasp-stat rnasp-stat--warn">
            <div className="rnasp-stat__num">{kpis.bientotCloture.toLocaleString("fr-FR")}</div>
            <div className="rnasp-stat__label">clôturent sous 90&nbsp;jours</div>
          </div>
          <div className="rnasp-stat rnasp-stat--alert">
            <div className="rnasp-stat__num">{kpis.aActualiser.toLocaleString("fr-FR")}</div>
            <div className="rnasp-stat__label">à actualiser (&gt; 18&nbsp;mois)</div>
          </div>
        </div>

        {(kpis.cloturees > 0 || kpis.sansPorteur > 0) && (
          <div className="fr-alert fr-alert--info fr-alert--sm fr-mb-5w">
            <p>
              {kpis.cloturees > 0 && (
                <>
                  <strong>{kpis.cloturees.toLocaleString("fr-FR")}</strong> aide(s) ont une date de
                  fin déjà dépassée.{" "}
                </>
              )}
              {kpis.sansPorteur > 0 && (
                <>
                  <strong>{kpis.sansPorteur.toLocaleString("fr-FR")}</strong> aide(s) sans porteur
                  renseigné.{" "}
                </>
              )}
              À vérifier et corriger dans Grist.
            </p>
          </div>
        )}

        {/* Graphiques */}
        <div className="rnasp-charts">
          <BarChart
            title="Répartition par type d'aide"
            data={byType}
            total={kpis.total}
            color="var(--background-action-high-blue-france)"
          />
          <BarChart
            title="Portée géographique"
            data={byScope}
            total={kpis.total}
            color="var(--artwork-minor-green-emeraude, #00a95f)"
          />
          <BarChart
            title="Tailles d'entreprises ciblées"
            data={byTaille}
            total={kpis.total}
            color="var(--artwork-minor-purple-glycine, #a558a0)"
          />
          <BarChart
            title="Aides régionales par région"
            data={byRegion}
            color="var(--artwork-minor-blue-cumulus, #417dc4)"
            emptyLabel="Aucune aide régionale"
          />
          <div style={{ gridColumn: "1 / -1" }}>
            <BarChart
              title="Principaux porteurs (top 12)"
              data={byPorteur}
              total={kpis.total}
              color="var(--background-action-high-blue-france)"
            />
          </div>
        </div>

        <div className="fr-callout fr-callout--blue-cumulus fr-mt-5w">
          <h2 className="fr-callout__title fr-h6">Améliorer la qualité de la base</h2>
          <p className="fr-callout__text fr-text--sm">
            Les indicateurs de fraîcheur et la page{" "}
            <Link to="/doublons">doublons potentiels</Link> aident à repérer ce qui doit être
            corrigé. Les modifications se font dans la base Grist.
          </p>
          <a
            className="fr-btn fr-btn--secondary fr-icon-edit-line fr-btn--icon-left"
            href={GRIST_DOC_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ouvrir la base Grist
          </a>
        </div>
      </div>
    </>
  );
}

export default function Pilotage() {
  return (
    <DataState>
      <PilotageInner />
    </DataState>
  );
}
