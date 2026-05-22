import { normalize } from "./data";
import type { Aide, DuplicateGroup } from "../types";

// Détection de doublons potentiels côté navigateur.
//
// Stratégie (rapide même sur quelques milliers de lignes) :
//  1. Tokenisation du titre normalisé.
//  2. "Blocking" : on ne compare que les aides partageant au moins un token
//     significatif (>= 4 caractères) — évite le O(n²) intégral.
//  3. Score = similarité de Jaccard sur l'ensemble des tokens du titre,
//     bonifiée si les porteurs se recoupent.
//  4. Regroupement par graine (centroïde) pour éviter le chaînage transitif.

const STOPWORDS = new Set<string>([
  "aide", "aides", "dispositif", "dispositifs", "de", "du", "des", "la", "le",
  "les", "l", "d", "et", "a", "au", "aux", "en", "pour", "un", "une", "the",
  "fonds", "fond", "appel", "projets", "projet", "subvention", "subventions",
  "prime", "soutien", "programme",
]);

function tokens(str: string | undefined | null): string[] {
  return normalize(str)
    .split(" ")
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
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
  tokens: Set<string>;
  porteurs: Set<string>;
}

interface Cluster {
  seed: number;
  members: Set<number>;
  porteurOverlap: boolean;
}

// Retourne des groupes de doublons potentiels, triés par score décroissant.
// threshold : seuil de similarité de Jaccard (0..1).
//
// Clustering par "graine" (centroïde) plutôt que par lien simple : un dispositif
// ne rejoint un groupe que s'il est suffisamment proche de la graine du groupe.
// On évite ainsi les méga-clusters formés par chaînage transitif (A~B, B~C => A,C
// regroupés alors que A et C n'ont rien en commun).
export function findDuplicates(aides: Aide[], threshold = 0.5): DuplicateGroup[] {
  const items: Item[] = aides.map((a, i) => ({
    i,
    aide: a,
    tokens: new Set(tokens(a.titre)),
    porteurs: new Set((a._porteurNames || []).map((n) => normalize(n))),
  }));

  // Index inversé token -> liste d'items (blocking).
  const index = new Map<string, Item[]>();
  for (const it of items) {
    for (const t of it.tokens) {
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

        let score = jaccard(a.tokens, b.tokens);
        let porteurOverlap = false;
        for (const p of a.porteurs) {
          if (b.porteurs.has(p)) {
            porteurOverlap = true;
            break;
          }
        }
        if (porteurOverlap) score = Math.min(1, score + 0.1);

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
