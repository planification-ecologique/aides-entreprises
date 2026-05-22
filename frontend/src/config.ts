// Configuration centrale du RNASP — volet Entreprises et professionnels.

// URL d'export CSV du Grist (table Dispositifs_aide_professionnels).
// L'application récupère ces données directement dans le navigateur.
export const GRIST_CSV_URL =
  "https://grist.numerique.gouv.fr/o/planification-ecologique/api/docs/qiB74TM9H6DeG8tZTpMHrk/download/csv?viewSection=14&tableId=Dispositifs_aide_professionnels&activeSortSpec=%5B%5D&filters=%5B%5D&linkingFilter=%7B%22filters%22%3A%7B%7D%2C%22operations%22%3A%7B%7D%7D";

// Lien « humain » vers le document Grist (page Entreprises et professionnels).
export const GRIST_DOC_URL =
  "https://grist.numerique.gouv.fr/o/planification-ecologique/qiB74TM9H6De/private-public-test/p/6";

// Référence du schéma de données (Etalab).
export const SCHEMA_URL = "https://github.com/etalab/schema-dispositif-aide";

export const APP_NAME = "RNASP";
export const APP_TITLE = "Référentiel National des Aides et Subventions Publiques";
export const APP_SEGMENT = "Entreprises et professionnels";
