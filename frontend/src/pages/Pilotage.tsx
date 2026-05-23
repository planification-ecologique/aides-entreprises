import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAides } from "../App";
import DataState from "../components/DataState";
import BarChart from "../components/BarChart";
import SearchableSelect from "../components/SearchableSelect";
import { computeKpis, computeQualityIssues, countValues, pctOf, QUALITY_WARN_PCT, regionsDistribution } from "../lib/stats";
import { DUPLICATE_DEFAULT_THRESHOLD, duplicateStatsForSelection } from "../lib/duplicates";
import { TYPE_LABELS, TAILLE_LABELS } from "../lib/data";
import { GRIST_DOC_URL } from "../config";

interface MetricTileProps {
  count: number;
  label: string;
  total: number;
  showPct?: boolean;
  warnPct?: number;
  hint?: string;
  href?: string;
  loading?: boolean;
}

function MetricTile({
  count,
  label,
  total,
  showPct = true,
  warnPct = QUALITY_WARN_PCT,
  hint,
  href,
  loading = false,
}: MetricTileProps) {
  const pct = pctOf(count, total);
  const elevated = showPct && pct > warnPct;
  const className = [
    "rnasp-stat",
    "rnasp-stat--dense",
    elevated && "rnasp-stat--warn",
    href && "rnasp-stat--link",
  ]
    .filter(Boolean)
    .join(" ");

  const body = (
    <>
      <div className="rnasp-stat__head">
        <span className="rnasp-stat__num">{loading ? "…" : count.toLocaleString("fr-FR")}</span>
        {showPct && total > 0 && !loading && (
          <span className={`rnasp-stat__pct${elevated ? " rnasp-stat__pct--warn" : ""}`}>
            {pct}&nbsp;%
          </span>
        )}
      </div>
      <div className="rnasp-stat__label">{label}</div>
      {hint && (
        <p className="rnasp-stat__hint">{hint}</p>
      )}
      {href && !loading && <span className="fr-link fr-link--sm rnasp-stat__action">Voir le détail →</span>}
    </>
  );

  if (href) {
    return (
      <Link to={href} className={className}>
        {body}
      </Link>
    );
  }
  return <div className={className}>{body}</div>;
}

function PilotageInner() {
  const { aides, similarityGroups, similarityReady } = useAides();
  const [selPorteur, setSelPorteur] = useState("");

  const porteurSelectOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of aides) {
      for (const p of a._porteurNames) {
        if (!p) continue;
        map.set(p, (map.get(p) || 0) + 1);
      }
    }
    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "fr"))
      .map(([name, count]) => ({
        value: name,
        label: name,
        hint: count.toLocaleString("fr-FR"),
      }));
  }, [aides]);

  const filtered = useMemo(() => {
    if (!selPorteur) return aides;
    return aides.filter((a) => a._porteurNames.includes(selPorteur));
  }, [aides, selPorteur]);

  const kpis = useMemo(() => computeKpis(filtered), [filtered]);
  const qualityIssues = useMemo(() => computeQualityIssues(filtered), [filtered]);
  const duplicateOnly = useMemo(
    () => (similarityGroups || []).filter((g) => g.kind === "duplicate"),
    [similarityGroups]
  );
  const dupStats = useMemo(() => {
    if (!similarityGroups) return { groupCount: 0, affected: 0 };
    return duplicateStatsForSelection(duplicateOnly, filtered);
  }, [similarityGroups, duplicateOnly, filtered]);
  const byType = useMemo(() => countValues(filtered, (a) => a._types, TYPE_LABELS), [filtered]);
  const byTaille = useMemo(() => countValues(filtered, (a) => a._tailles, TAILLE_LABELS), [filtered]);
  const byScope = useMemo(() => countValues(filtered, (a) => a._scopes), [filtered]);
  const byPorteur = useMemo(
    () => countValues(filtered, (a) => a._porteurNames).slice(0, 10),
    [filtered]
  );
  const byRegion = useMemo(() => regionsDistribution(filtered).slice(0, 10), [filtered]);

  return (
    <>
      <section className="rnasp-hero fr-py-6w fr-mb-4w">
        <div className="fr-container">
          <h1 className="fr-h2 fr-mb-1w">Pilotage du référentiel</h1>
          <p className="fr-text--lead" style={{ maxWidth: "62ch" }}>
            Suivi de la fraîcheur, de la complétude et des doublons potentiels. Données en direct
            depuis la base Grist.
          </p>
        </div>
      </section>

      <div className="fr-container fr-mb-8w">
        <div className="fr-grid-row fr-grid-row--gutters fr-mb-5w fr-grid-row--middle">
          <div className="fr-col-12 fr-col-md-8">
            <SearchableSelect
              options={porteurSelectOptions}
              value={selPorteur}
              onChange={setSelPorteur}
              placeholder="Rechercher un porteur…"
              allLabel="Tous les porteurs"
              ariaLabel="Filtrer par porteur"
            />
          </div>
          {selPorteur && (
            <div className="fr-col-12 fr-col-md-4">
              <button
                type="button"
                className="fr-btn fr-btn--tertiary-no-outline fr-icon-close-line fr-btn--icon-left fr-mt-md-4w"
                onClick={() => setSelPorteur("")}
              >
                Réinitialiser le filtre
              </button>
            </div>
          )}
        </div>

        {selPorteur && (
          <p className="fr-text--sm fr-text-mention--grey fr-mb-4w">
            Vue filtrée pour <strong>{selPorteur}</strong> —{" "}
            {kpis.total.toLocaleString("fr-FR")} dispositif{kpis.total > 1 ? "s" : ""}.
          </p>
        )}

        <section className="fr-mb-5w" aria-labelledby="pilotage-qualite">
          <h2 id="pilotage-qualite" className="fr-h4 fr-mb-3w">
            Qualité et fraîcheur
          </h2>

          <h3 className="fr-h6 fr-mb-2w">Fraîcheur</h3>
          <div className="rnasp-stats rnasp-stats--dense fr-mb-3w">
            <MetricTile
              count={kpis.bientotCloture}
              label="clôturent sous 90 j"
              total={kpis.total}
            />
            <MetricTile
              count={kpis.aActualiser}
              label="à actualiser (> 18 mois)"
              total={kpis.total}
            />
            {kpis.cloturees > 0 && (
              <MetricTile
                count={kpis.cloturees}
                label="déjà clôturées"
                total={kpis.total}
              />
            )}
          </div>

          <h3 className="fr-h6 fr-mb-2w">Doublons potentiels</h3>
          <div className="rnasp-stats rnasp-stats--dense fr-mb-3w">
            <MetricTile
              count={dupStats.affected}
              label="aides en doublon potentiel"
              total={kpis.total}
              loading={!similarityReady}
              href={similarityReady ? "/doublons" : undefined}
              hint={
                similarityReady
                  ? `${dupStats.groupCount.toLocaleString("fr-FR")} groupe${dupStats.groupCount > 1 ? "s" : ""} · seuil ${Math.round(DUPLICATE_DEFAULT_THRESHOLD * 100)} %`
                  : "analyse en cours"
              }
              showPct={similarityReady}
            />
          </div>

          <h3 className="fr-h6 fr-mb-2w">Champs manquants ou incomplets</h3>
          {qualityIssues.length === 0 ? (
            <div className="fr-alert fr-alert--success fr-alert--sm fr-mb-3w">
              <p>Aucun problème de complétude détecté sur cette sélection.</p>
            </div>
          ) : (
            <div className="rnasp-stats rnasp-stats--dense fr-mb-3w">
              {qualityIssues.map((q) => (
                <MetricTile
                  key={q.id}
                  count={q.count}
                  label={q.label}
                  total={kpis.total}
                />
              ))}
            </div>
          )}

          <p className="fr-text--sm" style={{ color: "var(--text-mention-grey)", maxWidth: "70ch" }}>
            Les corrections se font dans Grist. Les doublons sont à vérifier manuellement avant
            toute fusion.
          </p>
        </section>

        <section className="fr-mb-5w" aria-labelledby="pilotage-volumetrie">
          <h2 id="pilotage-volumetrie" className="fr-h4 fr-mb-3w">
            Volumétrie
          </h2>
          <div className="rnasp-stats">
            <div className="rnasp-stat">
              <div className="rnasp-stat__num">{kpis.total.toLocaleString("fr-FR")}</div>
              <div className="rnasp-stat__label">dispositifs</div>
            </div>
            {!selPorteur && (
              <div className="rnasp-stat">
                <div className="rnasp-stat__num">{kpis.porteurs.toLocaleString("fr-FR")}</div>
                <div className="rnasp-stat__label">porteurs d'aides</div>
              </div>
            )}
            <div className="rnasp-stat">
              <div className="rnasp-stat__num">{kpis.national.toLocaleString("fr-FR")}</div>
              <div className="rnasp-stat__label">aides nationales</div>
            </div>
            <div className="rnasp-stat">
              <div className="rnasp-stat__num">{kpis.territorial.toLocaleString("fr-FR")}</div>
              <div className="rnasp-stat__label">aides territoriales</div>
            </div>
          </div>
        </section>

        <section aria-labelledby="pilotage-repartitions">
          <h2 id="pilotage-repartitions" className="fr-h4 fr-mb-3w">
            Répartitions
          </h2>
          <div className="rnasp-charts-stack">
            <div className="rnasp-charts rnasp-charts--triple">
              <BarChart
                title="Répartition par type d'aide"
                data={byType}
                total={kpis.total}
                color="var(--background-action-high-blue-france)"
                compact
              />
              <BarChart
                title="Portée géographique"
                data={byScope}
                total={kpis.total}
                color="var(--artwork-minor-green-emeraude, #00a95f)"
                compact
              />
              <BarChart
                title="Tailles d'entreprises ciblées"
                data={byTaille}
                total={kpis.total}
                color="var(--artwork-minor-purple-glycine, #a558a0)"
                compact
              />
            </div>
            <div className="rnasp-charts rnasp-charts--pair">
              <BarChart
                title="Aides régionales par région"
                data={byRegion}
                color="var(--artwork-minor-blue-cumulus, #417dc4)"
                emptyLabel="Aucune aide régionale"
                compact
              />
              {!selPorteur && (
                <BarChart
                  title="Principaux porteurs (top 10)"
                  data={byPorteur}
                  total={kpis.total}
                  color="var(--background-action-high-blue-france)"
                  compact
                />
              )}
            </div>
          </div>
        </section>

        <div className="fr-callout fr-callout--blue-cumulus fr-mt-5w">
          <h2 className="fr-callout__title fr-h6">Améliorer la qualité de la base</h2>
          <p className="fr-callout__text fr-text--sm">
            Corrigez les champs manquants et les doublons signalés ci-dessus directement dans
            Grist.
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
