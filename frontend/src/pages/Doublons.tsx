import { useMemo, useState } from "react";
import { useAides } from "../App";
import DataState from "../components/DataState";
import AideDetail from "../components/AideDetail";
import { findDuplicates, DUPLICATE_DEFAULT_THRESHOLD } from "../lib/duplicates";
import { findPorteurDuplicates } from "../lib/porteurs";
import { TypeBadges } from "../components/Badges";
import ExportButtons from "../components/ExportButtons";
import { formatDate, normalize } from "../lib/data";
import { duplicatesToCSV, duplicatesToJSON } from "../lib/export";
import { GRIST_DOC_URL } from "../config";
import type { Aide } from "../types";

function PorteurList({ names, commonNorms }: { names: string[]; commonNorms: Set<string> }) {
  if (names.length === 0) return <>Porteur non précisé</>;
  // Porteur(s) commun(s) au groupe en premier.
  const ordered = [...names].sort((a, b) => {
    const ca = commonNorms.has(normalize(a)) ? 0 : 1;
    const cb = commonNorms.has(normalize(b)) ? 0 : 1;
    return ca - cb;
  });
  return (
    <>
      {ordered.map((n, i) => {
        const isCommon = commonNorms.has(normalize(n));
        return (
          <span key={`${n}-${i}`}>
            {i > 0 && ", "}
            <span
              style={{
                fontWeight: isCommon ? 700 : undefined,
                color: isCommon ? "var(--text-default-grey)" : undefined,
              }}
            >
              {n}
            </span>
          </span>
        );
      })}
    </>
  );
}

function DupMember({
  aide,
  commonNorms,
  onOpen,
}: {
  aide: Aide;
  commonNorms: Set<string>;
  onOpen: (a: Aide) => void;
}) {
  return (
    <div className="rnasp-dup-member">
      <TypeBadges types={aide._types} />
      <p className="fr-text--bold fr-mb-1v fr-mt-1v">
        <button
          onClick={() => onOpen(aide)}
          style={{
            background: "none",
            border: "none",
            padding: 0,
            font: "inherit",
            color: "var(--text-action-high-blue-france)",
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          {aide.titre}
        </button>
      </p>
      <p className="fr-text--xs fr-mb-1v" style={{ color: "var(--text-mention-grey)" }}>
        <PorteurList names={aide._porteurNames} commonNorms={commonNorms} />
      </p>
      <p className="fr-text--xs fr-mb-1v" style={{ color: "var(--text-mention-grey)" }}>
        {aide._geo.map((g) => g.label).slice(0, 2).join(", ")}
        {aide.date_mise_a_jour ? ` · maj ${formatDate(aide.date_mise_a_jour)}` : ""}
      </p>
      <code className="fr-text--xs" style={{ wordBreak: "break-all" }}>
        {aide.id}
      </code>
    </div>
  );
}

function DoublonsInner() {
  const { aides, duplicateGroups, duplicatesReady } = useAides();
  const [threshold, setThreshold] = useState(DUPLICATE_DEFAULT_THRESHOLD);
  const [detail, setDetail] = useState<Aide | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const groups = useMemo(() => {
    if (threshold === DUPLICATE_DEFAULT_THRESHOLD) {
      if (duplicateGroups) return duplicateGroups;
      if (!duplicatesReady) return [];
    }
    return findDuplicates(aides, threshold);
  }, [aides, threshold, duplicateGroups, duplicatesReady]);
  const affected = useMemo(
    () => groups.reduce((n, g) => n + g.members.length, 0),
    [groups]
  );
  const porteurGroups = useMemo(() => findPorteurDuplicates(aides), [aides]);

  const toggleGroup = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const expandAll = () => setExpanded(new Set(groups.map((g) => g.id)));
  const collapseAll = () => setExpanded(new Set());
  const allOpen = groups.length > 0 && groups.every((g) => expanded.has(g.id));

  return (
    <>
      <section className="rnasp-hero fr-py-6w fr-mb-4w">
        <div className="fr-container">
          <h1 className="fr-h2 fr-mb-1w">Dédoublonnage</h1>
          <p className="fr-text--lead" style={{ maxWidth: "62ch" }}>
            Regroupement automatique des dispositifs similaires (titre, description, éligibilité
            et porteurs). Outil d'aide à la qualité : chaque groupe est à vérifier manuellement
            avant tout rapprochement ou fusion dans Grist.
          </p>
        </div>
      </section>

      <div className="fr-container fr-mb-8w">
        {/* Section 1 : doublons de porteurs */}
        <section className="fr-mb-6w">
          <h2 className="fr-h4 fr-mb-1w">Porteurs à harmoniser</h2>
          <p className="fr-text--sm fr-mb-3w" style={{ color: "var(--text-mention-grey)", maxWidth: "70ch" }}>
            Libellés qui désignent probablement le même organisme (sigle vs nom complet, casse,
            accents, SIREN partagé). Harmoniser les porteurs dans Grist fiabilise les filtres et
            les statistiques.
          </p>

          {porteurGroups.length === 0 ? (
            <div className="fr-alert fr-alert--success fr-alert--sm">
              <p>Aucun porteur en doublon détecté.</p>
            </div>
          ) : (
            <>
              <p className="fr-text--sm fr-mb-2w">
                <strong>{porteurGroups.length}</strong> groupe(s) de porteurs à vérifier.
              </p>
              <div className="rnasp-dup-members" style={{ margin: 0 }}>
                {porteurGroups.map((g) => (
                  <div className="rnasp-dup-member" key={g.id}>
                    <p className="fr-text--bold fr-mb-1v">{g.canonical}</p>
                    <p className="fr-text--xs fr-mb-1v" style={{ color: "var(--text-mention-grey)" }}>
                      {g.variants.length} variantes · {g.total} aide(s)
                    </p>
                    <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
                      {g.variants.map((v, i) => (
                        <li key={v.nom} className="fr-text--xs" style={{ marginBottom: 2 }}>
                          <span style={{ fontWeight: i === 0 ? 700 : undefined }}>{v.nom}</span>{" "}
                          <span style={{ color: "var(--text-mention-grey)" }}>({v.count})</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <p className="fr-mt-2w">
                <a
                  className="fr-link fr-icon-edit-line fr-link--icon-left fr-text--sm"
                  href={GRIST_DOC_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Harmoniser les porteurs dans Grist
                </a>
              </p>
            </>
          )}
        </section>

        <hr className="fr-mb-5w" />

        {/* Section 2 : doublons d'aides */}
        <h2 className="fr-h4 fr-mb-3w">Doublons d'aides</h2>
        <div className="fr-callout fr-mb-4w">
          <h3 className="fr-callout__title fr-h5">Comment lire cette page&nbsp;?</h3>
          <p className="fr-callout__text fr-text--sm">
            La similarité combine titre (45&nbsp;%), description (35&nbsp;%) et éligibilité
            (20&nbsp;%), bonifiée quand les porteurs coïncident. Un score élevé signale des
            contenus quasi identiques ; un score plus bas peut révéler des variantes régionales
            ou des millésimes différents d'un même dispositif.
          </p>
        </div>

        <div className="fr-grid-row fr-grid-row--gutters fr-grid-row--bottom fr-mb-4w">
          <div className="fr-col-12 fr-col-md-6">
            <label className="fr-label" htmlFor="threshold">
              Seuil de similarité : <strong>{Math.round(threshold * 100)}&nbsp;%</strong>
            </label>
            <input
              id="threshold"
              className="fr-range__input"
              type="range"
              min="0.3"
              max="0.95"
              step="0.05"
              value={threshold}
              onChange={(e) => {
                setThreshold(parseFloat(e.target.value));
                setExpanded(new Set());
              }}
              style={{ width: "100%" }}
            />
            <p className="fr-text--xs" style={{ color: "var(--text-mention-grey)" }}>
              Plus le seuil est bas, plus de rapprochements (et de faux positifs) apparaissent.
            </p>
          </div>
          <div className="fr-col-12 fr-col-md-6">
            <div className="rnasp-stats">
              <div className="rnasp-stat">
                <div className="rnasp-stat__num">{groups.length}</div>
                <div className="rnasp-stat__label">groupes détectés</div>
              </div>
              <div className="rnasp-stat">
                <div className="rnasp-stat__num">{affected}</div>
                <div className="rnasp-stat__label">aides concernées</div>
              </div>
            </div>
          </div>
        </div>

        {groups.length === 0 ? (
          !duplicatesReady && threshold === DUPLICATE_DEFAULT_THRESHOLD ? (
            <div className="fr-alert fr-alert--info">
              <p>Analyse des doublons en cours…</p>
            </div>
          ) : (
          <div className="fr-alert fr-alert--success">
            <h3 className="fr-alert__title">Aucun doublon au-dessus de ce seuil</h3>
            <p>Abaissez le seuil de similarité pour explorer des rapprochements plus lâches.</p>
          </div>
          )
        ) : (
          <>
            <div
              className="fr-mb-2w"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "1rem",
                flexWrap: "wrap",
              }}
            >
              <ExportButtons
                baseName="rnasp-doublons"
                count={groups.length}
                getCSV={() => duplicatesToCSV(groups)}
                getJSON={() => duplicatesToJSON(groups)}
              />
              <button
                className="fr-btn fr-btn--sm fr-btn--tertiary"
                onClick={allOpen ? collapseAll : expandAll}
              >
                {allOpen ? "Tout replier" : "Tout déplier"}
              </button>
            </div>
            {groups.map((g) => {
              const open = expanded.has(g.id);
              const groupTitle = g.members[0]?.titre || "Sans titre";
              const commonNorms = new Set(g.commonPorteurs.map(normalize));
              return (
                <div className="rnasp-dup-group" key={g.id}>
                  <div className="rnasp-dup-head">
                    <button
                      className="rnasp-dup-toggle"
                      aria-expanded={open}
                      onClick={() => toggleGroup(g.id)}
                    >
                      <span
                        className={`fr-icon-arrow-right-s-line rnasp-chevron ${
                          open ? "rnasp-chevron--open" : ""
                        }`}
                        aria-hidden="true"
                      />
                      <span className="rnasp-dup-title">{groupTitle}</span>
                      <span className="rnasp-dup-badges">
                        <span className="fr-badge fr-badge--sm fr-badge--purple-glycine">
                          {g.members.length} aides
                        </span>
                        <span
                          className={`fr-badge fr-badge--sm ${
                            g.score >= 0.85
                              ? "fr-badge--error"
                              : g.score >= 0.65
                              ? "fr-badge--warning"
                              : "fr-badge--info"
                          }`}
                        >
                          {Math.round(g.score * 100)}%
                        </span>
                        {g.sameTitle && (
                          <span className="fr-badge fr-badge--sm fr-badge--error">
                            Titre identique
                          </span>
                        )}
                        {g.porteurOverlap && (
                          <span className="fr-badge fr-badge--sm fr-badge--green-menthe fr-badge--no-icon">
                            Porteur commun
                            {g.commonPorteurs.length > 0 ? ` : ${g.commonPorteurs[0]}` : ""}
                          </span>
                        )}
                      </span>
                    </button>
                    <a
                      className="fr-link fr-icon-edit-line fr-link--icon-left fr-text--sm"
                      href={GRIST_DOC_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Traiter dans Grist
                    </a>
                  </div>
                  {open && (
                    <div className="rnasp-dup-members">
                      {g.members.map((m) => (
                        <DupMember key={m._key} aide={m} commonNorms={commonNorms} onOpen={setDetail} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>

      {detail && <AideDetail aide={detail} onClose={() => setDetail(null)} />}
    </>
  );
}

export default function Doublons() {
  return (
    <DataState>
      <DoublonsInner />
    </DataState>
  );
}
