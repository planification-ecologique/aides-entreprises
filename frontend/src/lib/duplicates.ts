import { normalize } from "./data";
import type { Aide, DuplicateGroup } from "../types";

// Détection de dédoublonnage côté navigateur.
//
// Stratégie (rapide même sur quelques milliers de lignes) :
//  1. Tokenisation du titre, de la description et de l'éligibilité.
//  2. "Blocking" : on ne compare que les aides partageant au moins un token
//     significatif (>= 4 caractères) — évite le O(n²) intégral.
//  3. Score = moyenne pondérée des similarités de Jaccard par champ,
//     bonifiée si les porteurs se recoupent.
//  4. Regroupement par graine (centroïde) pour éviter le chaînage transitif.

export const DUPLICATE_DEFAULT_THRESHOLD = 0.8;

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

// Compte les groupes visibles dans une sélection d'aides sans relancer la détection.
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

// Retourne des groupes de dédoublonnage, triés par score décroissant.
// threshold : seuil de similarité (0..1).
//
// Clustering par "graine" (centroïde) plutôt que par lien simple : un dispositif
// ne rejoint un groupe que s'il est suffisamment proche de la graine du groupe.
// On évite ainsi les méga-clusters formés par chaînage transitif (A~B, B~C => A,C
// regroupés alors que A et C n'ont rien en commun).
export function findDuplicates(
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

  // Index inversé sur les tokens de titre uniquement (blocking) — la description
  // et l'éligibilité entrent dans le score mais pas dans l'index, sinon explosion
  // des paires candidates sur ~2 600 fiches.
  const index = new Map<string, Item[]>();
  for (const it of items) {
    for (const t of it.titleTokens) {
      if (t.length < 4) continue; // ne bloque que sur les tokens significatifs
      let bucket = index.get(t);
      if (!bucket) {
        bucket = [];
        index.set(t, bucket);
      }
      bucket.push(it);
    }
  }

  // Calcul des paires candidates au-dessus du seuil.
  const pairScores = new Map<string, { score: number; porteurOverlap: boolean }>();
  const seenPairs = new Set<string>();
  const pairs: { a: number; b: number; score: number; porteurOverlap: boolean }[] = [];

  for (const bucket of index.values()) {
    if (bucket.length < 2 || bucket.length > 400) continue; // ignore tokens ultra-fréquents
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

  // Tri des paires par score décroissant : on amorce les groupes par les liens
  // les plus forts.
  pairs.sort((p, q) => q.score - p.score);

  const clusterOf = new Map<number, number>(); // itemIndex -> clusterId
  const clusters = new Map<number, Cluster>();
  let nextId = 0;

  const minToSeed = Math.max(threshold, 0.5); // proximité requise à la graine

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
    // Si les deux sont déjà classés, on ne fusionne pas (évite le chaînage).
  }

  const result: DuplicateGroup[] = [];
  for (const [id, c] of clusters) {
    if (c.members.size < 2) continue;
    const idx = [...c.members];
    const members = idx.map((i) => items[i].aide);
    // Score représentatif = max des scores de paires internes.
    let best = 0;
    for (let x = 0; x < idx.length; x++) {
      for (let y = x + 1; y < idx.length; y++) {
        best = Math.max(best, scoreOf(idx[x], idx[y]));
      }
    }

    // « Porteur commun » = un même porteur présent chez TOUS les membres
    // (intersection non vide), et non simplement chez une paire.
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

    // Libellés d'affichage des porteurs communs (depuis le 1er membre).
    const commonPorteurs =
      porteurOverlap && common
        ? (members[0]._porteurNames || []).filter((n) => common!.has(normalize(n)))
        : [];

    result.push({
      id: `grp-${id}`,
      members,
      score: best,
      porteurOverlap,
      commonPorteurs,
      sameTitle: new Set(members.map((m) => m._norm)).size === 1,
    });
  }

  result.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.members.length - a.members.length;
  });
  return result;
}
