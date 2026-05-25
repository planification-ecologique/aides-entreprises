"""Configuration des sources open data et du schéma cible."""

# Schéma entreprise (extension professionnels) — PR #8
# https://github.com/etalab/schema-dispositif-aide/pull/8
SCHEMA_VERSION = "0.1.0"
SCHEMA_NAME = "dispositif-aide-professionnels"
SCHEMA_URL = (
    "https://github.com/etalab/schema-dispositif-aide/pull/8"
)
SCHEMA_PATH = "schema/dispositif-aide-professionnels.json"

# Jeu de données « Aides entreprises » (data.gouv.fr / ISM-DGE)
# https://www.data.gouv.fr/datasets/aides-entreprises/
AIDES_ENTREPRISES_BASE = "https://data.aides-entreprises.fr/files"
AIDES_ENTREPRISES_FILES = [
    "aides",
    "natures",
    "financeurs",
    "territoires",
    "domaines",
    "profils",
]

# TEE — Catalogue des aides à la transition écologique pour les entreprises
# https://www.data.gouv.fr/datasets/catalogue-des-dispositifs-daides-a-la-transition-ecologique-pour-les-entreprises/
TEE_CSV_URL = (
    "https://static.data.gouv.fr/resources/catalogue-des-dispositifs-daides-a-la-transition-ecologique-pour-les-entreprises/20260309-150122/data-gouv-export.csv"
)

# Aides Agri : pas de jeu open data public à ce jour (export admin interne uniquement).
# Code d'interop : https://github.com/betagouv/aides-agri/blob/main/apps/aides/interop.py
# AIDES_AGRI_CSV_URL = None  # à renseigner quand publié sur data.gouv.fr

# Core + extension professionnels (PR #8)
SCHEMA_COLUMNS = [
    "id",
    "titre",
    "promesse",
    "description",
    "eligibilite",
    "types_aides",
    "porteurs",
    "programmes_parents",
    "url_source",
    "cibles",
    "eligibilite_geographique",
    "eligibilite_geographique_exclusions",
    "date_ouverture",
    "date_cloture",
    "date_mise_a_jour",
    "bases_juridiques",
    "eligibilite_effectifs_minimum",
    "eligibilite_effectifs_maximum",
    "eligibilite_categorie_taille_entreprise",
    "eligibilite_minimum_annees_existence",
    "eligibilite_forme_juridique",
    "eligibilite_forme_juridique_exclusions",
    "ciblage_secteurs_activite",
    "ciblage_naf",
    "ciblage_naf_exclusions",
    "chainage_paiement",
]

# Extension RNASP — vérification des pages source (Linkup, hors schéma Etalab PR #8).
SOURCE_VERIFICATION_COLUMNS = [
    "source_url_origine",  # open_data | linkup | vide
    "source_verifie_le",  # ISO 8601 — dernier contrôle de la page
    "source_statut",  # actif | cloturee | lien_mort | incertain
    "source_contenu_hash",  # hash du snapshot sémantique (pas de la page HTML)
    "source_snapshot",  # JSON des champs métier extraits (base des comparaisons)
    "source_alerte",  # champs modifiés depuis le dernier contrôle (séparés par |)
]

SCHEMA_COLUMNS = SCHEMA_COLUMNS + SOURCE_VERIFICATION_COLUMNS

NAMESPACE_AIDES_ENTREPRISES = "aides-entreprises.fr"

REGION_CODE_TO_COG = {
    "GE": "44",
    "NA": "75",
    "ARA": "84",
    "BFC": "27",
    "BRE": "53",
    "CVL": "24",
    "COR": "94",
    "GES": "44",
    "HDF": "32",
    "IDF": "11",
    "NOR": "28",
    "OCC": "76",
    "PDL": "52",
    "PAC": "93",
    "GUA": "01",
    "MTQ": "02",
    "GUF": "03",
    "LRE": "04",
    "MYT": "06",
    "MAY": "06",
}

NATURE_TO_TYPES_AIDES = {
    "subvention": "financement",
    "prix": "financement",
    "prêt d'honneur": "financement",
    "prêt": "financement",
    "avance remboursable": "financement",
    "garantie": "financement",
    "allègement fiscal": "financement",
    "bonification d'intérêt": "financement",
    "participation en capital": "financement",
    "crédit-bail": "financement",
    "exonération de charges sociales": "financement",
    "appel à projet": "information|financement",
}

DOMAIN_TO_SECTEUR = {
    "Economie": "services",
    "International": "services",
    "Tourisme": "services",
    "Innovation": "services",
    "Apprentissage": "services",
    "Culture": "services",
    "Agroalimentaire": "agriculture|IAA",
    "Développement durable": "services",
}

PROFIL_TO_SECTEUR = {
    "Agro-alimentaire": "agriculture|IAA",
    "Industrie": "industrie",
    "Artisanat": "services",
    "Artisanat - Services": "services",
    "Artisanat - Alimentation": "IAA",
    "Artisanat - Fabrication": "industrie",
    "Artisanat - Bâtiment": "services",
    "Commerce de proximité": "services",
    "Hôtellerie-Restauration-Tourisme": "services",
    "Culture-Médias": "services",
    "Economie Sociale et Solidaire": "services",
    "Autres services, professions libérales": "services",
    "Métiers d'art": "services",
}

PROFIL_TO_TAILLE = {
    "PME tous secteurs": "PME",
    "ETI et grande entreprise": "ETI|GE",
}

# --- Harmonisation des porteurs (canonicalisation inter-sources) ------------
# Les sources écrivent un même organisme différemment (TEE en MAJUSCULES /
# nom long, aides-entreprises en casse propre / forme courte). La passe
# `canonicalize_porteurs` regroupe les variantes et choisit une forme canonique.
#
# Règle de choix : on privilégie la forme la plus COMPLÈTE (la plus longue) ;
# la fréquence ne départage qu'entre variantes de TAILLE SIMILAIRE
# (essentiellement pour retenir la bonne casse, ex. « Bpifrance » et non
# « BPIFRANCE »). `PORTEUR_SIMILAR_RATIO` définit le seuil de « taille
# similaire » : une variante est candidate si sa longueur >= ratio × longueur
# de la plus longue variante du groupe.
PORTEUR_SIMILAR_RATIO = 0.75

# Overrides manuels (prioritaires sur la règle automatique).
# Clé = un libellé quelconque du groupe (comparé en forme normalisée) ;
# valeur = forme canonique à imposer (+ SIREN optionnel).
# Exemple :
#   PORTEUR_OVERRIDES = {
#       "ADEME": {"nom": "ADEME", "siren": "385290309"},
#   }
PORTEUR_OVERRIDES: dict[str, dict[str, str]] = {
    # On retient le sigle « ADEME » plutôt que le nom long (forme la plus
    # reconnaissable). SIREN de l'ADEME : 385290309.
    "ADEME": {"nom": "ADEME", "siren": "385290309"},
}

# --- Synchronisation Grist (écriture via API REST) --------------------------
# Doc et table Grist cibles pour `pipeline.grist_sync`.
# La clé API se lit dans la variable d'environnement GRIST_API_KEY
# (jamais en clair dans le code ni dans le dépôt).
GRIST_API_BASE = "https://grist.numerique.gouv.fr/o/planification-ecologique/api"
GRIST_DOC_ID = "qiB74TM9H6DeG8tZTpMHrk"
GRIST_TABLE_ID = "Dispositifs_aide_professionnels"
GRIST_KEY_COLUMN = "id"  # colonne pivot pour l'upsert (add-or-update)
