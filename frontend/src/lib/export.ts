import type { Aide, DuplicateGroup, RawAide } from "../types";
import { FIELD_TITLES } from "./data";

// Export CSV / JSON des aides et des groupes de doublons (pour analyse locale).

// Colonnes du schéma dispositif-aide-professionnels, dans l'ordre.
const SCHEMA_FIELDS = Object.keys(FIELD_TITLES) as (keyof RawAide)[];

const BOM = "\uFEFF"; // pour qu'Excel lise l'UTF-8 (accents)

// Objet « propre » limité aux champs du schéma (sans les champs internes _*).
function cleanAide(a: Aide): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of SCHEMA_FIELDS) out[f] = a[f] ?? "";
  return out;
}

function csvCell(value: string | undefined): string {
  const s = value == null ? "" : String(value);
  return /["\n\r;,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csvRows(header: string[], rows: string[][]): string {
  const all = [header, ...rows].map((cols) => cols.map(csvCell).join(","));
  return BOM + all.join("\r\n");
}

// --- Aides ------------------------------------------------------------------

export function aidesToCSV(aides: Aide[]): string {
  return csvRows(
    SCHEMA_FIELDS as string[],
    aides.map((a) => SCHEMA_FIELDS.map((f) => a[f] ?? ""))
  );
}

export function aidesToJSON(aides: Aide[]): string {
  return JSON.stringify(aides.map(cleanAide), null, 2);
}

// --- Doublons ---------------------------------------------------------------

const GROUP_COLS = [
  "groupe_id",
  "groupe_type",
  "groupe_score",
  "groupe_titre_identique",
  "groupe_porteur_commun",
  "groupe_parent_suggere",
];

export function duplicatesToCSV(groups: DuplicateGroup[]): string {
  const header = [...GROUP_COLS, ...(SCHEMA_FIELDS as string[])];
  const rows: string[][] = [];
  for (const g of groups) {
    const meta = [
      g.id,
      g.kind,
      g.score.toFixed(3),
      g.sameTitle ? "oui" : "non",
      g.commonPorteurs.join(" | "),
      g.suggestedParent || "",
    ];
    for (const m of g.members) {
      rows.push([...meta, ...SCHEMA_FIELDS.map((f) => m[f] ?? "")]);
    }
  }
  return csvRows(header, rows);
}

export function duplicatesToJSON(groups: DuplicateGroup[]): string {
  return JSON.stringify(
    groups.map((g) => ({
      id: g.id,
      type: g.kind,
      score: g.score,
      titreIdentique: g.sameTitle,
      porteurCommun: g.porteurOverlap,
      porteursCommuns: g.commonPorteurs,
      parentSuggere: g.suggestedParent,
      territoires: g.territoryLabels,
      membres: g.members.map(cleanAide),
    })),
    null,
    2
  );
}

// --- Téléchargement ---------------------------------------------------------

export function dateStamp(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
