import { useRef } from "react";
import type { ReactNode, ChangeEvent } from "react";
import { useAides } from "../App";
import { GRIST_DOC_URL } from "../config";

// Garde de chargement : affiche un état (chargement / erreur) ou les enfants.
export default function DataState({ children }: { children: ReactNode }) {
  const { status, error, reload, loadFromText, aides } = useAides();
  const fileRef = useRef<HTMLInputElement>(null);

  if (status === "loading") {
    return (
      <div className="fr-container fr-py-12w" aria-busy="true">
        <p className="fr-text--lead">Chargement des aides...</p>
        <div className="fr-mt-2w" style={{ height: 4, background: "var(--background-alt-blue-france)", overflow: "hidden", borderRadius: 2 }}>
          <div style={{ width: "40%", height: "100%", background: "var(--background-active-blue-france)", animation: "none" }} />
        </div>
      </div>
    );
  }

  if (status === "error") {
    const onFile = (e: ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => loadFromText(String(r.result));
      r.readAsText(f, "utf-8");
    };
    return (
      <div className="fr-container fr-py-6w">
        <div className="fr-alert fr-alert--error">
          <h3 className="fr-alert__title">Impossible de récupérer les données depuis Grist</h3>
          <p>{error}</p>
          <p className="fr-mt-1w">
            Le navigateur n'a pas pu charger le fichier directement (réseau ou règle CORS du
            serveur Grist). Vous pouvez réessayer, ouvrir la base, ou charger un export CSV
            manuellement.
          </p>
        </div>
        <div className="fr-btns-group fr-btns-group--inline fr-mt-2w">
          <button className="fr-btn" onClick={reload}>
            Réessayer
          </button>
          <a className="fr-btn fr-btn--secondary" href={GRIST_DOC_URL} target="_blank" rel="noopener noreferrer">
            Ouvrir la base Grist
          </a>
          <button className="fr-btn fr-btn--tertiary" onClick={() => fileRef.current?.click()}>
            Charger un CSV
          </button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={onFile} />
        </div>
      </div>
    );
  }

  if (!aides || aides.length === 0) {
    return (
      <div className="fr-container fr-py-6w">
        <div className="fr-alert fr-alert--warning">
          <h3 className="fr-alert__title">Aucune aide trouvée</h3>
          <p>La base est joignable mais ne contient aucune ligne exploitable.</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
