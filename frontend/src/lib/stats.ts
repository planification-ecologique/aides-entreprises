import type { Aide } from "../types";

// Calculs statistiques pour le tableau de bord de pilotage (fonctions pures).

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
