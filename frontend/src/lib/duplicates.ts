import { normalize } from "./data";
import type { Aide, DuplicateGroup, SimilarityKind } from "../types";

// Détection de similarité côté navigateur, puis classification :
//  - doublon probable : même territoire ou même URL source
//  - famille territoriale : contenu proche, périmètres géographiques distincts

export const DUPLICATE_DEFAULT_THRESHOLD = 0.8;

const NATIONAL_GEO = "PAYS-99100";

const STOPWORDS = new Set<string>([
  "aide", "aides", "dispositif", "dispositifs", "de", "du", "des", "la", "le",
  "les", "l", "d", "et", "a", "au", "aux", "en", "pour", "un", "une", "the",
  "fonds", "fond", "appel", "projets", "projet", "subvention", "subventions",
  "prime", "soutien", "programme",
]);

const MAX_FIELD_TOKENS = 48;

function tokens(str: string | undefined | null, max = MAX_FIELD_TOKENS): string[] {
  const out: string[] = [];
  for (const t of normalize(str).split(" ")) {
    if (t.length >= 2 && !STOPWORDS.has(t)) out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

function tokenSet(str: string | undefined | null, max = MAX_FIELD_TOKENS): Set<string> {
  return new Set(tokens(str, max));
}

function jaccard(aSet: Set<string>, bSet: Set<string>): number {
  if (aSet.size === 0 || bSet.size === 0) return 0;
  let inter = 0;
  for (const t of aSet) if (bSet.has(t)) inter++;
  return inter / (aSet.size + bSet.size - inter);
}

interface Item {
  i: number;
  aide: Aide;
  titleTokens: Set<string>;
  descTokens: Set<string>;
  eligTokens: Set<string>;
  porteurs: Set<string>;
}

interface Cluster {
  seed: number;
  members: Set<number>;
  porteurOverlap: boolean;
}

function geoSignature(a: Aide): Set<string> {
  return new Set(
    a._geo.map((g) => g.code).filter((c) => c && c !== NATIONAL_GEO)
  );
}

function normalizedUrl(raw: string | undefined): string {
  if (!raw?.trim()) return "";
  try {
    const u = new URL(raw.trim());
    return u.href.toLowerCase().replace(/\/$/, "");
  } catch {
    return raw.trim().toLowerCase();
  }
}

function pairSameUrl(a: Aide, b: Aide): boolean {
  const ua = normalizedUrl(a.url_source);
  const ub = normalizedUrl(b.url_source);
  return ua.length > 0 && ua === ub;
}

function geoOverlap(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) return false;
  for (const c of a) if (b.has(c)) return true;
  return false;
}

function hasTerritorialOverlap(members: Aide[]): boolean {
  const sigs = members.map(geoSignature);
  for (let i = 0; i < sigs.length; i++) {
    for (let j = i + 1; j < sigs.length; j++) {
      if (geoOverlap(sigs[i], sigs[j])) return true;
    }
  }
  return false;
}

function hasDistinctTerritories(members: Aide[]): boolean {
  const sigs = members.map(geoSignature).filter((s) => s.size > 0);
  if (sigs.length < 2) return false;
  for (let i = 0; i < sigs.length; i++) {
    for (let j = i + 1; j < sigs.length; j++) {
      if (geoOverlap(sigs[i], sigs[j])) return false;
    }
  }
  return true;
}

function classifyGroup(members: Aide[], sameTitle: boolean): SimilarityKind {
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      if (pairSameUrl(members[i], members[j])) return "duplicate";
    }
  }

  const hasTerritorial = members.some((m) => geoSignature(m).size > 0);

  if (hasTerritorial) {
    if (hasTerritorialOverlap(members)) return "duplicate";
    if (hasDistinctTerritories(members)) return "family";
  }

  if (sameTitle) return "duplicate";
  if (hasDistinctTerritories(members)) return "family";

  return "duplicate";
}

function suggestParentName(members: Aide[]): string {
  const existing = members.map((m) => m.programmes_parents?.trim()).filter(Boolean) as string[];
  if (existing.length > 0) {
    const counts = new Map<string, number>();
    for (const raw of existing) {
      for (const part of raw.split("|")) {
        const p = part.trim();
        if (!p) continue;
        counts.set(p, (counts.get(p) || 0) + 1);
      }
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best) return best[0];
  }

  const lists = members.map((m) => tokens(m.titre));
  let common = new Set(lists[0] || []);
  for (let i = 1; i < lists.length; i++) {
    const set = new Set(lists[i]);
    for (const t of [...common]) if (!set.has(t)) common.delete(t);
  }
  const core = [...common].join(" ");
  if (core.length >= 6) return core.charAt(0).toUpperCase() + core.slice(1);

  return (
    members.reduce((best, m) =>
      (m.titre?.length || 999) < (best.titre?.length || 999) ? m : best
    ).titre || "Programme parent"
  );
}

function collectTerritoryLabels(members: Aide[]): string[] {
  const labels = new Set<string>();
  for (const m of members) {
    for (const g of m._geo) {
      if (g.scope === "National" || !g.label) continue;
      labels.add(g.label.replace(/^Région\s+/, ""));
    }
  }
  return [...labels].sort((a, b) => a.localeCompare(b, "fr"));
}

function pairSimilarity(a: Item, b: Item): { score: number; porteurOverlap: boolean } {
  const parts: { w: number; s: number }[] = [];

  if (a.titleTokens.size && b.titleTokens.size) {
    parts.push({ w: 0.45, s: jaccard(a.titleTokens, b.titleTokens) });
  }
  if (a.descTokens.size >= 3 && b.descTokens.size >= 3) {
    parts.push({ w: 0.35, s: jaccard(a.descTokens, b.descTokens) });
  }
  if (a.eligTokens.size >= 3 && b.eligTokens.size >= 3) {
    parts.push({ w: 0.2, s: jaccard(a.eligTokens, b.eligTokens) });
  }

  if (parts.length === 0) return { score: 0, porteurOverlap: false };

  const totalW = parts.reduce((sum, p) => sum + p.w, 0);
  let score = parts.reduce((sum, p) => sum + p.w * p.s, 0) / totalW;

  let porteurOverlap = false;
  for (const p of a.porteurs) {
    if (b.porteurs.has(p)) {
      porteurOverlap = true;
      break;
    }
  }
  if (porteurOverlap) score = Math.min(1, score + 0.1);

  return { score, porteurOverlap };
}

export interface DuplicateStats {
  groupCount: number;
  affected: number;
}

export function duplicateStatsForSelection(
  groups: DuplicateGroup[],
  aides: Aide[]
): DuplicateStats {
  if (groups.length === 0 || aides.length === 0) return { groupCount: 0, affected: 0 };
  const keys = new Set(aides.map((a) => a._key));
  let groupCount = 0;
  let affected = 0;
  for (const g of groups) {
    let n = 0;
    for (const m of g.members) {
      if (keys.has(m._key)) n++;
    }
    if (n >= 2) {
      groupCount++;
      affected += n;
    }
  }
  return { groupCount, affected };
}

export function findSimilarGroups(
  aides: Aide[],
  threshold = DUPLICATE_DEFAULT_THRESHOLD
): DuplicateGroup[] {
  const items: Item[] = aides.map((a, i) => {
    const titleTokens = tokenSet(a.titre);
    const descTokens = tokenSet(a.description);
    const eligTokens = tokenSet(a.eligibilite);
    return {
      i,
      aide: a,
      titleTokens,
      descTokens,
      eligTokens,
      porteurs: new Set((a._porteurNames || []).map((n) => normalize(n))),
    };
  });

  const index = new Map<string, Item[]>();
  for (const it of items) {
    for (const t of it.titleTokens) {
      if (t.length < 4) continue;
      let bucket = index.get(t);
      if (!bucket) {
        bucket = [];
        index.set(t, bucket);
      }
      bucket.push(it);
    }
  }

  const pairScores = new Map<string, { score: number; porteurOverlap: boolean }>();
  const seenPairs = new Set<string>();
  const pairs: { a: number; b: number; score: number; porteurOverlap: boolean }[] = [];

  for (const bucket of index.values()) {
    if (bucket.length < 2 || bucket.length > 400) continue;
    for (let x = 0; x < bucket.length; x++) {
      for (let y = x + 1; y < bucket.length; y++) {
        const a = bucket[x];
        const b = bucket[y];
        const key = a.i < b.i ? `${a.i}-${b.i}` : `${b.i}-${a.i}`;
        if (seenPairs.has(key)) continue;
        seenPairs.add(key);

        const { score, porteurOverlap } = pairSimilarity(a, b);
        if (score >= threshold) {
          pairScores.set(key, { score, porteurOverlap });
          pairs.push({ a: a.i, b: b.i, score, porteurOverlap });
        }
      }
    }
  }

  const scoreOf = (i: number, j: number): number => {
    const key = i < j ? `${i}-${j}` : `${j}-${i}`;
    const ps = pairScores.get(key);
    return ps ? ps.score : 0;
  };

  pairs.sort((p, q) => q.score - p.score);

  const clusterOf = new Map<number, number>();
  const clusters = new Map<number, Cluster>();
  let nextId = 0;
  const minToSeed = Math.max(threshold, 0.5);

  for (const { a, b, porteurOverlap } of pairs) {
    const ca = clusterOf.get(a);
    const cb = clusterOf.get(b);

    if (ca == null && cb == null) {
      const id = nextId++;
      clusters.set(id, { seed: a, members: new Set([a, b]), porteurOverlap });
      clusterOf.set(a, id);
      clusterOf.set(b, id);
    } else if (ca != null && cb == null) {
      const c = clusters.get(ca)!;
      if (scoreOf(b, c.seed) >= minToSeed) {
        c.members.add(b);
        clusterOf.set(b, ca);
        if (porteurOverlap) c.porteurOverlap = true;
      }
    } else if (ca == null && cb != null) {
      const c = clusters.get(cb)!;
      if (scoreOf(a, c.seed) >= minToSeed) {
        c.members.add(a);
        clusterOf.set(a, cb);
        if (porteurOverlap) c.porteurOverlap = true;
      }
    }
  }

  const result: DuplicateGroup[] = [];
  for (const [id, c] of clusters) {
    if (c.members.size < 2) continue;
    const idx = [...c.members];
    const members = idx.map((i) => items[i].aide);

    let best = 0;
    for (let x = 0; x < idx.length; x++) {
      for (let y = x + 1; y < idx.length; y++) {
        best = Math.max(best, scoreOf(idx[x], idx[y]));
      }
    }

    let common: Set<string> | null = null;
    for (const i of idx) {
      const set = items[i].porteurs;
      if (common === null) {
        common = new Set(set);
      } else {
        for (const p of [...common]) if (!set.has(p)) common.delete(p);
      }
      if (common.size === 0) break;
    }
    const porteurOverlap = !!common && common.size > 0;
    const commonPorteurs =
      porteurOverlap && common
        ? (members[0]._porteurNames || []).filter((n) => common!.has(normalize(n)))
        : [];
    const sameTitle = new Set(members.map((m) => m._norm)).size === 1;
    const kind = classifyGroup(members, sameTitle);

    const group: DuplicateGroup = {
      id: `grp-${id}`,
      members,
      score: best,
      porteurOverlap,
      commonPorteurs,
      sameTitle,
      kind,
    };

    if (kind === "family") {
      group.suggestedParent = suggestParentName(members);
      group.territoryLabels = collectTerritoryLabels(members);
    }

    result.push(group);
  }

  result.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "duplicate" ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    return b.members.length - a.members.length;
  });
  return result;
}

export function findDuplicates(
  aides: Aide[],
  threshold = DUPLICATE_DEFAULT_THRESHOLD
): DuplicateGroup[] {
  return findSimilarGroups(aides, threshold).filter((g) => g.kind === "duplicate");
}

export function findFamilies(
  aides: Aide[],
  threshold = DUPLICATE_DEFAULT_THRESHOLD
): DuplicateGroup[] {
  return findSimilarGroups(aides, threshold).filter((g) => g.kind === "family");
}

export function splitSimilarGroups(groups: DuplicateGroup[]): {
  duplicates: DuplicateGroup[];
  families: DuplicateGroup[];
} {
  const duplicates: DuplicateGroup[] = [];
  const families: DuplicateGroup[] = [];
  for (const g of groups) {
    if (g.kind === "family") families.push(g);
    else duplicates.push(g);
  }
  return { duplicates, families };
}
