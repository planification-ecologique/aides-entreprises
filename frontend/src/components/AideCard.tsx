import { TypeBadges } from "./Badges";
import type { Aide } from "../types";

export default function AideCard({ aide, onOpen }: { aide: Aide; onOpen: (a: Aide) => void }) {
  const porteur = aide._porteurNames[0];
  const geo = aide._geo[0];
  const extraGeo = aide._geo.length - 1;

  return (
    <article className="rnasp-card">
      <TypeBadges types={aide._types} />
      <h3 className="rnasp-card__title">
        <button onClick={() => onOpen(aide)}>{aide.titre || "Sans titre"}</button>
      </h3>
      <p className="rnasp-card__desc">{aide.promesse || aide.description || "—"}</p>
      <div className="rnasp-card__meta">
        {porteur && (
          <div>
            <span className="fr-icon-bank-line fr-icon--sm" aria-hidden="true" /> {porteur}
            {aide._porteurNames.length > 1 ? ` +${aide._porteurNames.length - 1}` : ""}
          </div>
        )}
        {geo && (
          <div>
            <span className="fr-icon-map-pin-2-line fr-icon--sm" aria-hidden="true" /> {geo.label}
            {extraGeo > 0 ? ` +${extraGeo}` : ""}
          </div>
        )}
      </div>
    </article>
  );
}
