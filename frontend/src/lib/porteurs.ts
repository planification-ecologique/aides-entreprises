import { normalize } from "./data";
import type { Aide, PorteurDuplicateGroup, PorteurVariant } from "../types";

// Déduplication des PORTEURS (et non des aides) : repère les libellés qui
// désignent probablement le même organisme — sigle vs nom long, casse,
// accents, tiret/espace, SIREN partagé.
//
// Signaux de rapprochement :
//  - forme normalisée identique (casse / accents / ponctuation) ;
//  - acronyme entre parenthèses « …(ADEME) » ↔ libellé « ADEME » ;
//  - SIREN identique (quand renseigné).

function acronymKeys(nom: string): Set<string> {
  const keys = new Set<string>();
  // Acronymes entre parenthèses.
  const re = /\(([^)]{2,15})\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(nom))) {
    const k = normalize(m[1]);
    if (k && /[a-z]/.test(k) && k.length >= 3) keys.add(k);
  }
  // Libellé qui est lui-même un acronyme (un seul mot, en capitales ou court).
  const t = nom.trim();
  if (!/\s/.test(t)) {
    const n = normalize(t);
    const isUpper = t === t.toUpperCase() && /[A-Z]/.test(t);
    if (n && /[a-z]/.test(n) && (isUpper || n.length <= 5)) keys.add(n);
  }
  return keys;
}

function pushKey(map: Map<string, string[]>, key: string, value: string) {
  let arr = map.get(key);
  if (!arr) {
    arr = [];
    map.set(key, arr);
  }
  arr.push(value);
}

export function findPorteurDuplicates(aides: Aide[]): PorteurDuplicateGroup[] {
  // Comptage des occurrences par libellé exact + collecte des SIREN.
  const count = new Map<string, number>();
  const sirensByName = new Map<string, Set<string>>();
  for (const a of aides) {
    for (const p of a._porteurs) {
      if (!p.nom) continue;
      count.set(p.nom, (count.get(p.nom) || 0) + 1);
      if (p.siren) {
        let s = sirensByName.get(p.nom);
        if (!s) {
          s = new Set();
          sirensByName.set(p.nom, s);
        }
        s.add(p.siren);
      }
    }
  }

  const names = [...count.keys()];

  // Union-find sur les libellés.
  const parent = new Map<string, string>();
  names.forEach((n) => parent.set(n, n));
  const find = (x: string): string => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    let cur = x;
    while (parent.get(cur) !== root) {
      const next = parent.get(cur)!;
      parent.set(cur, root);
      cur = next;
    }
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  const byNorm = new Map<string, string[]>();
  const byAcro = new Map<string, string[]>();
  const bySiren = new Map<string, string[]>();
  for (const n of names) {
    pushKey(byNorm, normalize(n), n);
    for (const k of acronymKeys(n)) pushKey(byAcro, k, n);
    for (const s of sirensByName.get(n) || []) pushKey(bySiren, s, n);
  }
  for (const map of [byNorm, byAcro, bySiren]) {
    for (const grp of map.values()) {
      for (let i = 1; i < grp.length; i++) union(grp[0], grp[i]);
    }
  }

  // Constitution des groupes.
  const groups = new Map<string, string[]>();
  for (const n of names) pushKey(groups, find(n), n);

  const result: PorteurDuplicateGroup[] = [];
  let id = 0;
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const variants: PorteurVariant[] = members
      .map((nom) => ({ nom, count: count.get(nom) || 0 }))
      .sort((a, b) => b.count - a.count);
    result.push({
      id: `pgrp-${id++}`,
      variants,
      total: variants.reduce((s, v) => s + v.count, 0),
      canonical: variants[0].nom,
    });
  }

  result.sort((a, b) => b.total - a.total);
  return result;
}
