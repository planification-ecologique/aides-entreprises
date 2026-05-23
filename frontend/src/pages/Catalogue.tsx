import { useMemo, useState, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import { useAides } from "../App";
import DataState from "../components/DataState";
import AideCard from "../components/AideCard";
import AideDetail from "../components/AideDetail";
import Pagination from "../components/Pagination";
import ExportButtons from "../components/ExportButtons";
import { normalize, TYPE_LABELS } from "../lib/data";
import { aidesToCSV, aidesToJSON } from "../lib/export";
import type { Aide } from "../types";

const PAGE_SIZE = 24;

type FacetOption = [string, number];

function countBy(aides: Aide[], getter: (a: Aide) => string[]): FacetOption[] {
  const map = new Map<string, number>();
  for (const a of aides) {
    for (const v of getter(a)) {
      if (!v) continue;
      map.set(v, (map.get(v) || 0) + 1);
    }
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

interface CheckboxFacetProps {
  legend: string;
  options: FacetOption[];
  selected: Set<string>;
  onToggle: (value: string) => void;
  labelMap?: Record<string, string>;
  max?: number;
}

function CheckboxFacet({ legend, options, selected, onToggle, labelMap, max = 8 }: CheckboxFacetProps) {
  const [expanded, setExpanded] = useState(false);
  if (options.length === 0) return null;
  const shown = expanded ? options : options.slice(0, max);
  return (
    <fieldset className="fr-fieldset fr-mb-3w" style={{ margin: 0 }}>
      <legend className="fr-fieldset__legend fr-text--bold">{legend}</legend>
      <div className="fr-fieldset__content">
        {shown.map(([value, count]) => {
          const id = `f-${legend}-${value}`.replace(/\s+/g, "-");
          return (
            <div className="fr-checkbox-group fr-checkbox-group--sm" key={value}>
              <input
                type="checkbox"
                id={id}
                checked={selected.has(value)}
                onChange={() => onToggle(value)}
              />
              <label className="fr-label" htmlFor={id}>
                <span className="rnasp-facet-label">
                  {(labelMap && labelMap[value]) || value}
                  <span className="rnasp-facet-count">{count.toLocaleString("fr-FR")}</span>
                </span>
              </label>
            </div>
          );
        })}
        {options.length > max && (
          <button
            className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-mt-1w"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? "Voir moins" : `Voir tout (${options.length})`}
          </button>
        )}
      </div>
    </fieldset>
  );
}

function CatalogueInner() {
  const { aides } = useAides();
  const [query, setQuery] = useState("");
  const [selType, setSelType] = useState<Set<string>>(new Set());
  const [selScope, setSelScope] = useState<Set<string>>(new Set());
  const [selTaille, setSelTaille] = useState<Set<string>>(new Set());
  const [selPorteur, setSelPorteur] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<Aide | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const goToPage = (p: number) => {
    setPage(p);
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Facettes
  const typeOptions = useMemo(() => countBy(aides, (a) => a._types), [aides]);
  const scopeOptions = useMemo(() => countBy(aides, (a) => a._scopes), [aides]);
  const tailleOptions = useMemo(() => countBy(aides, (a) => a._tailles), [aides]);
  const porteurOptions = useMemo(() => countBy(aides, (a) => a._porteurNames), [aides]);

  const toggle = (setter: Dispatch<SetStateAction<Set<string>>>) => (value: string) => {
    setPage(1);
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  };

  const nq = normalize(query);
  const filtered = useMemo(() => {
    return aides.filter((a) => {
      if (nq && !a._search.includes(nq)) return false;
      if (selType.size && !a._types.some((t) => selType.has(t))) return false;
      if (selScope.size && !a._scopes.some((s) => selScope.has(s))) return false;
      if (selTaille.size && !a._tailles.some((t) => selTaille.has(t))) return false;
      if (selPorteur.size && !a._porteurNames.some((p) => selPorteur.has(p))) return false;
      return true;
    });
  }, [aides, nq, selType, selScope, selTaille, selPorteur]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const activeFilters =
    selType.size + selScope.size + selTaille.size + selPorteur.size + (nq ? 1 : 0);

  const resetAll = () => {
    setQuery("");
    setSelType(new Set());
    setSelScope(new Set());
    setSelTaille(new Set());
    setSelPorteur(new Set());
    setPage(1);
  };

  return (
    <>
      <section className="rnasp-hero fr-py-6w fr-mb-4w">
        <div className="fr-container">
          <h1 className="fr-h2 fr-mb-1w">Catalogue des aides aux entreprises et professionnels</h1>
          <p className="fr-text--lead fr-mb-3w" style={{ maxWidth: "60ch" }}>
            Recensement transverse des dispositifs d'aide publics, dans une approche
            « référentiel national ». Données issues de la base Grist partagée et conformes au
            schéma <em>dispositif-aide-professionnels</em>.
          </p>
          <div className="rnasp-stats">
            <div className="rnasp-stat">
              <div className="rnasp-stat__num">{aides.length.toLocaleString("fr-FR")}</div>
              <div className="rnasp-stat__label">dispositifs référencés</div>
            </div>
            <div className="rnasp-stat">
              <div className="rnasp-stat__num">{porteurOptions.length.toLocaleString("fr-FR")}</div>
              <div className="rnasp-stat__label">porteurs d'aides</div>
            </div>
            <div className="rnasp-stat">
              <div className="rnasp-stat__num">{typeOptions.length}</div>
              <div className="rnasp-stat__label">types d'aides</div>
            </div>
            <div className="rnasp-stat">
              <div className="rnasp-stat__num">{filtered.length.toLocaleString("fr-FR")}</div>
              <div className="rnasp-stat__label">résultats affichés</div>
            </div>
          </div>
        </div>
      </section>

      <div className="fr-container fr-mb-8w">
        <div className="rnasp-layout">
          <aside className="rnasp-filters" aria-label="Filtres">
            <div className="rnasp-filters__head">
              <h2 className="fr-h6">
                Filtres
                {activeFilters > 0 && (
                  <span className="fr-badge fr-badge--sm fr-badge--blue-cumulus fr-ml-1w">
                    {activeFilters}
                  </span>
                )}
              </h2>
              {activeFilters > 0 && (
                <button
                  className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line fr-btn--icon-left"
                  onClick={resetAll}
                >
                  Réinitialiser
                </button>
              )}
            </div>
            <div className="rnasp-filters__body">
              <CheckboxFacet
                legend="Type d'aide"
                options={typeOptions}
                selected={selType}
                onToggle={toggle(setSelType)}
                labelMap={TYPE_LABELS}
              />
              <CheckboxFacet
                legend="Portée géographique"
                options={scopeOptions}
                selected={selScope}
                onToggle={toggle(setSelScope)}
              />
              <CheckboxFacet
                legend="Taille d'entreprise"
                options={tailleOptions}
                selected={selTaille}
                onToggle={toggle(setSelTaille)}
              />
              <CheckboxFacet
                legend="Porteur"
                options={porteurOptions}
                selected={selPorteur}
                onToggle={toggle(setSelPorteur)}
                max={6}
              />
            </div>
          </aside>

          <div ref={resultsRef} style={{ scrollMarginTop: "1rem" }}>
            <div className="fr-search-bar fr-mb-3w" role="search">
              <label className="fr-label" htmlFor="rnasp-search">
                Rechercher une aide
              </label>
              <input
                className="fr-input"
                id="rnasp-search"
                type="search"
                placeholder="Titre, description, porteur…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
              <button className="fr-btn" title="Rechercher">
                Rechercher
              </button>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "1rem",
                flexWrap: "wrap",
              }}
            >
              <p className="fr-text--sm fr-mb-0" style={{ color: "var(--text-mention-grey)" }}>
                {filtered.length.toLocaleString("fr-FR")} aide(s) — page {safePage}/{totalPages}
              </p>
              <ExportButtons
                baseName="rnasp-aides"
                count={filtered.length}
                getCSV={() => aidesToCSV(filtered)}
                getJSON={() => aidesToJSON(filtered)}
              />
            </div>

            {pageItems.length === 0 ? (
              <div className="fr-alert fr-alert--info fr-mt-2w">
                <p>Aucune aide ne correspond à ces critères.</p>
              </div>
            ) : (
              <div className="rnasp-grid fr-mt-2w">
                {pageItems.map((a) => (
                  <AideCard key={a._key} aide={a} onOpen={setDetail} />
                ))}
              </div>
            )}

            <div className="fr-mt-4w">
              <Pagination page={safePage} totalPages={totalPages} onChange={goToPage} />
            </div>
          </div>
        </div>
      </div>

      {detail && <AideDetail aide={detail} onClose={() => setDetail(null)} />}
    </>
  );
}

export default function Catalogue() {
  return (
    <DataState>
      <CatalogueInner />
    </DataState>
  );
}
