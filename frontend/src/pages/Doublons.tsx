import { useMemo, useState } from "react";
import { useAides } from "../App";
import DataState from "../components/DataState";
import AideDetail from "../components/AideDetail";
import { findDuplicates } from "../lib/duplicates";
import { TypeBadges } from "../components/Badges";
import { formatDate } from "../lib/data";
import { GRIST_DOC_URL } from "../config";
import type { Aide } from "../types";

function DupMember({ aide, onOpen }: { aide: Aide; onOpen: (a: Aide) => void }) {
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
        {aide._porteurNames.join(", ") || "Porteur non précisé"}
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
  const { aides } = useAides();
  const [threshold, setThreshold] = useState(0.6);
  const [detail, setDetail] = useState<Aide | null>(null);

  const groups = useMemo(() => findDuplicates(aides, threshold), [aides, threshold]);
  const affected = useMemo(
    () => groups.reduce((n, g) => n + g.members.length, 0),
    [groups]
  );

  return (
    <>
      <section className="rnasp-hero fr-py-6w fr-mb-4w">
        <div className="fr-container">
          <h1 className="fr-h2 fr-mb-1w">Doublons potentiels</h1>
          <p className="fr-text--lead" style={{ maxWidth: "62ch" }}>
            Regroupement automatique des dispositifs dont les titres (et porteurs) se
            ressemblent fortement. Outil d'aide à la qualité : chaque groupe est à vérifier
            manuellement avant tout rapprochement ou fusion dans Grist.
          </p>
        </div>
      </section>

      <div className="fr-container fr-mb-8w">
        <div className="fr-callout fr-mb-4w">
          <h2 className="fr-callout__title fr-h5">Comment lire cette page&nbsp;?</h2>
          <p className="fr-callout__text fr-text--sm">
            La similarité est calculée sur les mots significatifs du titre, bonifiée quand les
            porteurs coïncident. Un score élevé (proche de 100&nbsp;%) signale des intitulés
            quasi identiques ; un score plus bas peut révéler des variantes régionales ou des
            millésimes différents d'un même dispositif.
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
              onChange={(e) => setThreshold(parseFloat(e.target.value))}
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
          <div className="fr-alert fr-alert--success">
            <h3 className="fr-alert__title">Aucun doublon au-dessus de ce seuil</h3>
            <p>Abaissez le seuil de similarité pour explorer des rapprochements plus lâches.</p>
          </div>
        ) : (
          groups.map((g) => (
            <div className="rnasp-dup-group" key={g.id}>
              <div
                className="fr-grid-row fr-grid-row--middle"
                style={{ justifyContent: "space-between", gap: "0.5rem" }}
              >
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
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
                    {Math.round(g.score * 100)}% de similarité
                  </span>
                  {g.sameTitle && (
                    <span className="fr-badge fr-badge--sm fr-badge--error">Titre identique</span>
                  )}
                  {g.porteurOverlap && (
                    <span className="fr-badge fr-badge--sm fr-badge--no-icon">Porteur commun</span>
                  )}
                </div>
                <a
                  className="fr-link fr-icon-edit-line fr-link--icon-left fr-text--sm"
                  href={GRIST_DOC_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Traiter dans Grist
                </a>
              </div>
              <div className="rnasp-dup-members">
                {g.members.map((m) => (
                  <DupMember key={m._key} aide={m} onOpen={setDetail} />
                ))}
              </div>
            </div>
          ))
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
