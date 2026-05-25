import Papa from "papaparse";
import { GRIST_CSV_URL } from "../config";
import { decodeGeoList } from "./geo";
import type { Aide, Porteur, RawAide } from "../types";

// --- Libellés ---------------------------------------------------------------

export const TYPE_LABELS: Record<string, string> = {
  financement: "Financement",
  étude: "Étude",
  formation: "Formation",
  prêt: "Prêt",
  "avantage fiscal": "Avantage fiscal",
  information: "Information",
  garantie: "Garantie",
  accompagnement: "Accompagnement",
};

export const TAILLE_LABELS: Record<string, string> = {
  MIC: "Microentreprise",
  PME: "PME",
  ETI: "ETI",
  GE: "Grande entreprise",
};

// Champ -> titre lisible (issu du schéma Etalab dispositif-aide-professionnels).
export const FIELD_TITLES: Record<string, string> = {
  id: "Identifiant",
  titre: "Titre",
  promesse: "Promesse",
  description: "Description",
  eligibilite: "Critères d'éligibilité",
  types_aides: "Types d'aides",
  porteurs: "Porteurs",
  programmes_parents: "Programmes parents / régime d'aides",
  url_source: "URL source",
  cibles: "Bénéficiaires",
  eligibilite_geographique: "Couverture géographique",
  eligibilite_geographique_exclusions: "Exclusions géographiques",
  date_ouverture: "Date d'ouverture",
  date_cloture: "Date de fin",
  date_mise_a_jour: "Dernière mise à jour",
  bases_juridiques: "Bases juridiques",
  eligibilite_effectifs_minimum: "Effectif minimal",
  eligibilite_effectifs_maximum: "Effectif maximal",
  eligibilite_categorie_taille_entreprise: "Tailles d'entreprises",
  eligibilite_minimum_annees_existence: "Années d'existence minimales",
  eligibilite_forme_juridique: "Formes juridiques",
  eligibilite_forme_juridique_exclusions: "Formes juridiques exclues",
  ciblage_secteurs_activite: "Secteurs d'activité",
  ciblage_naf: "Codes NAF",
  ciblage_naf_exclusions: "Codes NAF exclus",
  chainage_paiement: "Chaînage paiement",
  source_url_origine: "Origine de l'URL source",
  source_verifie_le: "Source vérifiée le",
  source_statut: "Statut de la source",
  source_contenu_hash: "Empreinte contenu source",
  source_snapshot: "Instantané source",
  source_alerte: "Alertes source",
};

// --- Helpers de parsing -----------------------------------------------------

export function splitMulti(raw: string | undefined | null): string[] {
  if (!raw) return [];
  return String(raw)
    .split(/[|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// Les porteurs sont stockés en JSON : [{"nom": "...", "roles": [...]}]
export function parsePorteurs(raw: string | undefined | null): Porteur[] {
  if (!raw) return [];
  const txt = String(raw).trim();
  if (!txt || txt === "[]") return [];
  try {
    const arr = JSON.parse(txt);
    if (Array.isArray(arr)) {
      return arr
        .map((p): Porteur => ({
          nom: (p && p.nom ? String(p.nom) : "").trim(),
          roles: Array.isArray(p && p.roles) ? p.roles : [],
          siren: p && p.siren != null ? String(p.siren).trim() || undefined : undefined,
        }))
        .filter((p) => p.nom);
    }
  } catch {
    // Repli : chaîne brute éventuellement séparée par des barres.
    return splitMulti(txt).map((nom) => ({ nom, roles: [] }));
  }
  return [];
}

export function porteurNames(raw: string | undefined | null): string[] {
  return parsePorteurs(raw).map((p) => p.nom);
}

function frDate(raw: string | undefined | null): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (isNaN(d.getTime())) return null;
  return d;
}

export function formatDate(raw: string | undefined | null): string {
  const d = frDate(raw);
  if (!d) return raw || "—";
  return d.toLocaleDateString("fr-FR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

// Normalisation pour recherche / déduplication (sans accents, minuscule).
export function normalize(str: string | undefined | null): string {
  if (!str) return "";
  return String(str)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// --- Enrichissement d'une ligne --------------------------------------------

let _idCounter = 0;

export function enrichRow(row: RawAide): Aide {
  const porteurs = parsePorteurs(row.porteurs);
  const types = splitMulti(row.types_aides);
  const tailles = splitMulti(row.eligibilite_categorie_taille_entreprise);
  const secteurs = splitMulti(row.ciblage_secteurs_activite);
  const geo = decodeGeoList(row.eligibilite_geographique);
  const scopes = [...new Set(geo.map((g) => g.scope as string))];

  return {
    ...row,
    _key: row.id || `row-${_idCounter++}`,
    _porteurs: porteurs,
    _porteurNames: porteurs.map((p) => p.nom),
    _types: types,
    _tailles: tailles,
    _secteurs: secteurs,
    _geo: geo,
    _scopes: scopes,
    _norm: normalize(row.titre),
    _search: normalize(
      [row.titre, row.promesse, row.description, porteurs.map((p) => p.nom).join(" ")].join(" ")
    ),
  };
}

// --- Chargement -------------------------------------------------------------

export function parseCSV(text: string): Aide[] {
  const result = Papa.parse<RawAide>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });
  return result.data.filter((r) => r && (r.titre || r.id)).map(enrichRow);
}

export async function fetchAides(url: string = GRIST_CSV_URL): Promise<Aide[]> {
  const res = await fetch(url, { headers: { Accept: "text/csv" } });
  if (!res.ok) {
    throw new Error(`Réponse ${res.status} du serveur Grist`);
  }
  const text = await res.text();
  return parseCSV(text);
}
