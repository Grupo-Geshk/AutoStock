import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, CircleDot, Clock, FilePlus2, History as HistoryIcon, Minus, X, XCircle } from "lucide-react";
import { useDemo } from "@/store/DemoStore";
import { buildHistory } from "@/lib/history";
import { money } from "@/lib/format";
import { Card, EmptyState, SearchInput, Segmented } from "@/components/ui/kit";
import { modalStyles } from "@/components/ui/modalStyles";

const AREAS = ["Compras", "Ventas", "Taller", "Bodega", "Devoluciones", "Caja", "Catálogo", "Usuarios"];
const RANGES = [
  { value: "", label: "Todo el tiempo" },
  { value: "1", label: "Hoy" },
  { value: "7", label: "Últimos 7 días" },
  { value: "30", label: "Últimos 30 días" },
];
const TONES = {
  creado: [FilePlus2, "bg-brand-muted text-brand"],
  bien: [CheckCircle2, "bg-emerald-50 text-emerald-700"],
  avance: [CircleDot, "bg-blue-50 text-blue-700"],
  espera: [Clock, "bg-amber-50 text-amber-700"],
  mal: [XCircle, "bg-destructive/10 text-destructive"],
  neutro: [Minus, "bg-muted text-muted-foreground"],
};
const PAGE = 80;

const dayKey = (t) => new Date(t).toDateString();
const dayLabel = (t) => {
  const today = new Date();
  const yesterday = new Date(today.getTime() - 864e5);
  if (dayKey(t) === today.toDateString()) return "Hoy";
  if (dayKey(t) === yesterday.toDateString()) return "Ayer";
  const text = new Date(t).toLocaleDateString("es-PA", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return text[0].toUpperCase() + text.slice(1);
};
const hourOf = (t) => new Date(t).toLocaleTimeString("es-PA", { hour: "2-digit", minute: "2-digit", hour12: false });

function Event({ e, onRef }) {
  const [Icon, tint] = TONES[e.tone] || TONES.neutro;
  return (
    <li className="flex items-start gap-3 px-4 py-3 sm:gap-4 sm:px-5">
      <span className="w-11 shrink-0 pt-1 text-xs text-muted-foreground tabular-nums">{hourOf(e.at)}</span>
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${tint}`} aria-hidden="true">
        <Icon size={15} />
      </span>
      <span className="min-w-0 flex-1">
        <Link to={e.to} className="block text-sm font-medium text-foreground underline-offset-4 hover:text-brand hover:underline">{e.verb}</Link>
        <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">{e.subject}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>{e.area}</span>
          {e.by && <span>· {e.by}</span>}
          {e.ref && (
            <>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={() => onRef(e.ref)} title={`Ver toda la historia de ${e.ref}`} className="code rounded font-semibold text-foreground underline decoration-border underline-offset-2 hover:text-brand hover:decoration-brand">
                {e.ref}
              </button>
            </>
          )}
        </span>
      </span>
      {e.amount != null && <span className="shrink-0 pt-0.5 text-sm font-semibold tabular-nums">{money(e.amount)}</span>}
    </li>
  );
}

export default function History() {
  const { state } = useDemo();
  const [params, setParams] = useSearchParams();
  const [limit, setLimit] = useState(PAGE);
  const q = params.get("q") || "";
  const area = params.get("area") || "";
  const range = params.get("rango") || "";
  const person = params.get("persona") || "";
  const setP = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    setParams(next, { replace: true });
    setLimit(PAGE);
  };

  const all = useMemo(() => buildHistory(state), [state]);
  const people = useMemo(() => [...new Set(all.map((e) => e.by).filter(Boolean))].sort(), [all]);

  const base = useMemo(() => {
    const k = q.trim().toLowerCase();
    const since = range === "1" ? new Date().setHours(0, 0, 0, 0) : range ? Date.now() - +range * 864e5 : 0;
    return all.filter((e) => e.at >= since && (!person || e.by === person) && (!k || [e.verb, e.subject, e.ref, e.by, e.area].join(" ").toLowerCase().includes(k)));
  }, [all, q, range, person]);

  const list = area ? base.filter((e) => e.area === area) : base;
  const shown = list.slice(0, limit);
  const days = [];
  for (const e of shown) {
    const last = days[days.length - 1];
    if (last && dayKey(last.at) === dayKey(e.at)) last.items.push(e);
    else days.push({ at: e.at, items: [e] });
  }
  const filtered = q || area || range || person;

  return (
    <div className="space-y-5">
      <Segmented
        value={area}
        onChange={(v) => setP("area", v)}
        options={[
          { value: "", label: "Todo", count: base.length },
          ...AREAS.map((a) => ({ value: a, label: a, count: base.filter((e) => e.area === a).length })),
        ]}
      />

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <SearchInput value={q} onChange={(v) => setP("q", v)} placeholder="Documento, pieza, cliente o proveedor" />
        <select className={`${modalStyles.input} sm:w-48`} value={range} onChange={(e) => setP("rango", e.target.value)} aria-label="Período">
          {RANGES.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
        <select className={`${modalStyles.input} sm:w-52`} value={person} onChange={(e) => setP("persona", e.target.value)} aria-label="Persona">
          <option value="">Todas las personas</option>
          {people.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground" aria-live="polite">
        <span><span className="font-semibold text-foreground tabular-nums">{list.length}</span> {list.length === 1 ? "registro" : "registros"}</span>
        {filtered && (
          <button type="button" onClick={() => { setParams({}, { replace: true }); setLimit(PAGE); }} className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:text-foreground hover:underline">
            <X size={14} aria-hidden="true" /> Limpiar filtros
          </button>
        )}
      </div>

      {days.length === 0 ? (
        <EmptyState icon={HistoryIcon} title="No hay registros con esos filtros" text="Cambia el período, el área o la búsqueda." />
      ) : (
        days.map((d) => (
          <section key={d.at} aria-label={dayLabel(d.at)}>
            <h2 className="mb-2 font-sans text-sm font-semibold">{dayLabel(d.at)}</h2>
            <Card className="overflow-hidden">
              <ul className="divide-y divide-border">
                {d.items.map((e) => (
                  <Event key={e.key} e={e} onRef={(ref) => setP("q", ref)} />
                ))}
              </ul>
            </Card>
          </section>
        ))
      )}

      {list.length > limit && (
        <div className="text-center">
          <button type="button" className={modalStyles.secondary} onClick={() => setLimit((n) => n + PAGE)}>
            Ver {Math.min(PAGE, list.length - limit)} más
          </button>
        </div>
      )}
    </div>
  );
}
