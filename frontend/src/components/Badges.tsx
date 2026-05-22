import { TYPE_LABELS, TAILLE_LABELS } from "../lib/data";

const TYPE_COLORS: Record<string, string> = {
  financement: "fr-badge--green-emeraude",
  étude: "fr-badge--blue-cumulus",
  formation: "fr-badge--purple-glycine",
  prêt: "fr-badge--orange-terre-battue",
  "avantage fiscal": "fr-badge--yellow-tournesol",
  information: "fr-badge--blue-ecume",
  garantie: "fr-badge--brown-caramel",
  accompagnement: "fr-badge--pink-tuile",
};

export function TypeBadges({ types }: { types: string[] }) {
  if (!types || types.length === 0) return null;
  return (
    <ul className="fr-badges-group">
      {types.map((t) => (
        <li key={t}>
          <span className={`fr-badge fr-badge--sm ${TYPE_COLORS[t] || ""}`}>
            {TYPE_LABELS[t] || t}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function TailleBadges({ tailles }: { tailles: string[] }) {
  if (!tailles || tailles.length === 0) return null;
  return (
    <ul className="fr-badges-group">
      {tailles.map((t) => (
        <li key={t}>
          <span className="fr-badge fr-badge--sm fr-badge--no-icon">
            {TAILLE_LABELS[t] || t}
          </span>
        </li>
      ))}
    </ul>
  );
}
