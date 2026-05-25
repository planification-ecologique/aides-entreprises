import { useEffect } from "react";
import type { ReactNode } from "react";
import { TypeBadges, TailleBadges } from "./Badges";
import { formatDate } from "../lib/data";
import { GRIST_DOC_URL } from "../config";
import type { Aide } from "../types";

function Row({ label, children }: { label: string; children?: ReactNode }) {
  if (children == null || children === "" || (Array.isArray(children) && children.length === 0)) {
    return null;
  }
  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

export default function AideDetail({ aide, onClose }: { aide: Aide | null; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!aide) return null;

  const geoLabels = aide._geo.map((g) => g.label).filter(Boolean).join(", ");
  const effectifs =
    aide.eligibilite_effectifs_minimum || aide.eligibilite_effectifs_maximum
      ? `${aide.eligibilite_effectifs_minimum || "0"} – ${
          aide.eligibilite_effectifs_maximum || "∞"
        } salariés`
      : null;

  return (
    <div className="rnasp-modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="rnasp-modal" onClick={(e) => e.stopPropagation()}>
        <button
          className="fr-btn fr-btn--tertiary-no-outline fr-icon-close-line fr-btn--icon-left rnasp-modal__close"
          onClick={onClose}
        >
          Fermer
        </button>

        <TypeBadges types={aide._types} />
        <h1 className="fr-h3 fr-mt-1w fr-mb-1w">{aide.titre}</h1>
        {aide.promesse && <p className="fr-text--lead fr-mb-2w">{aide.promesse}</p>}

        {aide._porteurNames.length > 0 && (
          <p className="fr-text--sm fr-mb-2w">
            <strong>Porteur(s) :</strong> {aide._porteurNames.join(", ")}
          </p>
        )}

        {aide.description && (
          <section className="fr-mb-3w">
            <h2 className="fr-h6">Description</h2>
            <p className="rnasp-pre-desc">{aide.description}</p>
          </section>
        )}

        {aide.eligibilite && (
          <section className="fr-mb-3w">
            <h2 className="fr-h6">Critères d'éligibilité</h2>
            <p className="rnasp-pre-desc">{aide.eligibilite}</p>
          </section>
        )}

        <section className="fr-mb-3w">
          <h2 className="fr-h6">Caractéristiques</h2>
          <dl className="rnasp-dl">
            <Row label="Couverture géographique">{geoLabels}</Row>
            <Row label="Tailles d'entreprises">
              {aide._tailles.length > 0 ? <TailleBadges tailles={aide._tailles} /> : null}
            </Row>
            <Row label="Secteurs d'activité">{aide._secteurs.join(", ")}</Row>
            <Row label="Effectifs">{effectifs}</Row>
            <Row label="Forme juridique">{aide.eligibilite_forme_juridique}</Row>
            <Row label="Date d'ouverture">
              {aide.date_ouverture ? formatDate(aide.date_ouverture) : null}
            </Row>
            <Row label="Date de fin">
              {aide.date_cloture ? formatDate(aide.date_cloture) : null}
            </Row>
            <Row label="Mise à jour">
              {aide.date_mise_a_jour ? formatDate(aide.date_mise_a_jour) : null}
            </Row>
            <Row label="Bases juridiques">{aide.bases_juridiques}</Row>
            <Row label="Programmes parents">{aide.programmes_parents}</Row>
            <Row label="Identifiant">
              <code className="fr-text--xs">{aide.id}</code>
            </Row>
            {aide.source_verifie_le && (
              <Row label="Source vérifiée le">{formatDate(aide.source_verifie_le)}</Row>
            )}
            {aide.source_statut && (
              <Row label="Statut source">{aide.source_statut}</Row>
            )}
            {aide.source_url_origine && (
              <Row label="Origine URL">{aide.source_url_origine}</Row>
            )}
            {aide.source_alerte && (
              <Row label="Alertes source">{aide.source_alerte.replace(/\|/g, ", ")}</Row>
            )}
          </dl>
        </section>

        <div className="fr-btns-group fr-btns-group--inline">
          {aide.url_source && (
            <a
              className="fr-btn fr-icon-external-link-line fr-btn--icon-right"
              href={aide.url_source}
              target="_blank"
              rel="noopener noreferrer"
            >
              Voir la source officielle
            </a>
          )}
          <a
            className="fr-btn fr-btn--secondary fr-icon-edit-line fr-btn--icon-left"
            href={GRIST_DOC_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Modifier dans Grist
          </a>
        </div>
      </div>
    </div>
  );
}
