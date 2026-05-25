// Types partagés du RNASP.

// Un porteur d'aide tel que stocké dans la base (champ `porteurs`, JSON).
export interface Porteur {
  nom: string;
  roles: string[];
  siren?: string;
}

// Variante d'un même porteur (libellé + nombre d'aides).
export interface PorteurVariant {
  nom: string;
  count: number;
}

// Groupe de porteurs probablement identiques (sigle / nom long / casse…).
export interface PorteurDuplicateGroup {
  id: string;
  variants: PorteurVariant[]; // triées par fréquence décroissante
  total: number; // total d'aides concernées
  canonical: string; // forme suggérée (la plus fréquente)
}

// Portée géographique décodée à partir d'un code (REG-44, DEP-971, PAYS-99100…).
export interface GeoEntry {
  code: string;
  label: string | null;
  scope: GeoScope;
}

export type GeoScope =
  | "National"
  | "Régional"
  | "Départemental"
  | "Communal"
  | "Intercommunal"
  | "Autre"
  | "Non précisé";

// Ligne brute issue du CSV (schéma dispositif-aide-professionnels).
// Toutes les colonnes sont des chaînes (ou absentes).
export interface RawAide {
  id?: string;
  titre?: string;
  promesse?: string;
  description?: string;
  eligibilite?: string;
  types_aides?: string;
  porteurs?: string;
  programmes_parents?: string;
  url_source?: string;
  cibles?: string;
  eligibilite_geographique?: string;
  eligibilite_geographique_exclusions?: string;
  date_ouverture?: string;
  date_cloture?: string;
  date_mise_a_jour?: string;
  bases_juridiques?: string;
  eligibilite_effectifs_minimum?: string;
  eligibilite_effectifs_maximum?: string;
  eligibilite_categorie_taille_entreprise?: string;
  eligibilite_minimum_annees_existence?: string;
  eligibilite_forme_juridique?: string;
  eligibilite_forme_juridique_exclusions?: string;
  ciblage_secteurs_activite?: string;
  ciblage_naf?: string;
  ciblage_naf_exclusions?: string;
  chainage_paiement?: string;
  source_url_origine?: string;
  source_verifie_le?: string;
  source_statut?: string;
  source_contenu_hash?: string;
  source_snapshot?: string;
  source_alerte?: string;
}

// Ligne enrichie utilisée par l'interface.
export interface Aide extends RawAide {
  _key: string;
  _porteurs: Porteur[];
  _porteurNames: string[];
  _types: string[];
  _tailles: string[];
  _secteurs: string[];
  _geo: GeoEntry[];
  _scopes: string[];
  _norm: string;
  _search: string;
}

export type SimilarityKind = "duplicate" | "family";

// Groupe de similarité (doublon probable ou famille territoriale).
export interface DuplicateGroup {
  id: string;
  members: Aide[];
  score: number;
  porteurOverlap: boolean;
  // Porteur(s) présent(s) chez tous les membres (libellés d'affichage).
  commonPorteurs: string[];
  sameTitle: boolean;
  kind: SimilarityKind;
  /** Libellé suggéré pour programmes_parents (familles uniquement). */
  suggestedParent?: string;
  /** Territoires distincts couverts par la famille. */
  territoryLabels?: string[];
}
