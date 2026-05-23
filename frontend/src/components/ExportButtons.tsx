import { useEffect, useRef, useState } from "react";
import { downloadFile, dateStamp } from "../lib/export";

interface ExportButtonsProps {
  baseName: string;
  getCSV: () => string;
  getJSON: () => string;
  count?: number;
  disabled?: boolean;
}

// Bouton « Exporter » avec un menu déroulant simple (CSV / JSON).
export default function ExportButtons({
  baseName,
  getCSV,
  getJSON,
  count,
  disabled,
}: ExportButtonsProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const stamp = dateStamp();
  const isDisabled = disabled || count === 0;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (fmt: "csv" | "json") => {
    if (fmt === "csv") {
      downloadFile(`${baseName}-${stamp}.csv`, getCSV(), "text/csv");
    } else {
      downloadFile(`${baseName}-${stamp}.json`, getJSON(), "application/json");
    }
    setOpen(false);
  };

  return (
    <div className="rnasp-export-dropdown" ref={ref}>
      <button
        className="fr-btn fr-btn--secondary fr-btn--sm fr-icon-download-line fr-btn--icon-left"
        aria-expanded={open}
        aria-haspopup="menu"
        disabled={isDisabled}
        onClick={() => setOpen((o) => !o)}
      >
        Exporter{count != null ? ` (${count.toLocaleString("fr-FR")})` : ""}
      </button>
      {open && (
        <div className="rnasp-export-menu" role="menu">
          <button
            className="rnasp-export-item"
            role="menuitem"
            onClick={() => choose("csv")}
          >
            <span className="fr-icon-download-line fr-icon--sm" aria-hidden="true" /> Format CSV
          </button>
          <button
            className="rnasp-export-item"
            role="menuitem"
            onClick={() => choose("json")}
          >
            <span className="fr-icon-download-line fr-icon--sm" aria-hidden="true" /> Format JSON
          </button>
        </div>
      )}
    </div>
  );
}
