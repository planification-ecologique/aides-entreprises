import type { Slice } from "../lib/stats";

interface BarChartProps {
  title: string;
  data: Slice[];
  total?: number; // pour afficher un pourcentage ; sinon barre relative au max
  color?: string; // variable CSS DSFR
  emptyLabel?: string;
  compact?: boolean;
}

// Diagramme à barres horizontales, sans dépendance (CSS pur, style DSFR).
export default function BarChart({
  title,
  data,
  total,
  color = "var(--background-action-high-blue-france)",
  emptyLabel = "Aucune donnée",
  compact = false,
}: BarChartProps) {
  const max = data.reduce((m, d) => Math.max(m, d.count), 0) || 1;

  return (
    <section className={`rnasp-chart${compact ? " rnasp-chart--compact" : ""}`}>
      <h3 className="fr-h6 fr-mb-2w">{title}</h3>
      {data.length === 0 ? (
        <p className="fr-text--sm" style={{ color: "var(--text-mention-grey)" }}>
          {emptyLabel}
        </p>
      ) : (
        <ul className="rnasp-bars">
          {data.map((d) => {
            const widthPct = Math.max(2, Math.round((d.count / max) * 100));
            const share = total ? Math.round((d.count / total) * 100) : null;
            return (
              <li className="rnasp-bar-row" key={d.label}>
                <span className="rnasp-bar-label" title={d.label}>
                  {d.label}
                </span>
                <span className="rnasp-bar-track">
                  <span
                    className="rnasp-bar-fill"
                    style={{ width: `${widthPct}%`, background: color }}
                  />
                </span>
                <span className="rnasp-bar-value">
                  {d.count.toLocaleString("fr-FR")}
                  {share !== null ? <span className="rnasp-bar-share"> · {share}%</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
