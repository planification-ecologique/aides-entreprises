import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { normalize } from "../lib/data";

export interface SearchableSelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface SearchableSelectProps {
  options: SearchableSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  allLabel?: string;
  ariaLabel: string;
}

export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Rechercher…",
  allLabel = "Tous",
  ariaLabel,
}: SearchableSelectProps) {
  const id = useId();
  const listId = `${id}-listbox`;
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const nq = normalize(query);
    if (!nq) return options;
    return options.filter(
      (o) => normalize(o.label).includes(nq) || normalize(o.value).includes(nq)
    );
  }, [options, query]);

  const items = useMemo(
    () => [{ value: "", label: allLabel }, ...filtered],
    [allLabel, filtered]
  );

  const close = () => {
    setOpen(false);
    setQuery("");
    setActiveIndex(-1);
  };

  const select = (next: string) => {
    onChange(next);
    close();
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      close();
      return;
    }
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      setActiveIndex(0);
      e.preventDefault();
      return;
    }
    if (!open) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      select(items[activeIndex].value);
    }
  };

  const inputValue = open ? query : selected?.label ?? "";

  return (
    <div className="rnasp-search-select" ref={rootRef}>
      <div className="fr-input-group">
        <input
          className="fr-input"
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          placeholder={placeholder}
          value={inputValue}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onFocus={() => {
            setOpen(true);
            setQuery("");
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      {open && (
        <ul id={listId} role="listbox" className="rnasp-search-select__menu">
          {items.length === 0 ? (
            <li className="rnasp-search-select__empty">Aucun résultat</li>
          ) : (
            items.map((item, index) => {
              const hint =
                item.value && options.find((o) => o.value === item.value)?.hint;
              return (
                <li key={item.value || "__all__"} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={value === item.value}
                    className={
                      index === activeIndex
                        ? "rnasp-search-select__option rnasp-search-select__option--active"
                        : "rnasp-search-select__option"
                    }
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => select(item.value)}
                  >
                    <span className="rnasp-search-select__label">{item.label}</span>
                    {hint && <span className="rnasp-search-select__hint">{hint}</span>}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
