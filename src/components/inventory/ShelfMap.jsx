// Bodega por ubicación: cada zona con sus estantes como bloques. Al tocar un
// estante se ve qué hay en él y se puede contar o filtrar la tabla por ese estante.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, List, X, CalendarClock, ChevronDown } from "lucide-react";
import { PlaceLots } from "./Lots";
import { useDemo, availableTaller, isLow, locationLabel, locationsOf, lotRows, shelfLastCount, shelfOf } from "@/store/DemoStore";
import { fmtDate } from "@/lib/format";
import { ZONES, Pill } from "@/components/ui/kit";
import { modalStyles } from "@/components/ui/modalStyles";
import { PLAN, activeCount } from "./Counting";

import { codeOf } from "@/lib/catalog";
const DAY = 864e5;

export default function ShelfMap({ list, zone: onlyZone, onCountShelf, onFilterShelf }) {
  const { state } = useDemo();
  const [open, setOpen] = useState(null);
  const [piece, setPiece] = useState(null);
  const counting = activeCount(state);
  const today = PLAN[new Date().getDay() - 1];
  const visible = useMemo(() => new Set(list.map((p) => p.id)), [list]);

  // Estantes armados con todo el inventario; los filtros solo marcan lo que coincide
  const zones = useMemo(() => {
    const map = {};
    for (const p of state.products)
      for (const l of locationsOf(p)) {
        const code = shelfOf(l.code);
        const s = (map[code] ??= { code, zone: l.zone, items: [], units: 0, low: 0, match: 0, last: null });
        s.items.push({ p, l });
        s.units += l.qty;
        if (l.zone !== "C" && isLow(p)) s.low++; // en Cuarentena no se vende: el mínimo no aplica
        if (visible.has(p.id)) s.match++;
      }
    for (const s of Object.values(map)) s.last = shelfLastCount(state, s.code);
    const shelves = Object.values(map).sort((a, b) => a.code.localeCompare(b.code));
    return Object.keys(ZONES).filter((z) => !onlyZone || z === onlyZone).map((z) => ({ zone: z, shelves: shelves.filter((s) => s.zone === z) })).filter((z) => z.shelves.length);
  }, [state, visible, onlyZone]);

  const filtered = visible.size < state.products.filter((p) => !onlyZone || p.stock[onlyZone] > 0).length;

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Toca un estante para ver qué tiene y una pieza para ver de qué compra viene. {filtered && "Los estantes sin piezas que cumplan los filtros se ven atenuados."}
      </p>
      {zones.map(({ zone, shelves }) => {
        const z = ZONES[zone];
        const sel = shelves.find((s) => s.code === open);
        return (
          <section key={zone} aria-labelledby={`zona-${zone}`} className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${z.dot}`} aria-hidden="true" />
              <h2 id={`zona-${zone}`} className="text-lg font-bold">Zona {z.name}</h2>
              <span className="text-sm text-muted-foreground">{z.hint}</span>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
              {shelves.map((s) => {
                const days = Math.floor((Date.now() - new Date(s.last)) / DAY);
                const isToday = today?.shelves.includes(s.code);
                const active = open === s.code;
                return (
                  <li key={s.code}>
                    <button
                      type="button"
                      onClick={() => setOpen(active ? null : s.code)}
                      aria-expanded={active}
                      aria-controls={`estante-${zone}`}
                      className={`pressable flex h-full w-full flex-col rounded-2xl border bg-card p-4 text-left shadow-sm transition-[border-color,opacity] duration-150 ${
                        active ? "border-brand ring-2 ring-brand/20" : "border-border hover:border-brand/40"
                      } ${filtered && !s.match ? "opacity-45" : ""}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="code text-base font-bold text-foreground">{s.code}</span>
                        {isToday && <span className="rounded-full bg-brand-muted px-2 text-[11px] font-semibold text-brand">Hoy</span>}
                      </span>
                      <span className="mt-0.5 text-xs text-muted-foreground">{locationLabel(s.code)}</span>
                      <span className="mt-2 text-sm">
                        <span className="font-semibold tabular-nums">{s.items.length}</span> {s.items.length === 1 ? "pieza" : "piezas"} ·{" "}
                        <span className="tabular-nums">{s.units}</span> u.
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        {!filtered && s.low > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                            {s.low} bajo mínimo
                          </span>
                        )}
                        {filtered && s.match > 0 && <span className="font-semibold text-brand">{s.match} coinciden</span>}
                      </span>
                      <span className={`mt-auto pt-2 text-[11px] ${days >= 7 ? "font-semibold text-amber-700" : "text-muted-foreground"}`}>
                        Contado hace {days === 0 ? "menos de un día" : `${days} ${days === 1 ? "día" : "días"}`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {sel && (
              <div id={`estante-${zone}`} key={sel.code} className="animate-fade rounded-2xl border border-brand/30 bg-card shadow-sm">
                <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold">
                      Estante <span className="code">{sel.code}</span> · {locationLabel(sel.code)}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {sel.items.length} piezas · {sel.units} unidades · último conteo {fmtDate(sel.last)}
                    </p>
                  </div>
                  <button type="button" className={`${modalStyles.secondary} h-9 px-3`} onClick={() => onFilterShelf(sel.code)}>
                    <List size={15} /> Ver en la tabla
                  </button>
                  <button
                    type="button"
                    className={`${modalStyles.primary} h-9 px-3`}
                    disabled={!!counting}
                    title={counting ? `Primero termina el conteo ${counting.id} (${counting.shelf})` : undefined}
                    onClick={() => onCountShelf(sel.code)}
                  >
                    <ClipboardList size={15} /> Contar este estante
                  </button>
                  <button type="button" onClick={() => setOpen(null)} className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Cerrar estante">
                    <X size={16} />
                  </button>
                </div>
                <ul className="divide-y divide-border">
                  {sel.items
                    .slice()
                    .sort((a, b) => a.l.code.localeCompare(b.l.code))
                    .map(({ p, l }) => {
                      const low = l.zone !== "C" && isLow(p);
                      const dim = filtered && !visible.has(p.id);
                      const key = `${l.code}-${p.id}`;
                      const groups = lotRows(p).filter((r) => r.code === l.code).length;
                      const expanded = piece === key;
                      return (
                        <li key={key} className={dim ? "opacity-45" : ""}>
                        <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 sm:px-5">
                          <span className="code w-16 shrink-0 text-xs text-muted-foreground">{l.code}</span>
                          <span className="min-w-0 flex-1">
                            <Link to={`/app/catalogo/${p.id}`} className="block truncate text-sm font-medium hover:text-brand">
                              {p.name}
                            </Link>
                            <span className="block truncate text-xs text-muted-foreground">
                              {p.brand} · <span className="code">{codeOf(p)}</span>
                            </span>
                          </span>
                          {low && <Pill tone={availableTaller(p) <= 0 ? "red" : "amber"}>{availableTaller(p) <= 0 ? "Sin stock" : "Bajo mínimo"}</Pill>}
                          <span className="w-20 shrink-0 text-right">
                            <span className="font-display text-lg font-bold tabular-nums">{l.qty}</span>{" "}
                            <span className="text-xs text-muted-foreground">u.</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setPiece(expanded ? null : key)}
                            aria-expanded={expanded}
                            className={`${modalStyles.secondary} h-9 px-3`}
                          >
                            {groups} {groups === 1 ? "grupo" : "grupos"}
                            <ChevronDown size={15} className={`transition-transform duration-150 ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
                            <span className="sr-only"> de {p.name}</span>
                          </button>
                        </div>
                        {expanded && (
                          <div className="animate-fade border-t border-border bg-muted/30 px-4 py-1 sm:px-5">
                            <PlaceLots p={p} code={l.code} />
                          </div>
                        )}
                        </li>
                      );
                    })}
                </ul>
              </div>
            )}
          </section>
        );
      })}
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CalendarClock size={13} aria-hidden="true" /> En ámbar: estantes que llevan 7 días o más sin contarse (el plan es contar cada uno una vez por semana).
      </p>
    </div>
  );
}
