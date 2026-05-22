// Pagination DSFR classique : première / précédente / numéros / suivante / dernière.

type PageItem = number | "…";

function pageWindow(current: number, total: number, span = 1): PageItem[] {
  const pages = new Set<number>([1, total, current]);
  for (let d = 1; d <= span; d++) {
    pages.add(current - d);
    pages.add(current + d);
  }
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);

  // Insertion des ellipses.
  const out: PageItem[] = [];
  let prev = 0;
  for (const p of sorted) {
    if (p - prev > 1) out.push("…");
    out.push(p);
    prev = p;
  }
  return out;
}

interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}

export default function Pagination({ page, totalPages, onChange }: PaginationProps) {
  if (totalPages <= 1) return null;
  const go = (p: number) => onChange(Math.min(totalPages, Math.max(1, p)));
  const items = pageWindow(page, totalPages);

  return (
    <nav className="fr-pagination" role="navigation" aria-label="Pagination">
      <ul className="fr-pagination__list">
        <li>
          <button
            className="fr-pagination__link fr-pagination__link--first"
            onClick={() => go(1)}
            disabled={page <= 1}
            title="Première page"
          >
            Première page
          </button>
        </li>
        <li>
          <button
            className="fr-pagination__link fr-pagination__link--prev fr-pagination__link--lg-label"
            onClick={() => go(page - 1)}
            disabled={page <= 1}
          >
            Précédent
          </button>
        </li>

        {items.map((it, idx) =>
          it === "…" ? (
            <li key={`e-${idx}`}>
              <span className="fr-pagination__link fr-displayed-lg" aria-hidden="true">
                …
              </span>
            </li>
          ) : (
            <li key={it}>
              <button
                className="fr-pagination__link fr-displayed-lg"
                aria-current={it === page ? "page" : undefined}
                title={`Page ${it}`}
                onClick={() => go(it)}
              >
                {it}
              </button>
            </li>
          )
        )}

        <li>
          <button
            className="fr-pagination__link fr-pagination__link--next fr-pagination__link--lg-label"
            onClick={() => go(page + 1)}
            disabled={page >= totalPages}
          >
            Suivant
          </button>
        </li>
        <li>
          <button
            className="fr-pagination__link fr-pagination__link--last"
            onClick={() => go(totalPages)}
            disabled={page >= totalPages}
            title="Dernière page"
          >
            Dernière page
          </button>
        </li>
      </ul>
    </nav>
  );
}
