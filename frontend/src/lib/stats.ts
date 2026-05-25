import type { Aide } from "../types";

// Calculs statistiques pour le tableau de bord de pilotage (fonctions pures).

function isBlank(raw: string | undefined): boolean {
  return !raw || !String(raw).trim();
}

function isValidHttpUrl(raw: string | undefined): boolean {
  if (isBlank(raw)) return false;
  try {
    const u = new URL(String(raw).trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export interface Slice {
  label: string;
  count: number;
}

// Distribution d'une valeur multi-occurrences, triée par fréquence décroissante.
export function countValues(
  aides: Aide[],
  get: (a: Aide) => string[],
  labelMap?: Record<string, string>
): Slice[] {
  const map = new Map<string, number>();
  for (const a of aides) {
    for (const v of get(a)) {
      if (!v) continue;
      map.set(v, (map.get(v) || 0) + 1);
    }
  }
  return [...map.entries()]
    .map(([label, count]) => ({ label: labelMap?.[label] || label, count }))
    .sort((x, y) => y.count - x.count);
}

function parseDate(raw: string | undefined): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

function monthsBetween(a: Date, b: Date): number {
  return (a.getFullYear() - b.getFullYear()) * 12 + (a.getMonth() - b.getMonth());
}

export interface DashboardKpis {
  total: number;
  porteurs: number;
  types: number;
  national: number;
  territorial: number;
  bientotCloture: number; // clôture dans les `closingSoonDays` jours
  cloturees: number; // date de fin déjà passée
  aActualiser: number; // mise à jour > `staleMonths` mois
  sansPorteur: number;
}

export interface KpiOptions {
  now?: Date;
  closingSoonDays?: number;
  staleMonths?: number;
}

export function computeKpis(aides: Aide[], opts: KpiOptions = {}): DashboardKpis {
  const now = opts.now ?? new Date();
  const closingSoonDays = opts.closingSoonDays ?? 90;
  const staleMonths = opts.staleMonths ?? 18;
  const soonMs = closingSoonDays * 24 * 3600 * 1000;

  const porteurs = new Set<string>();
  const types = new Set<string>();
  let national = 0;
  let territorial = 0;
  let bientotCloture = 0;
  let cloturees = 0;
  let aActualiser = 0;
  let sansPorteur = 0;

  for (const a of aides) {
    for (const p of a._porteurNames) porteurs.add(p);
    for (const t of a._types) types.add(t);
    if (a._porteurNames.length === 0) sansPorteur++;

    if (a._scopes.includes("National")) national++;
    else if (a._scopes.some((s) => s !== "Non précisé")) territorial++;

    const cloture = parseDate(a.date_cloture);
    if (cloture) {
      const delta = cloture.getTime() - now.getTime();
      if (delta < 0) cloturees++;
      else if (delta <= soonMs) bientotCloture++;
    }

    const maj = parseDate(a.date_mise_a_jour);
    if (maj && monthsBetween(now, maj) >= staleMonths) aActualiser++;
  }

  return {
    total: aides.length,
    porteurs: porteurs.size,
    types: types.size,
    national,
    territorial,
    bientotCloture,
    cloturees,
    aActualiser,
    sansPorteur,
  };
}

// Couverture territoriale : occurrences des codes régionaux (REG-*) parmi les
// aides régionales. Les aides nationales ne sont pas comptées ici (elles
// couvrent tout le territoire) — c'est précisé dans le titre du graphique.
export function regionsDistribution(aides: Aide[]): Slice[] {
  return countValues(aides, (a) =>
    a._geo
      .filter((g) => g.scope === "Régional" && g.label)
      .map((g) => (g.label as string).replace(/^Région\s+/, ""))
  );
}

export interface QualityIssue {
  id: string;
  label: string;
  count: number;
  pct: number;
}

export const QUALITY_WARN_PCT = 20;

export function pctOf(count: number, total: number): number {
  if (total <= 0 || count <= 0) return 0;
  return Math.round((count / total) * 100);
}

const QUALITY_CHECKS: { id: string; label: string; test: (a: Aide) => boolean }[] = [
  { id: "sans-porteur", label: "Sans porteur", test: (a) => a._porteurNames.length === 0 },
  { id: "sans-description", label: "Sans description", test: (a) => isBlank(a.description) },
  { id: "sans-eligibilite", label: "Sans éligibilité", test: (a) => isBlank(a.eligibilite) },
  { id: "sans-url", label: "Sans URL source", test: (a) => isBlank(a.url_source) },
  {
    id: "url-invalide",
    label: "URL source invalide",
    test: (a) => !isBlank(a.url_source) && !isValidHttpUrl(a.url_source),
  },
  { id: "sans-maj", label: "Sans date de mise à jour", test: (a) => isBlank(a.date_mise_a_jour) },
  {
    id: "sans-geo",
    label: "Sans couverture géographique",
    test: (a) => a._geo.length === 0 || a._scopes.every((s) => s === "Non précisé"),
  },
  { id: "sans-type", label: "Sans type d'aide", test: (a) => a._types.length === 0 },
  {
    id: "source-alerte",
    label: "Alerte source (contenu modifié)",
    test: (a) => !isBlank(a.source_alerte) && a.source_alerte !== "lien_mort",
  },
  {
    id: "source-lien-mort",
    label: "Lien source mort",
    test: (a) => a.source_statut === "lien_mort" || a.source_alerte === "lien_mort",
  },
  {
    id: "source-cloturee",
    label: "Source indique clôture",
    test: (a) => a.source_statut === "cloturee",
  },
  {
    id: "sans-verif-source",
    label: "URL sans vérification source",
    test: (a) => !isBlank(a.url_source) && isBlank(a.source_verifie_le),
  },
];

// Comptage des champs manquants ou mal renseignés (une aide peut cumuler plusieurs problèmes).
export function computeQualityIssues(aides: Aide[]): QualityIssue[] {
  const counts = new Map<string, number>();
  for (const { id } of QUALITY_CHECKS) counts.set(id, 0);

  for (const a of aides) {
    for (const { id, test } of QUALITY_CHECKS) {
      if (test(a)) counts.set(id, (counts.get(id) || 0) + 1);
    }
  }

  return QUALITY_CHECKS.map(({ id, label }) => {
    const count = counts.get(id) || 0;
    return { id, label, count, pct: pctOf(count, aides.length) };
  }).filter((q) => q.count > 0);
}
