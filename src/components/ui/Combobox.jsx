// Lista desplegable en la que se escribe: filtra mientras escribes (nombre,
// marca o cualquier código) y se elige con clic, flechas + Enter.
import { useId, useMemo, useRef, useState } from "react";
import { Search, X, Plus } from "lucide-react";
import { modalStyles } from "./modalStyles";

const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s\-./]/g, "");

/**
 * items: [{ value, label, sub?, keywords? }]
 * createOnBlur: false para no crear al salir del campo (clientes, proveedores).
 * onCreate(texto): si se pasa, cuando lo escrito no existe aparece "Usar «texto»"
 *   (por ejemplo, un cliente o vehículo que aún no está registrado).
 */
export default function Combobox({ label, items, value, onChange, placeholder = "Escribe para buscar…", hint, limit = 8, className = "", autoFocus, onCreate, createLabel = (q) => `Usar «${q}»`, createHint, disabled, createOnBlur = true, inputClassName = "", "aria-label": ariaLabel }) {
  const id = useId();
  const listId = `${id}-lista`;
  const inputRef = useRef(null);
  // Un valor escrito a mano (que no está en la lista) también se muestra
  const selected = items.find((i) => i.value === value) ?? (onCreate && value ? { value, label: String(value) } : undefined);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const words = query.trim().split(/\s+/).map(norm).filter(Boolean);
    const hits = !words.length ? items : items.filter((i) => {
      const hay = norm([i.label, i.sub, ...(i.keywords || [])].join(" "));
      return words.every((w) => hay.includes(w));
    });
    const list = hits.slice(0, limit);
    // Opción para usar lo escrito cuando no coincide exactamente con nada
    const text = query.trim();
    if (onCreate && text && !items.some((i) => norm(i.label) === norm(text))) list.push({ value: "__nuevo__", label: createLabel(text), sub: createHint, create: text });
    return list;
  }, [items, query, limit, onCreate, createLabel, createHint]);
  const total = useMemo(() => (query ? null : items.length), [items, query]);

  const pick = (item) => {
    if (item.create) onCreate(item.create);
    else onChange(item.value);
    setQuery("");
    setOpen(false);
  };
  const clear = () => {
    onChange("");
    setQuery("");
    setOpen(true);
    inputRef.current?.focus();
  };

  const onKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter" && open && results[active]) {
      e.preventDefault();
      pick(results[active]);
    } else if (e.key === "Escape") {
      if (open) {
        e.stopPropagation();
        setOpen(false);
      }
    }
  };

  // Elegido y sin escribir: se muestra lo elegido en el campo
  const shown = open || query ? query : selected ? selected.label : "";

  return (
    <div className={`relative ${className}`}>
      {label && (
        <label htmlFor={id} className={modalStyles.label}>
          {label}
        </label>
      )}
      <div className={`relative ${label ? "mt-1.5" : ""}`}>
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${id}-op-${active}` : undefined}
          autoComplete="off"
          autoFocus={autoFocus}
          disabled={disabled}
          aria-label={label ? undefined : ariaLabel || placeholder}
          className={`${modalStyles.input} pl-9 ${selected || query ? "pr-9" : ""} ${inputClassName}`}
          placeholder={selected && open ? selected.label : placeholder}
          value={shown}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => {
            // Al salir del campo se acepta lo escrito: si coincide con una opción, esa;
            // si no, y se permiten valores nuevos, el texto tal cual
            const text = query.trim();
            if (text) {
              const exact = items.find((i) => norm(i.label) === norm(text));
              if (exact) onChange(exact.value);
              else if (onCreate && createOnBlur) onCreate(text);
              setQuery("");
            }
            setOpen(false);
          }}
          onKeyDown={onKey}
        />
        {(selected || query) && !disabled && (
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={clear} className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Borrar la búsqueda">
            <X size={14} />
          </button>
        )}
      </div>
      {hint && !open && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      {open && (
        <ul id={listId} role="listbox" aria-label={label || placeholder} className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-lg">
          {results.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">Nada coincide con "{query}"</li>
          ) : (
            results.map((item, i) => (
              <li
                key={item.value}
                id={`${id}-op-${i}`}
                role="option"
                aria-selected={item.value === value}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(item)}
                className={`cursor-pointer rounded-lg px-3 py-2 text-sm ${i === active ? "bg-brand-muted" : ""} ${item.value === value ? "font-semibold" : ""} ${item.create ? "mt-1 border-t border-border" : ""}`}
              >
                <span className={`flex items-center gap-1.5 truncate ${item.create ? "font-semibold text-brand" : "text-foreground"}`}>
                  {item.create && <Plus size={14} aria-hidden="true" />}
                  {item.label}
                </span>
                {item.sub && <span className="block truncate text-xs text-muted-foreground">{item.sub}</span>}
              </li>
            ))
          )}
          {total != null && total > results.length && <li className="px-3 py-1.5 text-xs text-muted-foreground" aria-hidden="true">Escribe para ver más ({total} en total)</li>}
        </ul>
      )}
    </div>
  );
}

// Opciones de repuesto para el Combobox: nombre, marca y todos sus códigos
export const productOptions = (products) =>
  products.map((p) => ({
    value: p.id,
    label: `${p.name} · ${p.brand}`,
    sub: [p.sku, ...p.oem].filter(Boolean).join(" · "),
    keywords: [p.sku, ...p.oem, ...(p.alt || []), ...(p.altCodes || []).map((a) => a.code), p.barcode, p.category].filter(Boolean),
  }));
