import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PackagePlus, ClipboardCheck, Warehouse, AlertTriangle, ShieldAlert, Coins, Snail, SearchX, MapPin, X, PackageX, ChevronDown, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { useDemo, available, availableTaller, physical, isLow, locationsOf, lastCountOf, shelfOf } from "@/store/DemoStore";
import { Counts, StartCountModal, ReceiveModal, activeCount } from "@/components/inventory/Counting";
import ShelfMap from "@/components/inventory/ShelfMap";
import ZoneBar from "@/components/inventory/ZoneBar";
import { PieceStockModal } from "@/components/inventory/Lots";
import { UnitButton, UnitStatus } from "@/components/inventory/Units";
import { moneyShort, num, fmtDate } from "@/lib/format";
import { Card, Segmented, SearchInput, ZONES, RuleNote, Pill, SectionTitle, EmptyState } from "@/components/ui/kit";
import { useRole } from "@/lib/role";
import { modalStyles } from "@/components/ui/modalStyles";
import { MovementRow } from "./Dashboard";

import { codeOf, searchCodes } from "@/lib/catalog";
const norm = (s) => String(s).toLowerCase().replace(/[\s\-./]/g, "");

export default function Inventory() {
  const { state } = useDemo();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "existencias";
  const [modal, setModal] = useState(null);
  const counting = activeCount(state);
  const [countShelf, setCountShelf] = useState("");
  const goCounts = () => setParams({ tab: "conteos" }, { replace: true });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Segmented
          value={tab}
          onChange={(v) => setParams({ tab: v }, { replace: true })}
          options={[
            { value: "existencias", label: "Existencias" },
            { value: "alertas", label: "Alertas" },
            { value: "movimientos", label: "Movimientos" },
            { value: "conteos", label: "Conteos y ajustes" },
          ]}
        />
        <div className="flex gap-2">
          {counting ? (
            <button className={modalStyles.secondary} onClick={goCounts}>
              <ClipboardCheck size={16} /> Continuar conteo {counting.shelf}
            </button>
          ) : (
            <button className={modalStyles.secondary} onClick={() => setModal("count")}>
              <ClipboardCheck size={16} /> Iniciar conteo
            </button>
          )}
          <button className={modalStyles.primary} onClick={() => setModal("receive")}>
            <PackagePlus size={16} /> Registrar entrada
          </button>
        </div>
      </div>

      {tab === "existencias" && (
        <Stock
          onCountShelf={(shelf) => {
            setCountShelf(shelf);
            setModal("count");
          }}
        />
      )}
      {tab === "alertas" && <Alerts />}
      {tab === "movimientos" && <Movements />}
      {tab === "conteos" && <Counts onStart={() => setModal("count")} />}

      <ReceiveModal open={modal === "receive"} onClose={() => setModal(null)} />
      <StartCountModal
        key={modal === "count" ? `abierto-${countShelf}` : "cerrado"}
        initialShelf={countShelf}
        open={modal === "count"}
        onClose={() => {
          setModal(null);
          setCountShelf("");
        }}
        onStarted={goCounts}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Existencias: filtros que se combinan (en la URL), tarjetas que filtran y una
// tabla que se lee rápido: disponible contra el mínimo, estado y cobertura.
// ---------------------------------------------------------------------------
const ESTADOS = [
  { value: "sin_stock", label: "Sin stock", test: (p) => availableTaller(p) <= 0 },
  { value: "bajo", label: "Bajo mínimo", test: (p) => isLow(p) },
  { value: "normal", label: "Normal", test: (p) => !isLow(p) },
  { value: "reservas", label: "Con reservas", test: (p) => p.reserved + (p.reservedTaller || 0) > 0 },
  { value: "cuarentena", label: "En cuarentena", test: (p) => p.stock.C > 0 },
  { value: "lento", label: "Lento movimiento", test: (p) => p.sold30 <= 2 },
];


// Días que alcanza lo disponible al ritmo de venta de los últimos 30 días
const coverage = (p) => (p.sold30 > 0 ? Math.floor(availableTaller(p) / (p.sold30 / 30)) : null);

function statusOf(p) {
  if (availableTaller(p) <= 0) return { label: "Sin stock", tone: "red" };
  if (isLow(p)) return { label: "Bajo mínimo", tone: "amber" };
  return { label: "Normal", tone: "green" };
}

function Tile({ icon: Icon, label, value, tone = "brand", active, onClick }) {
  const cls = { brand: "text-brand bg-brand-muted", red: "text-destructive bg-destructive/10", amber: "text-amber-700 bg-amber-50" }[tone];
  const body = (
    <>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${cls}`}>
        <Icon size={18} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-medium text-muted-foreground">{label}</span>
        <span className="font-display text-2xl font-bold tabular-nums">{value}</span>
      </span>
    </>
  );
  if (!onClick) return <Card className="flex items-center gap-3 p-4">{body}</Card>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={active ? "Quitar este filtro" : "Ver solo estas piezas"}
      className={`pressable flex items-center gap-3 rounded-2xl border bg-card p-4 text-left shadow-sm transition-colors duration-150 ${
        active ? "border-brand ring-2 ring-brand/20" : "border-border hover:border-brand/40"
      }`}
    >
      {body}
    </button>
  );
}

function FilterSelect({ label, value, onChange, options }) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-10 appearance-none rounded-lg border bg-card pl-3 pr-8 text-sm transition-colors duration-150 focus:border-brand/50 focus:outline-none focus:ring-2 focus:ring-brand/20 ${
          value ? "border-brand/40 font-semibold text-brand" : "border-border text-foreground"
        }`}
      >
        <option value="">{label}: cualquiera</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
            {o.count != null ? ` (${o.count})` : ""}
          </option>
        ))}
      </select>
      <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
    </label>
  );
}

function SortHeader({ label, k, sort, setSort, className = "" }) {
  const active = sort.key === k;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={`px-4 py-2.5 font-semibold whitespace-nowrap ${className}`}>
      <button
        type="button"
        onClick={() => setSort(active ? { key: k, dir: sort.dir === "asc" ? "desc" : "asc" } : { key: k, dir: "asc" })}
        className={`inline-flex items-center gap-1 rounded hover:text-foreground ${active ? "text-foreground" : ""}`}
      >
        {label}
        <Icon size={13} aria-hidden="true" />
      </button>
    </th>
  );
}

// En el celular cada pieza es una tarjeta: nombre, disponible, estado y ubicación
function MobileStock({ list, zone, onOpen }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card sm:hidden">
      {list.map((p) => {
        const st = statusOf(p);
        const total = availableTaller(p);
        const pct = Math.min(100, (Math.max(0, total) / (p.min * 2)) * 100);
        const bar = st.tone === "red" ? "bg-destructive" : st.tone === "amber" ? "bg-amber-500" : "bg-emerald-500";
        const cov = coverage(p);
        return (
          <li key={p.id}>
            <button type="button" onClick={() => onOpen(p.id)} className="block w-full px-4 py-3 text-left">
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {p.brand} · <span className="code">{(zone ? locationsOf(p).filter((l) => l.zone === zone).map((l) => `${l.code} (${l.qty})`).join(", ") : p.location)}</span>
                  </span>
                </span>
                <Pill tone={st.tone}>{st.label}</Pill>
              </span>
              <span className="mt-2 flex items-center gap-3">
                <span className="font-display text-lg font-bold tabular-nums">{available(p)}</span>
                <span className="relative h-1.5 flex-1 rounded-full bg-muted">
                  <span className={`absolute inset-y-0 left-0 rounded-full ${bar}`} style={{ width: `${pct}%` }} />
                  <span className="absolute -top-0.5 left-1/2 h-2.5 w-px bg-foreground/40" aria-hidden="true" />
                </span>
                <span className="whitespace-nowrap text-xs text-muted-foreground">
                  {total} con Taller · mín. {p.min}
                  {cov != null && ` · ${cov > 365 ? "+1 año" : `${cov} d`}`}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Stock({ onCountShelf }) {
  const { state } = useDemo();
  const { can } = useRole();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState({ key: null, dir: "asc" });
  const [piece, setPiece] = useState(null);

  // Filtros guardados en la URL: así las alertas, el inicio o la ficha traen la vista ya filtrada
  const f = {
    zona: params.get("zona") || "",
    estado: params.get("estado") || (params.get("filtro") === "bajo" ? "bajo" : ""),
    categoria: params.get("categoria") || "",
    marca: params.get("marca") || "",
    estante: params.get("estante") || "",
    ubicacion: params.get("ubicacion") || "",
  };
  const setF = (key, value) => {
    const next = new URLSearchParams(params);
    next.delete("filtro");
    value ? next.set(key, value) : next.delete(key);
    setParams(next, { replace: true });
  };
  const view = params.get("vista") === "ubicacion" ? "ubicacion" : "pieza";
  const clearAll = () => {
    const next = new URLSearchParams();
    for (const k of ["tab", "vista"]) if (params.get(k)) next.set(k, params.get(k));
    setParams(next, { replace: true });
    setQ("");
  };

  const ps = state.products;
  const totals = useMemo(
    () => ({
      value: ps.reduce((a, p) => a + (p.stock.A + p.stock.B) * p.cost, 0),
      units: ps.reduce((a, p) => a + physical(p), 0),
      quarantine: ps.filter((p) => p.stock.C > 0).length,
      low: ps.filter(isLow).length,
      out: ps.filter((p) => availableTaller(p) <= 0).length,
    }),
    [ps],
  );
  const zoneStats = useMemo(() => {
    const st = { all: { pieces: ps.filter((p) => physical(p) > 0).length, units: ps.reduce((a, p) => a + physical(p), 0) } };
    for (const k of Object.keys(ZONES)) st[k] = { pieces: ps.filter((p) => p.stock[k] > 0).length, units: ps.reduce((a, p) => a + p.stock[k], 0) };
    return st;
  }, [ps]);

  // Buscar una unidad concreta: por su código (L-0076-07), su grupo (L-0076) o la serie del fabricante
  const unitHits = useMemo(() => {
    const k = norm(q).replace(/\s+/g, "");
    if (k.length < 3) return [];
    const byCode = /^l-?\d/.test(k);
    const hits = [];
    for (const p of ps)
      for (const lot of p.lots || [])
        for (const u of lot.units || []) {
          const id = norm(u.id);
          const ok = byCode ? id.startsWith(k) || id.replace("-", "").startsWith(k) : k.length >= 4 && u.serial && norm(u.serial).includes(k);
          if (ok) hits.push({ p, lot, u });
        }
    // Primero las que están en el local
    return hits.sort((a, b) => (!!b.u.place - !!a.u.place) || a.u.id.localeCompare(b.u.id));
  }, [ps, q]);

  // Cada filtro se prueba por separado para poder contar las opciones de los demás
  const tests = {
    zona: (p) => !f.zona || p.stock[f.zona] > 0,
    estado: (p) => !f.estado || ESTADOS.find((e) => e.value === f.estado)?.test(p),
    categoria: (p) => !f.categoria || p.category === f.categoria,
    marca: (p) => !f.marca || p.brand === f.marca,
    estante: (p) => !f.estante || locationsOf(p).some((l) => shelfOf(l.code) === f.estante),
    ubicacion: (p) => !f.ubicacion || locationsOf(p).some((l) => l.code === f.ubicacion),
    q: (p) => !q || norm([p.name, p.brand, ...searchCodes(p)].join(" ")).includes(norm(q)) || unitHits.some((h) => h.p.id === p.id),
  };
  const passes = (p, except) => Object.entries(tests).every(([k, t]) => k === except || t(p));
  const countBy = (except, pred) => ps.filter((p) => passes(p, except) && pred(p)).length;

  const brands = [...new Set(ps.map((p) => p.brand))].sort();
  const shelves = [...new Set(ps.flatMap((p) => locationsOf(p).filter((l) => !f.zona || l.zone === f.zona).map((l) => shelfOf(l.code))))].sort();
  const locsOf = (p) => locationsOf(p).filter((l) => !f.zona || l.zone === f.zona);

  const list = useMemo(() => {
    const out = ps.filter((p) => passes(p));
    if (!sort.key) return out;
    const val = {
      nombre: (p) => p.name,
      disponible: (p) => availableTaller(p),
      cobertura: (p) => coverage(p) ?? Infinity,
      conteo: (p) => lastCountOf(p),
    }[sort.key];
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...out].sort((a, b) => (val(a) > val(b) ? dir : val(a) < val(b) ? -dir : 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ps, params, q, sort]);

  const chips = [
    f.estado && { key: "estado", label: ESTADOS.find((e) => e.value === f.estado)?.label },
    f.categoria && { key: "categoria", label: f.categoria },
    f.marca && { key: "marca", label: f.marca },
    f.estante && { key: "estante", label: `Estante ${f.estante}` },
    f.ubicacion && { key: "ubicacion", label: `Ubicación ${f.ubicacion}` },
  ].filter(Boolean);

  return (
    <>
      <ZoneBar
        value={f.zona}
        stats={zoneStats}
        onChange={(z) => {
          const next = new URLSearchParams(params);
          z ? next.set("zona", z) : next.delete("zona");
          next.delete("estante");
          next.delete("ubicacion");
          setParams(next, { replace: true });
        }}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {can.costs ? (
          <Tile icon={Coins} label="Valor al costo (Principal + Taller)" value={moneyShort(totals.value)} />
        ) : (
          <Tile icon={Warehouse} label="Unidades físicas" value={num(totals.units)} />
        )}
        <Tile icon={PackageX} label="Sin stock" value={totals.out} tone="red" active={f.estado === "sin_stock"} onClick={() => setF("estado", f.estado === "sin_stock" ? "" : "sin_stock")} />
        <Tile icon={AlertTriangle} label="Bajo mínimo" value={totals.low} tone="amber" active={f.estado === "bajo"} onClick={() => setF("estado", f.estado === "bajo" ? "" : "bajo")} />
        <Tile icon={ShieldAlert} label="Con piezas en cuarentena" value={totals.quarantine} tone="red" active={f.estado === "cuarentena"} onClick={() => setF("estado", f.estado === "cuarentena" ? "" : "cuarentena")} />
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={view}
            onChange={(v) => setF("vista", v === "pieza" ? "" : v)}
            options={[
              { value: "pieza", label: "Por pieza" },
              { value: "ubicacion", label: "Por ubicación" },
            ]}
          />
          <SearchInput value={q} onChange={setQ} placeholder="Pieza, código o unidad (L-0076-07)" className="w-full sm:w-80" />
          <FilterSelect label="Estado" value={f.estado} onChange={(v) => setF("estado", v)} options={ESTADOS.map((e) => ({ value: e.value, label: e.label, count: countBy("estado", e.test) }))} />
          <FilterSelect
            label="Categoría"
            value={f.categoria}
            onChange={(v) => setF("categoria", v)}
            options={state.catalog.categories.map(({ name: c }) => ({ value: c, label: c, count: countBy("categoria", (p) => p.category === c) })).filter((o) => o.count || o.value === f.categoria)}
          />
          <FilterSelect
            label="Marca"
            value={f.marca}
            onChange={(v) => setF("marca", v)}
            options={brands.map((b) => ({ value: b, label: b, count: countBy("marca", (p) => p.brand === b) })).filter((o) => o.count || o.value === f.marca)}
          />
          <FilterSelect
            label="Estante"
            value={f.estante}
            onChange={(v) => setF("estante", v)}
            options={shelves.map((s) => ({ value: s, label: s, count: countBy("estante", (p) => locationsOf(p).some((l) => shelfOf(l.code) === s)) }))}
          />
        </div>

        <div className="flex min-h-8 flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground" aria-live="polite">
            <span className="font-semibold text-foreground tabular-nums">{list.length}</span> de {ps.length} piezas
            {f.zona && (
              <>
                {" "}en la zona <span className={`font-semibold ${ZONES[f.zona].text}`}>{ZONES[f.zona].name}</span>
              </>
            )}
          </span>
          {chips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 rounded-full border border-brand/30 bg-brand-muted py-0.5 pl-3 pr-1 text-brand">
              {c.key === "ubicacion" && <MapPin size={13} aria-hidden="true" />}
              {c.label}
              <button type="button" onClick={() => setF(c.key, "")} className="grid h-6 w-6 place-items-center rounded-full hover:bg-brand/10" aria-label={`Quitar filtro ${c.label}`}>
                <X size={13} />
              </button>
            </span>
          ))}
          {(chips.length > 0 || q) && (
            <button type="button" onClick={clearAll} className="ml-auto text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Limpiar todo
            </button>
          )}
        </div>
      </div>

      {unitHits.length > 0 && <UnitResults hits={unitHits} />}

      {piece && state.products.some((x) => x.id === piece) && (
        <PieceStockModal p={state.products.find((x) => x.id === piece)} scope={{ code: f.ubicacion, shelf: f.estante, zone: f.zona }} onClose={() => setPiece(null)} />
      )}
      {view === "ubicacion" ? (
        <ShelfMap
          list={list}
          zone={f.zona}
          onCountShelf={onCountShelf}
          onFilterShelf={(shelf) => {
            const next = new URLSearchParams(params);
            next.delete("vista");
            next.set("estante", shelf);
            setParams(next, { replace: true });
          }}
        />
      ) : list.length === 0 ? (
        <EmptyState icon={SearchX} title="Ninguna pieza cumple esos filtros" text="Quita alguno de los filtros de arriba." action={<button type="button" onClick={clearAll} className={modalStyles.secondary}>Limpiar todo</button>} />
      ) : (
        <>
        <MobileStock list={list} zone={f.zona} onOpen={setPiece} />
        <div className="hidden overflow-hidden rounded-2xl border border-border bg-card shadow-sm sm:block">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <caption className="sr-only">Existencias por pieza</caption>
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                  <SortHeader label="Repuesto" k="nombre" sort={sort} setSort={setSort} />
                  <th className="px-4 py-2.5 font-semibold">{f.zona ? `Dónde está en ${ZONES[f.zona].name}` : "Dónde está"}</th>
                  <SortHeader label="Disponible" k="disponible" sort={sort} setSort={setSort} />
                  <th className="px-4 py-2.5 font-semibold">Estado</th>
                  <SortHeader label="Cobertura" k="cobertura" sort={sort} setSort={setSort} className="text-right" />
                  <SortHeader label="Últ. conteo" k="conteo" sort={sort} setSort={setSort} />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {list.map((p) => {
                  const st = statusOf(p);
                  const cov = coverage(p);
                  const total = availableTaller(p);
                  const pct = Math.min(100, (Math.max(0, total) / (p.min * 2)) * 100);
                  const bar = st.tone === "red" ? "bg-destructive" : st.tone === "amber" ? "bg-amber-500" : "bg-emerald-500";
                  return (
                    <tr key={p.id} className="hover:bg-muted/40">
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => setPiece(p.id)} className="text-left font-medium text-foreground underline decoration-border underline-offset-4 hover:text-brand hover:decoration-brand">
                          {p.name}
                        </button>
                        <div className="text-xs text-muted-foreground">
                          {p.brand} · <span className="code">{codeOf(p)}</span> · {p.category}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex flex-wrap gap-1">
                          {locsOf(p).map((l) => (
                            <button
                              key={l.code}
                              type="button"
                              onClick={() => setF("ubicacion", l.code)}
                              title={`${ZONES[l.zone].name} · ${l.qty} u. · ver todo lo que hay en ${l.code}`}
                              className={`code inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs hover:bg-brand-muted hover:text-brand ${
                                l.code === f.ubicacion ? "bg-brand-muted font-semibold text-brand" : "text-muted-foreground"
                              }`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${ZONES[l.zone].dot}`} aria-hidden="true" />
                              {l.code}
                              <span className="font-sans font-semibold text-foreground tabular-nums">{l.qty}</span>
                            </button>
                          ))}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-display text-lg font-bold tabular-nums">{available(p)}</span>
                          <span className="text-xs text-muted-foreground">mostrador · {total} con Taller</span>
                        </div>
                        <div className="relative mt-1 h-1.5 w-40 rounded-full bg-muted" title={`${total} disponibles contra un mínimo de ${p.min}`}>
                          <span className={`absolute inset-y-0 left-0 rounded-full ${bar}`} style={{ width: `${pct}%` }} />
                          <span className="absolute -top-0.5 left-1/2 h-2.5 w-px bg-foreground/40" aria-hidden="true" />
                        </div>
                        <span className="text-[11px] text-muted-foreground">mín. {p.min}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <Pill tone={st.tone}>{st.label}</Pill>
                          {p.stock.C > 0 && <span className="text-xs text-destructive">{p.stock.C} en cuarentena</span>}
                          {p.reserved + (p.reservedTaller || 0) > 0 && (
                            <span className="text-xs text-muted-foreground">{p.reserved + (p.reservedTaller || 0)} reservadas</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {cov == null ? (
                          <span className="text-xs text-muted-foreground">Sin ventas</span>
                        ) : (
                          <span className={`tabular-nums ${cov < 7 ? "font-semibold text-destructive" : cov < 15 ? "font-semibold text-amber-700" : ""}`}>
                            {cov > 365 ? "+1 año" : `${cov} días`}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">{fmtDate(lastCountOf(p))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}
      <p className="text-xs text-muted-foreground">
        Mostrador = zona Principal − reservado. El Taller usa Principal + Taller. La Cuarentena nunca se vende. Cobertura =
        días que alcanza lo disponible al ritmo de venta de los últimos 30 días.
      </p>
    </>
  );
}

// Alertas de reposición: bajo mínimo, lento movimiento y lo que pidieron y no había
function Alerts() {
  const { state } = useDemo();
  const low = state.products.filter(isLow).sort((a, b) => availableTaller(a) - availableTaller(b));
  const slow = state.products.filter((p) => p.sold30 <= 2).sort((a, b) => a.sold30 - b.sold30);
  const lost = [...state.lostDemand].sort((a, b) => b.times - a.times);
  return (
    <>
      <RuleNote>
        Las alertas ayudan a decidir qué comprar; nunca generan compras automáticas. Toda orden de compra la aprueba
        Administración.
      </RuleNote>
      <div className="grid gap-5 lg:grid-cols-3">
        <AlertList icon={AlertTriangle} tone="red" title="Bajo mínimo" subtitle="Disponible (Principal + Taller) menor al mínimo" empty="Todo sobre el mínimo">
          {low.map((p) => (
            <AlertRow key={p.id} to={`/app/catalogo/${p.id}`} label={p.name} value={`${availableTaller(p)} / ${p.min}`} />
          ))}
        </AlertList>
        <AlertList icon={Snail} tone="amber" title="Lento movimiento" subtitle="2 o menos vendidas en 30 días" empty="Sin productos detenidos">
          {slow.map((p) => (
            <AlertRow key={p.id} to={`/app/catalogo/${p.id}`} label={p.name} value={`${p.sold30} en 30 d`} />
          ))}
        </AlertList>
        <AlertList icon={SearchX} tone="brand" title="Pidieron y no había" subtitle="Demanda perdida anotada desde la búsqueda" empty="Nada anotado">
          {lost.map((d) => (
            <AlertRow key={d.id} label={d.q} hint={`${fmtDate(d.date)} · ${d.by}`} value={`${d.times} ${d.times > 1 ? "veces" : "vez"}`} />
          ))}
        </AlertList>
      </div>
    </>
  );
}

function AlertList({ icon: Icon, tone, title, subtitle, empty, children }) {
  const cls = { brand: "text-brand bg-brand-muted", red: "text-destructive bg-destructive/10", amber: "text-amber-700 bg-amber-50" }[tone];
  const items = [children].flat().filter(Boolean);
  return (
    <Card className="p-5">
      <div className="flex items-center gap-3">
        <span className={`grid h-9 w-9 place-items-center rounded-xl ${cls}`}>
          <Icon size={17} aria-hidden="true" />
        </span>
        <SectionTitle title={`${title} (${items.length})`} subtitle={subtitle} />
      </div>
      {items.length ? <ul className="mt-4 divide-y divide-border">{items}</ul> : <p className="mt-4 text-sm text-muted-foreground">{empty}</p>}
    </Card>
  );
}

function AlertRow({ to, label, hint, value }) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
      <span className="shrink-0 text-sm font-semibold tabular-nums">{value}</span>
    </>
  );
  return <li>{to ? <Link to={to} className="flex items-center gap-3 py-2 hover:text-brand">{body}</Link> : <div className="flex items-center gap-3 py-2">{body}</div>}</li>;
}

function Movements() {
  const { state, productById } = useDemo();
  const [type, setType] = useState("");
  const types = [...new Set(state.movements.map((m) => m.type))];
  const list = state.movements.filter((m) => !type || m.type === type);
  return (
    <>
      <Segmented value={type} onChange={setType} options={[{ value: "", label: "Todos" }, ...types.map((t) => ({ value: t, label: t }))]} />
      <Card className="p-4 sm:p-5">
        <ul className="space-y-4">
          {list.map((m) => (
            <MovementRow key={m.id} mv={m} product={productById[m.productId]} />
          ))}
        </ul>
      </Card>
      <p className="text-xs text-muted-foreground">Cada movimiento queda con responsable, fecha y documento. Nada se borra: un error se corrige con un movimiento inverso.</p>
    </>
  );
}

// Resultado de buscar una unidad: cada una abre su perfil
function UnitResults({ hits }) {
  const shown = hits.slice(0, 12);
  return (
    <section aria-label="Unidades encontradas" className="rounded-2xl border border-brand/30 bg-brand-muted/40 p-4">
      <h2 className="font-sans text-sm font-semibold">
        {hits.length === 1 ? "1 unidad encontrada" : `${hits.length} unidades encontradas`}
        <span className="font-normal text-muted-foreground"> · toca una para ver su perfil</span>
      </h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map(({ p, lot, u }) => (
          <li key={u.id}>
            <UnitButton uid={u.id} className="flex w-full flex-col items-start gap-1 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left hover:border-brand">
              <span className="flex w-full items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold">{u.id}</span>
                <UnitStatus unit={u} />
              </span>
              <span className="w-full truncate text-sm font-medium">{p.name}</span>
              <span className="text-xs text-muted-foreground">
                {u.place ? <>En <span className="code">{u.place}</span></> : "Fuera del local"} · grupo {lot.id} · entró {fmtDate(lot.date)}
                {u.serial && <> · serie <span className="code">{u.serial}</span></>}
              </span>
            </UnitButton>
          </li>
        ))}
      </ul>
      {hits.length > shown.length && <p className="mt-2 text-xs text-muted-foreground">Y {hits.length - shown.length} más. Escribe el código completo para ir directo a una.</p>}
    </section>
  );
}
