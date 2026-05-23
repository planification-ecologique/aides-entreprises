import { useEffect, useState, createContext, useContext } from "react";
import { Routes, Route, NavLink, Link, useLocation } from "react-router-dom";
import { fetchAides, parseCSV } from "./lib/data";
import { DUPLICATE_DEFAULT_THRESHOLD, findSimilarGroups } from "./lib/duplicates";
import { APP_NAME, APP_TITLE, APP_SEGMENT, GRIST_DOC_URL, SCHEMA_URL } from "./config";
import Catalogue from "./pages/Catalogue";
import Pilotage from "./pages/Pilotage";
import Doublons from "./pages/Doublons";
import APropos from "./pages/APropos";
import type { Aide, DuplicateGroup } from "./types";

// --- Contexte données -------------------------------------------------------

type LoadStatus = "loading" | "ready" | "error";

export interface AidesContextValue {
  status: LoadStatus;
  aides: Aide[];
  error: string | null;
  reload: () => void;
  loadFromText: (text: string) => void;
  similarityGroups: DuplicateGroup[] | null;
  similarityReady: boolean;
}

const AidesContext = createContext<AidesContextValue | null>(null);

export function useAides(): AidesContextValue {
  const ctx = useContext(AidesContext);
  if (!ctx) throw new Error("useAides doit être utilisé dans <App>");
  return ctx;
}

function useAidesLoader(): AidesContextValue {
  const [state, setState] = useState<{ status: LoadStatus; aides: Aide[]; error: string | null }>({
    status: "loading",
    aides: [],
    error: null,
  });
  const [similarityGroups, setSimilarityGroups] = useState<DuplicateGroup[] | null>(null);
  const [similarityReady, setSimilarityReady] = useState(false);

  const load = () => {
    setState((s) => ({ ...s, status: "loading", error: null }));
    setSimilarityGroups(null);
    setSimilarityReady(false);
    fetchAides()
      .then((aides) => setState({ status: "ready", aides, error: null }))
      .catch((err: unknown) =>
        setState({ status: "error", aides: [], error: err instanceof Error ? err.message : String(err) })
      );
  };

  useEffect(load, []);

  useEffect(() => {
    if (state.status !== "ready" || state.aides.length === 0) {
      setSimilarityGroups(null);
      setSimilarityReady(false);
      return;
    }

    let cancelled = false;
    setSimilarityReady(false);
    setSimilarityGroups(null);

    const run = () => {
      const groups = findSimilarGroups(state.aides, DUPLICATE_DEFAULT_THRESHOLD);
      if (!cancelled) {
        setSimilarityGroups(groups);
        setSimilarityReady(true);
      }
    };

    const idle = window.requestIdleCallback?.(run, { timeout: 2000 });
    const fallback = idle == null ? window.setTimeout(run, 0) : undefined;

    return () => {
      cancelled = true;
      if (idle != null) window.cancelIdleCallback(idle);
      if (fallback != null) window.clearTimeout(fallback);
    };
  }, [state.status, state.aides]);

  const loadFromText = (text: string) => {
    try {
      const aides = parseCSV(text);
      setState({ status: "ready", aides, error: null });
    } catch (err: unknown) {
      setState({ status: "error", aides: [], error: err instanceof Error ? err.message : String(err) });
    }
  };

  return { ...state, reload: load, loadFromText, similarityGroups, similarityReady };
}

// --- En-tête DSFR -----------------------------------------------------------

function Header() {
  const [navOpen, setNavOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setNavOpen(false), [location]);

  return (
    <header role="banner" className="fr-header">
      <div className="fr-header__body">
        <div className="fr-container">
          <div className="fr-header__body-row">
            <div className="fr-header__brand fr-enlarge-link">
              <div className="fr-header__brand-top">
                <div className="fr-header__logo">
                  <p className="fr-logo">
                    République
                    <br />
                    Française
                  </p>
                </div>
                <div className="fr-header__navbar">
                  <button
                    className="fr-btn--menu fr-btn"
                    aria-controls="rnasp-mobile-nav"
                    aria-haspopup="menu"
                    title="Menu"
                    onClick={() => setNavOpen(true)}
                  >
                    Menu
                  </button>
                </div>
              </div>
              <div className="fr-header__service">
                <Link to="/" title={`Accueil — ${APP_NAME}`}>
                  <p className="fr-header__service-title">
                    {APP_NAME}
                    <span className="fr-badge fr-badge--sm fr-badge--green-emeraude fr-ml-1w">
                      {APP_SEGMENT}
                    </span>
                  </p>
                </Link>
                <p className="fr-header__service-tagline">{APP_TITLE}</p>
              </div>
            </div>
            <div className="fr-header__tools">
              <div className="fr-header__tools-links">
                <ul className="fr-btns-group">
                  <li>
                    <a
                      className="fr-btn fr-icon-edit-line"
                      href={GRIST_DOC_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Éditer dans Grist
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        className={`fr-header__menu fr-modal ${navOpen ? "fr-modal--opened" : ""}`}
        id="rnasp-mobile-nav"
      >
        <div className="fr-container">
          <button className="fr-btn--close fr-btn" onClick={() => setNavOpen(false)}>
            Fermer
          </button>
          <nav className="fr-nav" role="navigation" aria-label="Menu principal">
            <ul className="fr-nav__list">
              <li className="fr-nav__item">
                <NavLink
                  to="/"
                  end
                  className="fr-nav__link"
                  style={({ isActive }) => ({ fontWeight: isActive ? 700 : undefined })}
                >
                  Catalogue des aides
                </NavLink>
              </li>
              <li className="fr-nav__item">
                <NavLink
                  to="/pilotage"
                  className="fr-nav__link"
                  style={({ isActive }) => ({ fontWeight: isActive ? 700 : undefined })}
                >
                  Pilotage
                </NavLink>
              </li>
              <li className="fr-nav__item">
                <NavLink
                  to="/doublons"
                  className="fr-nav__link"
                  style={({ isActive }) => ({ fontWeight: isActive ? 700 : undefined })}
                >
                  Dédoublonnage
                </NavLink>
              </li>
              <li className="fr-nav__item">
                <NavLink
                  to="/a-propos"
                  className="fr-nav__link"
                  style={({ isActive }) => ({ fontWeight: isActive ? 700 : undefined })}
                >
                  À propos
                </NavLink>
              </li>
            </ul>
          </nav>
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="fr-footer" role="contentinfo">
      <div className="fr-container">
        <div className="fr-footer__body">
          <div className="fr-footer__brand">
            <p className="fr-logo">
              République
              <br />
              Française
            </p>
          </div>
          <div className="fr-footer__content">
            <p className="fr-footer__content-desc">
              {APP_NAME} — {APP_TITLE}. Volet « {APP_SEGMENT} ». Démonstrateur de
              visualisation des données du référentiel, hébergées dans Grist et conformes au
              schéma de données <em>dispositif-aide-professionnels</em>.
            </p>
            <ul className="fr-footer__content-list">
              <li className="fr-footer__content-item">
                <a className="fr-footer__content-link" href={GRIST_DOC_URL} target="_blank" rel="noopener noreferrer">
                  Base Grist
                </a>
              </li>
              <li className="fr-footer__content-item">
                <a className="fr-footer__content-link" href={SCHEMA_URL} target="_blank" rel="noopener noreferrer">
                  Schéma Etalab
                </a>
              </li>
              <li className="fr-footer__content-item">
                <a className="fr-footer__content-link" href="https://www.etalab.gouv.fr/licence-ouverte-open-licence/" target="_blank" rel="noopener noreferrer">
                  Licence Ouverte 2.0
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="fr-footer__bottom">
          <ul className="fr-footer__bottom-list">
            <li className="fr-footer__bottom-item">
              <span className="fr-footer__bottom-link">Données ouvertes · planification écologique</span>
            </li>
          </ul>
          <div className="fr-footer__bottom-copy">
            <p>
              Sauf mention contraire, les données sont sous{" "}
              <a href="https://www.etalab.gouv.fr/licence-ouverte-open-licence/" target="_blank" rel="noopener noreferrer">
                Licence Ouverte 2.0
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function App() {
  const data = useAidesLoader();

  return (
    <AidesContext.Provider value={data}>
      <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
        <Header />
        <main role="main" style={{ flex: 1 }}>
          <Routes>
            <Route path="/" element={<Catalogue />} />
            <Route path="/pilotage" element={<Pilotage />} />
            <Route path="/doublons" element={<Doublons />} />
            <Route path="/a-propos" element={<APropos />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </AidesContext.Provider>
  );
}
