import Combobox from "@/components/ui/Combobox";
// Búsqueda dentro del catálogo del taller: por código, por vehículo o por medida.
// Solo muestra lo que tenemos. La consulta externa está deshabilitada (lib/features).
// El modo solo cambia los campos del buscador: la página y los resultados se quedan.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Barcode, Car, Ruler, Info, FileText, ChevronRight, SearchX, MapPin, Check, ClipboardPlus, Globe, Search, X } from "lucide-react";
import { useDemo, available, locationsOf, UNIT_STATUS } from "@/store/DemoStore";
import { VEHICLES } from "@/data/db";
import { money } from "@/lib/format";
import { Segmented, CompatPill, compatSummary, RuleNote, EmptyState, ZonePill, RefStatus, Thumb } from "@/components/ui/kit";
import { useRole } from "@/lib/role";
import { modalStyles } from "@/components/ui/modalStyles";

import { codeOf, brandOf, fieldsFor, findSub, unitsOf, unitLabel, parseNum, fmtMeasure, hasValue } from "@/lib/catalog";
const norm = (s) => String(s).toLowerCase().replace(/[\s\-./]/g, "");

const yearIn = (range, year) => {
  if (!year) return true;
  const [a, b] = range.split("–").map((x) => parseInt(x, 10));
  return year >= a && year <= (b || a);
};

const MODES = [
  { value: "codigo", label: "Código", Icon: Barcode },
  { value: "vehiculo", label: "Vehículo", Icon: Car },
  { value: "medida", label: "Medida", Icon: Ruler },
];

const isTyping = (el) => el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

export default function CatalogSearch() {
  const [params, setParams] = useSearchParams();
  const mode = MODES.some((m) => m.value === params.get("modo")) ? params.get("modo") : "codigo";
  const setMode = (v) => {
    const next = new URLSearchParams(params);
    next.set("modo", v);
    setParams(next, { replace: true });
  };

  // Cada modo conserva lo escrito al cambiar de uno a otro
  const inputRef = useRef(null);
  const byCode = useCodeSearch(params.get("q") || "", inputRef);
  const byVehicle = useVehicleSearch();
  const byMeasure = useMeasureSearch();
  const cur = { codigo: byCode, vehiculo: byVehicle, medida: byMeasure }[mode];

  // "/" enfoca el buscador desde cualquier parte (sin animación: es un atajo)
  const focusPending = useRef(false);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || isTyping(document.activeElement)) return;
      e.preventDefault();
      if (mode === "codigo") inputRef.current?.focus();
      else {
        focusPending.current = true;
        setMode("codigo");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (mode === "codigo" && focusPending.current) {
      focusPending.current = false;
      inputRef.current?.focus();
    }
  }, [mode]);

  return (
    <div className="space-y-6">
      <div className="mx-auto w-full max-w-4xl rounded-3xl border border-border bg-card shadow-sm transition-[border-color,box-shadow] duration-200 focus-within:border-brand/50 focus-within:shadow-[0_0_0_4px_color-mix(in_oklch,var(--brand)_14%,transparent)]">
        <ModeTabs mode={mode} onChange={setMode} />
        <div role="tabpanel" id="panel-busqueda" aria-labelledby={`tab-${mode}`} className="p-3 sm:p-4">
          <div key={mode} className="animate-fade">{cur.form}</div>
        </div>
      </div>

      <section aria-labelledby="resultados" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="resultados" className="text-lg font-bold" aria-live="polite">
            {cur.heading}
          </h2>
          {cur.hint && <p className="text-sm text-muted-foreground">{cur.hint}</p>}
        </div>
        {cur.note}
        <Results results={cur.results} empty={cur.empty} measure={mode === "medida"} query={cur.query} />
      </section>
    </div>
  );
}

// Pestañas pegadas al buscador, con un indicador que se desliza a la elegida
function ModeTabs({ mode, onChange }) {
  const refs = useRef({});
  const [bar, setBar] = useState(null);
  const ready = useRef(false);

  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[mode];
      if (el) setBar({ x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [mode]);
  // La primera medición no se anima; a partir de ahí el indicador se desliza
  useEffect(() => {
    if (bar) ready.current = true;
  }, [bar]);

  const onKeyDown = (e) => {
    const i = MODES.findIndex((m) => m.value === mode);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: MODES.length - 1 }[e.key];
    if (next == null) return;
    e.preventDefault();
    const m = MODES[(next + MODES.length) % MODES.length].value;
    onChange(m);
    refs.current[m]?.focus();
  };

  return (
    <div role="tablist" aria-label="Buscar por" onKeyDown={onKeyDown} className="relative flex gap-1 border-b border-border px-3 pt-2 sm:px-4">
      {MODES.map((m) => {
        const active = m.value === mode;
        return (
          <button
            key={m.value}
            ref={(el) => (refs.current[m.value] = el)}
            type="button"
            role="tab"
            id={`tab-${m.value}`}
            aria-selected={active}
            aria-controls="panel-busqueda"
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(m.value)}
            className={`inline-flex items-center gap-2 rounded-t-lg px-3 py-2.5 text-sm font-semibold transition-colors duration-150 ${
              active ? "text-brand" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <m.Icon size={16} aria-hidden="true" />
            {m.label}
          </button>
        );
      })}
      {bar && (
        <span
          aria-hidden="true"
          className="absolute -bottom-px left-0 h-0.5 rounded-full bg-brand"
          style={{
            width: bar.w,
            transform: `translateX(${bar.x}px)`,
            transition: ready.current ? "transform 200ms var(--ease-out), width 200ms var(--ease-out)" : "none",
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
function useCodeSearch(initial, inputRef) {
  const { state } = useDemo();
  const supplierName = (id) => state.suppliers.find((s) => s.id === id)?.name.split(",")[0] ?? "proveedor";
  const [q, setQ] = useState(initial);
  const k = norm(q);
  const searching = k.length >= 2;

  const results = useMemo(() => {
    if (!searching)
      return [...state.products].sort((a, b) => b.sold30 - a.sold30).slice(0, 6).map((p) => ({ p, match: `${p.sold30} vendidos en 30 días` }));
    return state.products
      .map((p) => {
        // Una unidad concreta (su código o la serie del fabricante) o un grupo
        for (const lot of p.lots || []) {
          if (norm(lot.id) === k) return { p, match: `Grupo ${lot.id} · ${lot.units?.filter((u) => u.place).length ?? 0} en el local` };
          const u = (lot.units || []).find((x) => norm(x.id) === k || (k.length >= 4 && x.serial && norm(x.serial).includes(k)));
          if (u) return { p, match: `Unidad ${u.id}${u.serial ? ` · serie ${u.serial}` : ""} · ${UNIT_STATUS[u.status].label.toLowerCase()}`, unitId: u.id };
        }
        if (norm(p.sku).includes(k)) return { p, match: `Llave ${p.sku}` };
        const sc = (p.altCodes || []).find((a) => norm(a.code).includes(k));
        if (sc) return { p, match: `Código alterno ${sc.code}${sc.supplierId ? ` · de ${supplierName(sc.supplierId)}` : ""}`, alt: true };
        const ref = (p.refs ?? []).find((r) => norm(r.code).includes(k));
        if (ref) return { p, match: `${ref.kind} ${ref.code}`, refStatus: ref.status };
        if (p.barcode && norm(p.barcode).includes(k)) return { p, match: `Barras ${p.barcode}` };
        if (norm(`${p.name} ${p.brand} ${p.category} ${p.subcategory}`).includes(k)) return { p, match: "Descripción" };
        return null;
      })
      .filter(Boolean);
  }, [k, searching, state.products, state.suppliers]);

  return {
    form: (
      <>
        <div className="flex items-center gap-3 px-1 sm:px-2">
          <Search size={20} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && q) {
                e.preventDefault();
                setQ("");
              }
            }}
            autoFocus
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            aria-label="Buscar en el catálogo del taller"
            aria-describedby="ayuda-busqueda"
            placeholder="Código, OEM o nombre…"
            className="h-14 min-w-0 flex-1 bg-transparent text-lg text-foreground outline-none placeholder:text-muted-foreground/80"
          />
          {searching && (
            <span className="hidden whitespace-nowrap text-sm tabular-nums text-muted-foreground sm:inline" aria-hidden="true">
              {results.length} {results.length === 1 ? "resultado" : "resultados"}
            </span>
          )}
          {q ? (
            <button
              type="button"
              onClick={() => {
                setQ("");
                inputRef.current?.focus();
              }}
              className="pressable grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Borrar búsqueda"
            >
              <X size={18} />
            </button>
          ) : (
            <kbd className="hidden h-7 min-w-7 shrink-0 place-items-center rounded-md border border-border bg-muted px-2 font-mono text-xs text-muted-foreground sm:grid" title="Pulsa / para buscar desde cualquier parte">
              /
            </kbd>
          )}
        </div>
        <p id="ayuda-busqueda" className="px-1 pb-1 pt-1 text-xs text-muted-foreground sm:pl-10 sm:pr-2">
          Acepta código interno, OEM, alterno o de barras, el código de una unidad (L-0076-07) o de un grupo, y el nombre de la pieza. Esc borra.
        </p>
      </>
    ),
    heading: searching ? `${results.length} ${results.length === 1 ? "resultado" : "resultados"} para «${q.trim()}»` : "Más buscados esta semana",
    hint: searching ? null : "Escribe un código o un nombre para buscar",
    note: searching && results.length > 0 && (
      <RuleNote>
        <Info size={14} className="mr-1.5 inline -mt-0.5" />
        Que un código coincida no confirma que la pieza sirva para el vehículo: revisa el estado de la referencia y la compatibilidad.
      </RuleNote>
    ),
    results,
    empty: searching,
    query: q.trim(),
  };
}

// ---------------------------------------------------------------------------
function useVehicleSearch() {
  const { state } = useDemo();
  const [make, setMake] = useState("Toyota");
  const [model, setModel] = useState("Hilux");
  const [year, setYear] = useState("2019");
  const [onlyApproved, setOnlyApproved] = useState(false);

  const results = useMemo(() => {
    const y = parseInt(year, 10) || null;
    const out = [];
    for (const p of state.products) {
      const hits = p.compat.filter((c) => c.make === make && c.model === model && yearIn(c.years, y));
      if (!hits.length) continue;
      const best = hits.find((c) => c.status === "aprobada") || hits[0];
      if (onlyApproved && best.status !== "aprobada") continue;
      out.push({ p, match: `${best.years} · ${best.engine}`, compat: best.status });
    }
    return out;
  }, [state.products, make, model, year, onlyApproved]);

  return {
    form: (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_1fr_120px_1.2fr]">
          <Combobox
            label="Marca"
            placeholder="Toyota, Hyundai…"
            items={Object.keys(VEHICLES).map((m) => ({ value: m, label: m, keywords: VEHICLES[m] }))}
            value={make}
            onChange={(m) => {
              if (!m) return;
              setMake(m);
              setModel(VEHICLES[m][0]);
            }}
            limit={20}
          />
          <Combobox
            label="Modelo"
            placeholder="Escribe el modelo…"
            items={VEHICLES[make].map((m) => ({ value: m, label: m }))}
            value={model}
            onChange={(m) => m && setModel(m)}
            limit={20}
          />
          <label>
            <span className={modalStyles.label}>Año</span>
            <input className={`${modalStyles.input} mt-1.5`} inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} />
          </label>
          <label className="col-span-2 md:col-span-1">
            <span className={modalStyles.label}>VIN</span>
            <input
              className={`${modalStyles.input} mt-1.5`}
              disabled
              placeholder="Consulta VIN: etapa posterior"
              title="La consulta automática por VIN depende de licencias de catálogos (queda para después)"
            />
          </label>
        </div>
        <label className="mt-4 inline-flex items-center gap-2 text-sm text-foreground/80">
          <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={onlyApproved} onChange={(e) => setOnlyApproved(e.target.checked)} />
          Mostrar solo compatibilidades confirmadas
        </label>
      </>
    ),
    heading: `${results.length} piezas registradas para ${make} ${model} ${year}`,
    results,
    empty: true,
    query: `${make} ${model} ${year}`,
  };
}

// ---------------------------------------------------------------------------
// Familias que se pueden buscar midiendo: subcategorías con al menos una medida
function measureFamilies(catalog) {
  return catalog.categories
    .map((cat) => ({ cat, subs: cat.subs.filter((s) => fieldsFor(catalog, cat.id, s.id).some((f) => f.type === "measure")) }))
    .filter((g) => g.subs.length);
}

function useMeasureSearch() {
  const { state } = useDemo();
  const catalog = state.catalog;
  const families = useMemo(() => measureFamilies(catalog), [catalog]);
  const [subId, setSubId] = useState("rod-retenedoras");
  const { cat, sub } = findSub(catalog, subId);
  const fields = cat ? fieldsFor(catalog, cat.id, subId) : [];
  const [system, setSystem] = useState("mm");
  // Valores escritos y, para campos con varias unidades, la unidad elegida
  const [vals, setVals] = useState({ id: "35", od: "52", thk: "7" });
  const [units, setUnits] = useState({});
  const unitFor = (f) => {
    const us = unitsOf(f, system);
    return us.includes(units[f.key]) ? units[f.key] : us[0];
  };
  const filled = fields.filter((f) => String(vals[f.key] ?? "").trim() !== "");
  const lenUnit = filled.find((f) => f.type === "measure") ? unitFor(filled.find((f) => f.type === "measure")) : "mm";
  const tolerances = catalog.tolerances[lenUnit] ?? catalog.tolerances.default;
  const [tolIdx, setTolIdx] = useState(2);
  const tol = tolerances[Math.min(tolIdx, tolerances.length - 1)];

  const { results, otherUnit } = useMemo(() => {
    if (!filled.length) return { results: [], otherUnit: 0 };
    let otherUnit = 0;
    const results = state.products
      .filter((p) => p.subId === subId)
      .map((p) => {
        let dev = 0;
        const diffs = [];
        for (const f of filled) {
          const have = p.specs?.[f.key];
          if (!hasValue(have)) return null;
          if (f.type === "measure") {
            const want = parseNum(vals[f.key]);
            if (!Number.isFinite(want)) return null;
            // Otra unidad: no se compara ni se convierte (sin asumir equivalencia)
            if (have.u !== unitFor(f)) {
              otherUnit += 1;
              return null;
            }
            const d = have.v - want;
            if (Math.abs(d) > tol + 1e-9) return null;
            dev += Math.abs(d);
            diffs.push({ label: f.label, value: fmtMeasure(have), d: +d.toFixed(3), unit: unitLabel(have.u) });
          } else {
            if (!norm(have).includes(norm(vals[f.key]))) return null;
            diffs.push({ label: f.label, value: have, d: 0 });
          }
        }
        return { p, diffs, dev, exact: dev === 0 };
      })
      .filter(Boolean)
      .sort((a, b) => a.dev - b.dev);
    return { results, otherUnit };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.products, subId, vals, units, system, tol]);

  const pick = (id) => {
    setSubId(id);
    setVals({});
    setUnits({});
  };

  return {
    form: (
      <>
        <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Combobox
            className="col-span-2 md:col-span-1"
            label="Familia"
            placeholder="Escribe: retén, rodaje…"
            items={families.flatMap((g) => g.subs.map((s) => ({ value: s.id, label: s.name, sub: g.cat.name, keywords: [g.cat.name] })))}
            value={subId}
            onChange={(v) => v && pick(v)}
            limit={20}
          />
          {fields.map((f) => {
            const us = f.type === "measure" ? unitsOf(f, system) : [];
            const u = f.type === "measure" ? unitFor(f) : "";
            return (
              <label key={f.key}>
                <span className={modalStyles.label}>
                  {f.label}
                  {u && us.length === 1 && <span className="text-muted-foreground"> ({unitLabel(u)})</span>}
                </span>
                <span className="mt-1.5 flex">
                  {f.type === "select" ? (
                    <select className={modalStyles.input} value={vals[f.key] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))}>
                      <option value="">Cualquiera</option>
                      {f.options.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className={`${modalStyles.input} ${us.length > 1 ? "rounded-r-none" : ""}`}
                      inputMode={f.type === "text" || u === "in" ? "text" : "decimal"}
                      value={vals[f.key] ?? ""}
                      placeholder={f.placeholder ?? (f.type === "text" ? "Ej.: 3/4-16" : u === "in" ? "1/2" : "—")}
                      onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))}
                    />
                  )}
                  {us.length > 1 && (
                    <select
                      aria-label={`Unidad de ${f.label}`}
                      className="h-10 rounded-r-lg border border-l-0 border-border bg-muted px-2 text-sm font-medium"
                      value={u}
                      onChange={(e) => setUnits((x) => ({ ...x, [f.key]: e.target.value }))}
                    >
                      {us.map((x) => (
                        <option key={x} value={x}>{unitLabel(x)}</option>
                      ))}
                    </select>
                  )}
                </span>
              </label>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {cat?.system && (
            <Segmented value={system} onChange={setSystem} options={cat.system.map((s) => ({ value: s, label: catalog.systems[s] }))} />
          )}
          <span className="text-sm text-foreground/80">Tolerancia</span>
          <Segmented value={tolIdx} onChange={setTolIdx} options={tolerances.map((t, i) => ({ value: i, label: t ? `± ${t} ${unitLabel(lenUnit)}` : "Exacta" }))} />
        </div>
      </>
    ),
    heading: filled.length ? `${results.length} ${results.length === 1 ? "pieza" : "piezas"} de ${sub?.name.toLowerCase()} con esas medidas` : "Escribe al menos una medida",
    note: (
      <RuleNote tone="amber">
        <Ruler size={14} className="mr-1.5 inline -mt-0.5" />
        <strong>Coincidencia dimensional no es compatibilidad confirmada.</strong> Revisa las diferencias, el material,
        la posición y la aplicación antes de vender.
        {otherUnit > 0 && (
          <span className="mt-1 block">
            {otherUnit === 1 ? "1 pieza registrada" : `${otherUnit} piezas registradas`} en otra unidad no se {otherUnit === 1 ? "compara" : "comparan"}: no se convierten medidas
            {cat?.system ? ". Cambia el sistema de medida para verlas." : "."}
          </span>
        )}
      </RuleNote>
    ),
    results,
    empty: filled.length > 0,
    query: `${sub?.name ?? ""} ${filled.map((f) => `${vals[f.key]}${f.type === "measure" ? ` ${unitLabel(unitFor(f))}` : ""}`).join(" × ")}`.trim(),
  };
}

// Lo que pidieron y no había: alimenta las compras sugeridas y el reporte de faltantes
function LostDemand({ query }) {
  const { dispatch } = useDemo();
  const { user } = useRole();
  const [saved, setSaved] = useState("");
  if (saved === query)
    return (
      <p role="status" className="text-sm font-medium text-emerald-700">
        <Check size={14} className="-mt-0.5 mr-1 inline" aria-hidden="true" />
        Anotado como demanda perdida. Aparece en Bodega → Alertas.
      </p>
    );
  return (
    <button
      type="button"
      className={modalStyles.secondary}
      onClick={() => {
        dispatch({ type: "addLostDemand", q: query, by: user });
        setSaved(query);
      }}
    >
      <ClipboardPlus size={16} /> Anotar "{query}" como demanda perdida
    </button>
  );
}

// ---------------------------------------------------------------------------
// Resultados: una pieza por fila, a todo el ancho
// ---------------------------------------------------------------------------
function Results({ results: all, empty, measure, query }) {
  // Filtro por marca: el mismo producto puede estar en varias marcas y precios
  const [brand, setBrand] = useState("");
  const { can } = useRole();
  const canExternal = can.page("busqueda"); // apagada en lib/features
  const brands = [...new Set(all.map((r) => r.p.brand).filter(Boolean))].sort();
  const active = brands.includes(brand) ? brand : "";
  const results = active ? all.filter((r) => r.p.brand === active) : all;
  if (!results.length)
    return empty ? (
      <EmptyState
        icon={SearchX}
        title="Sin coincidencias"
        text={`No está en el catálogo del taller. Prueba con otro código u otra medida${canExternal ? ", o consulta cuánto cuesta afuera" : ", o anótalo como demanda perdida"}.`}
        action={
          query ? (
            <div className="flex flex-wrap justify-center gap-2">
              <LostDemand query={query} />
              {canExternal && (
                <Link to={`/app/busqueda?q=${encodeURIComponent(query)}`} className={modalStyles.secondary}>
                  <Globe size={16} /> Consultar afuera
                </Link>
              )}
            </div>
          ) : null
        }
      />
    ) : null;

  // Los códigos alternos vienen de proveedores y se repiten: si varios ítems
  // comparten el que se buscó, se avisa que lo que identifica es la llave
  const altHits = results.filter((r) => r.alt).length;
  return (
    <>
    {altHits > 1 && (
      <p role="note" className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900 ring-1 ring-inset ring-amber-600/20">
        Ese código alterno lo tienen {altHits} ítems. Los códigos de proveedor no son confiables: confirma cuál es por su llave.
      </p>
    )}
    {brands.length > 1 && (
      <div role="group" aria-label="Filtrar por marca" className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs font-medium text-muted-foreground">Marca</span>
        {["", ...brands].map((b) => (
          <button
            key={b || "todas"}
            type="button"
            aria-pressed={active === b}
            onClick={() => setBrand(b)}
            className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-colors ${active === b ? "bg-brand text-brand-foreground ring-brand" : "bg-card text-foreground/80 ring-border hover:bg-muted"}`}
          >
            {b || "Todas"} <span className="tabular-nums opacity-70">{b ? all.filter((r) => r.p.brand === b).length : all.length}</span>
          </button>
        ))}
      </div>
    )}
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {results.map(({ p, match, compat, refStatus, diffs, exact, unitId }) => (
        <li key={p.id} className="flex flex-col gap-3 p-4 transition-colors hover:bg-muted/30 lg:flex-row lg:items-center lg:gap-5 lg:px-5">
          {/* Pieza */}
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <Thumb product={p} />
            <div className="min-w-0 flex-1">
              <Link to={unitId ? `/app/unidad/${unitId}` : `/app/catalogo/${p.id}`} className="block truncate font-semibold text-foreground hover:text-brand">
                {p.name}
                {unitId && <span className="code ml-2 text-sm font-medium text-brand">{unitId}</span>}
              </Link>
              <p className="truncate text-sm text-muted-foreground">
                Llave <span className="code font-semibold text-foreground">{p.sku}</span> · {brandOf(p)} · <span className="code">{codeOf(p)}</span>
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                {diffs ? (
                  diffs.map((x) => (
                    <span
                      key={x.label}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ring-1 ring-inset ${
                        x.d ? "bg-amber-50 text-amber-800 ring-amber-600/30" : "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                      }`}
                    >
                      {!x.d && <Check size={12} aria-hidden="true" />}
                      {x.label} {x.value}
                      {x.d !== 0 && <span className="font-bold">({x.d > 0 ? "+" : ""}{x.d}{x.unit ? ` ${x.unit}` : ""})</span>}
                    </span>
                  ))
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 font-medium text-foreground/80">
                    {compat ? <Car size={12} aria-hidden="true" /> : <Barcode size={12} aria-hidden="true" />}
                    {match}
                  </span>
                )}
                {measure && <span className="text-muted-foreground">{exact ? "Medidas exactas" : "Medidas aproximadas"}</span>}
                {refStatus && refStatus !== "verificada" && <RefStatus status={refStatus} />}
                <CompatPill status={compat || compatSummary(p)} short />
                {p.special && <span className="rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20">Pieza especial</span>}
              </div>
            </div>
          </div>

          {/* Existencia y ubicación */}
          <div className="flex items-center gap-4 text-sm lg:w-72 lg:shrink-0">
            <span className="whitespace-nowrap">
              <span className={`font-display text-lg font-bold tabular-nums ${available(p) < p.min ? "text-destructive" : "text-foreground"}`}>{available(p)}</span>{" "}
              <span className="text-muted-foreground">disp.</span>
            </span>
            <Link
              to={`/app/inventario?ubicacion=${p.location}`}
              title="Ver esta ubicación en Bodega"
              className="inline-flex items-center gap-1 rounded-md px-1 text-xs text-muted-foreground hover:bg-brand-muted hover:text-brand"
            >
              <MapPin size={12} aria-hidden="true" />
              <span className="code text-foreground">{p.location}</span>
              {locationsOf(p).length > 1 && <span>+{locationsOf(p).length - 1}</span>}
            </Link>
            <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
              <ZonePill zone="A" short /> {p.stock.A}
              <ZonePill zone="B" short /> {p.stock.B}
            </span>
          </div>

          {/* Precio y acciones */}
          <div className="flex items-center justify-between gap-3 lg:w-[28rem] lg:shrink-0">
            <div className="text-left">
              <div className="font-display text-lg font-bold tabular-nums">{money(p.price)}</div>
              <div className="text-xs text-muted-foreground">sin ITBMS</div>
            </div>
            <div className="flex gap-2">
              {available(p) < p.min && canExternal && (
                <Link to={`/app/busqueda/x-${p.id}`} className={`${modalStyles.secondary} h-9 px-3`} title="Cuánto cuesta afuera">
                  <Globe size={15} /> Afuera
                </Link>
              )}
              <Link to={`/app/catalogo/${p.id}`} className={`${modalStyles.secondary} h-9 px-3`}>
                Ficha <ChevronRight size={15} />
              </Link>
              <Link to={`/app/ventas/nueva?add=${p.id}`} className={`${modalStyles.primary} h-9 px-3`}>
                <FileText size={15} /> Cotizar
              </Link>
            </div>
          </div>
        </li>
      ))}
    </ul>
    </>
  );
}
