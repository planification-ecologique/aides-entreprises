import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useAides } from "../App";
import DataState from "../components/DataState";
import AideDetail from "../components/AideDetail";
import {
  DUPLICATE_DEFAULT_THRESHOLD,
  findSimilarGroups,
  splitSimilarGroups,
} from "../lib/duplicates";
import { findPorteurDuplicates } from "../lib/porteurs";
import { TypeBadges } from "../components/Badges";
import ExportButtons from "../components/ExportButtons";
import { formatDate, normalize } from "../lib/data";
import { duplicatesToCSV, duplicatesToJSON } from "../lib/export";
import { GRIST_DOC_URL } from "../config";
import type { Aide, DuplicateGroup } from "../types";

function PorteurList({ names, commonNorms }: { names: string[]; commonNorms: Set<string> }) {
  if (names.length === 0) return <>Porteur non précisé</>;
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

function GroupList({
  groups,
  expanded,
  onToggle,
  onOpenDetail,
}: {
  groups: DuplicateGroup[];
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onOpenDetail: (a: Aide) => void;
}) {
  return (
    <>
      {groups.map((g) => {
        const open = expanded.has(g.id);
        const isFamily = g.kind === "family";
        const groupTitle = isFamily
          ? g.suggestedParent || g.members[0]?.titre || "Sans titre"
          : g.members[0]?.titre || "Sans titre";
        const commonNorms = new Set(g.commonPorteurs.map(normalize));
        const territoryHint =
          g.territoryLabels && g.territoryLabels.length > 0
            ? g.territoryLabels.slice(0, 4).join(", ") +
              (g.territoryLabels.length > 4 ? "…" : "")
            : null;

        return (
          <div className="rnasp-dup-group" key={g.id}>
            <div className="rnasp-dup-head">
              <button
                className="rnasp-dup-toggle"
                aria-expanded={open}
                onClick={() => onToggle(g.id)}
              >
                <span
                  className={`fr-icon-arrow-right-s-line rnasp-chevron ${
                    open ? "rnasp-chevron--open" : ""
                  }`}
                  aria-hidden="true"
                />
                <span className="rnasp-dup-title">{groupTitle}</span>
                <span className="rnasp-dup-badges">
                  <span
                    className={`fr-badge fr-badge--sm ${
                      isFamily ? "fr-badge--warning" : "fr-badge--purple-glycine"
                    }`}
                  >
                    {g.members.length} {isFamily ? "déclinaisons" : "aides"}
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
                  {isFamily && (
                    <span className="fr-badge fr-badge--sm fr-badge--info fr-badge--no-icon">
                      Famille territoriale
                    </span>
                  )}
                  {g.sameTitle && !isFamily && (
                    <span className="fr-badge fr-badge--sm fr-badge--error">Titre identique</span>
                  )}
                  {g.porteurOverlap && (
                    <span className="fr-badge fr-badge--sm fr-badge--green-menthe fr-badge--no-icon">
                      Porteur commun
                      {g.commonPorteurs.length > 0 ? ` : ${g.commonPorteurs[0]}` : ""}
                    </span>
                  )}
                  {isFamily && territoryHint && (
                    <span className="fr-badge fr-badge--sm fr-badge--new fr-badge--no-icon">
                      {territoryHint}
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
                {isFamily ? "Renseigner le parent dans Grist" : "Traiter dans Grist"}
              </a>
            </div>
            {isFamily && g.suggestedParent && (
              <p className="fr-text--xs fr-px-3w fr-mb-0" style={{ color: "var(--text-mention-grey)" }}>
                Programme parent suggéré : <strong>{g.suggestedParent}</strong> (champ{" "}
                <code>programmes_parents</code>)
              </p>
            )}
            {open && (
              <div className="rnasp-dup-members">
                {g.members.map((m) => (
                  <DupMember
                    key={m._key}
                    aide={m}
                    commonNorms={commonNorms}
                    onOpen={onOpenDetail}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function SimilaritySection({
  title,
  description,
  groups,
  emptyTitle,
  emptyText,
  exportBaseName,
  expanded,
  onToggle,
  onExpandAll,
  onCollapseAll,
  onOpenDetail,
  loading,
}: {
  title: string;
  description: string;
  groups: DuplicateGroup[];
  emptyTitle: string;
  emptyText: string;
  exportBaseName: string;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onOpenDetail: (a: Aide) => void;
  loading?: boolean;
}) {
  const allOpen = groups.length > 0 && groups.every((g) => expanded.has(g.id));

  return (
    <section className="fr-mb-6w">
      <h2 className="fr-h4 fr-mb-1w">{title}</h2>
      <p className="fr-text--sm fr-mb-3w" style={{ color: "var(--text-mention-grey)", maxWidth: "72ch" }}>
        {description}
      </p>

      {loading ? (
        <div className="fr-alert fr-alert--info fr-alert--sm">
          <p>Analyse en cours…</p>
        </div>
      ) : groups.length === 0 ? (
        <div className="fr-alert fr-alert--success fr-alert--sm">
          <h3 className="fr-alert__title">{emptyTitle}</h3>
          <p>{emptyText}</p>
        </div>
      ) : (
        <>
          <p className="fr-text--sm fr-mb-2w">
            <strong>{groups.length}</strong> groupe{groups.length > 1 ? "s" : ""} ·{" "}
            <strong>{groups.reduce((n, g) => n + g.members.length, 0)}</strong> aide(s)
          </p>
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
              baseName={exportBaseName}
              count={groups.length}
              getCSV={() => duplicatesToCSV(groups)}
              getJSON={() => duplicatesToJSON(groups)}
            />
            <button
              className="fr-btn fr-btn--sm fr-btn--tertiary"
              onClick={allOpen ? onCollapseAll : onExpandAll}
            >
              {allOpen ? "Tout replier" : "Tout déplier"}
            </button>
          </div>
          <GroupList
            groups={groups}
            expanded={expanded}
            onToggle={onToggle}
            onOpenDetail={onOpenDetail}
          />
        </>
      )}
    </section>
  );
}

function DoublonsInner() {
  const { aides, similarityGroups, similarityReady } = useAides();
  const [threshold, setThreshold] = useState(DUPLICATE_DEFAULT_THRESHOLD);
  const [detail, setDetail] = useState<Aide | null>(null);
  const [expandedDup, setExpandedDup] = useState<Set<string>>(new Set());
  const [expandedFam, setExpandedFam] = useState<Set<string>>(new Set());

  const allGroups = useMemo(() => {
    if (threshold === DUPLICATE_DEFAULT_THRESHOLD) {
      if (similarityGroups) return similarityGroups;
      if (!similarityReady) return [];
    }
    return findSimilarGroups(aides, threshold);
  }, [aides, threshold, similarityGroups, similarityReady]);

  const { duplicates, families } = useMemo(() => splitSimilarGroups(allGroups), [allGroups]);
  const porteurGroups = useMemo(() => findPorteurDuplicates(aides), [aides]);
  const loading = !similarityReady && threshold === DUPLICATE_DEFAULT_THRESHOLD;

  const toggle =
    (setter: Dispatch<SetStateAction<Set<string>>>) => (id: string) =>
      setter((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });

  return (
    <>
      <section className="rnasp-hero fr-py-6w fr-mb-4w">
        <div className="fr-container">
          <h1 className="fr-h2 fr-mb-1w">Dédoublonnage</h1>
          <p className="fr-text--lead" style={{ maxWidth: "62ch" }}>
            Repère les vrais doublons à fusionner et les familles de dispositifs (déclinaisons
            territoriales) à relier via un programme parent.
          </p>
        </div>
      </section>

      <div className="fr-container fr-mb-8w">
        <section className="fr-mb-6w">
          <h2 className="fr-h4 fr-mb-1w">Porteurs à harmoniser</h2>
          <p className="fr-text--sm fr-mb-3w" style={{ color: "var(--text-mention-grey)", maxWidth: "70ch" }}>
            Libellés qui désignent probablement le même organisme (sigle vs nom complet, casse,
            accents, SIREN partagé).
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
            </>
          )}
        </section>

        <hr className="fr-mb-5w" />

        <div className="fr-callout fr-mb-4w">
          <h3 className="fr-callout__title fr-h5">Comment lire cette page&nbsp;?</h3>
          <p className="fr-callout__text fr-text--sm">
            La similarité combine titre (45&nbsp;%), description (35&nbsp;%) et éligibilité
            (20&nbsp;%). Un contenu proche avec des <strong>territoires distincts</strong> est
            classé en <strong>famille territoriale</strong> (programme parent commun). Un contenu
            proche sur le <strong>même territoire</strong> ou avec la <strong>même URL source</strong>{" "}
            est un <strong>doublon probable</strong> à fusionner.
          </p>
        </div>

        <div className="fr-grid-row fr-grid-row--gutters fr-grid-row--bottom fr-mb-5w">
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
                setExpandedDup(new Set());
                setExpandedFam(new Set());
              }}
              style={{ width: "100%" }}
            />
          </div>
          <div className="fr-col-12 fr-col-md-6">
            <div className="rnasp-stats rnasp-stats--dense">
              <div className="rnasp-stat rnasp-stat--dense">
                <div className="rnasp-stat__num">{duplicates.length}</div>
                <div className="rnasp-stat__label">doublons probables</div>
              </div>
              <div className="rnasp-stat rnasp-stat--dense">
                <div className="rnasp-stat__num">{families.length}</div>
                <div className="rnasp-stat__label">familles territoriales</div>
              </div>
            </div>
          </div>
        </div>

        <SimilaritySection
          title="Doublons probables"
          description="Dispositifs très similaires sur un même territoire ou partageant la même URL source. À vérifier avant fusion ou suppression dans Grist."
          groups={duplicates}
          emptyTitle="Aucun doublon probable"
          emptyText="Abaissez le seuil pour explorer d'autres rapprochements."
          exportBaseName="rnasp-doublons"
          expanded={expandedDup}
          onToggle={toggle(setExpandedDup)}
          onExpandAll={() => setExpandedDup(new Set(duplicates.map((g) => g.id)))}
          onCollapseAll={() => setExpandedDup(new Set())}
          onOpenDetail={setDetail}
          loading={loading}
        />

        <hr className="fr-mb-5w" />

        <SimilaritySection
          title="Familles territoriales"
          description="Même modèle de dispositif décliné sur plusieurs territoires. Conserver chaque fiche et renseigner le programme parent (programmes_parents) pour expliciter la parentalité."
          groups={families}
          emptyTitle="Aucune famille détectée"
          emptyText="Les déclinaisons régionales apparaîtront ici lorsque le contenu est proche mais les territoires distincts."
          exportBaseName="rnasp-familles"
          expanded={expandedFam}
          onToggle={toggle(setExpandedFam)}
          onExpandAll={() => setExpandedFam(new Set(families.map((g) => g.id)))}
          onCollapseAll={() => setExpandedFam(new Set())}
          onOpenDetail={setDetail}
          loading={loading}
        />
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
