// Aprobaciones: bandeja a la izquierda y, a la derecha, el reporte de lo que se
// está aprobando. Cada solicitud explica qué es, de dónde sale, qué cambia si se
// aprueba y qué pasa si se rechaza. Rechazar exige motivo; nadie aprueba lo suyo.
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ShoppingCart, Receipt, Wrench, ClipboardCheck, Truck, ShieldQuestion, Check, X, CheckCheck, Tag, Undo2, ClipboardList,
  ArrowLeft, ArrowRight, ExternalLink, Lock, TriangleAlert, Link2, Car, TrendingUp, TrendingDown, Wallet, Landmark,
} from "lucide-react";
import { METHODS } from "@/lib/cash";
import { useDemo, buildApprovals, availableTaller, priceCheck, needsPriceApproval, creditAmount, COUNT_CAUSES, packLabel } from "@/store/DemoStore";
import { money, fmtDateTime, fmtDate } from "@/lib/format";
import { Segmented, EmptyState, ZonePill, Pill } from "@/components/ui/kit";
import { modalStyles } from "@/components/ui/modalStyles";
import { useRole } from "@/lib/role";

import { codeOf } from "@/lib/catalog";
import { compatDetail } from "@/components/catalog/CompatFields";
const KINDS = {
  conteo: { label: "Conteo", plural: "Conteos", Icon: ClipboardList, source: "/app/inventario?tab=conteos", sourceLabel: "Abrir en Conteos" },
  ajuste: { label: "Ajuste", plural: "Ajustes", Icon: ClipboardCheck, source: "/app/inventario?tab=conteos", sourceLabel: "Abrir en Conteos y ajustes" },
  compra: { label: "Compra", plural: "Compras", Icon: ShoppingCart, source: "/app/compras", sourceLabel: "Abrir en Compras" },
  gasto: { label: "Gasto", plural: "Gastos", Icon: Receipt, source: "/app/caja?tab=gastos", sourceLabel: "Abrir en Caja y gastos" },
  caja: { label: "Cierre de caja", plural: "Cierres de caja", Icon: Wallet, source: "/app/caja?tab=cierres", sourceLabel: "Abrir en Cierres de caja" },
  deposito: { label: "Depósito", plural: "Depósitos", Icon: Landmark, source: "/app/caja", sourceLabel: "Abrir en Caja" },
  taller: { label: "Taller", plural: "Taller", Icon: Wrench, source: "/app/taller", sourceLabel: "Abrir en Solicitudes del Taller" },
  precio: { label: "Precio", plural: "Precios", Icon: Tag, source: "/app/ventas", sourceLabel: "Abrir en Ventas" },
  nota: { label: "Nota de crédito", plural: "Notas de crédito", Icon: Undo2, source: "/app/devoluciones", sourceLabel: "Abrir en Devoluciones" },
  pedido: { label: "Pedido especial", plural: "Pedidos especiales", Icon: Truck, source: "/app/ventas?tab=pedidos", sourceLabel: "Abrir en Pedidos especiales" },
  compat: { label: "Compatibilidad", plural: "Compatibilidades", Icon: ShieldQuestion, source: "/app/catalogo", sourceLabel: "Abrir en el Catálogo" },
};

const TALLER_LIMIT = 100;
const keyOf = (a) => `${a.kind}:${a.id}`;

function ago(iso) {
  if (!iso) return "";
  const h = (Date.now() - new Date(iso)) / 36e5;
  if (h < 1) return "hace minutos";
  if (h < 24) return `hace ${Math.floor(h)} h`;
  const d = Math.floor(h / 24);
  return `hace ${d} ${d === 1 ? "día" : "días"}`;
}

// Señales que el aprobador debe ver antes de abrir la solicitud
function flagsOf(a, productById) {
  const f = [...(a.flags || [])];
  if (a.kind === "ajuste" && /sin documento/i.test(a.ref.reason)) f.push("Sin documento");
  if (a.kind === "precio" && needsPriceApproval(a.ref.lines, productById).some((l) => l.price < l.cost)) f.push("Bajo costo");
  if (a.kind === "taller" && a.ref.orderCostBefore + a.ref.qty * a.ref.unitCost > TALLER_LIMIT) f.push("Supera B/.100");
  if (a.kind === "pedido") f.push(`Anticipo ${Math.round((a.ref.deposit / a.ref.price) * 100)} %`);
  return f;
}

export default function Approvals() {
  const { state, dispatch, productById } = useDemo();
  const { user } = useRole();
  const [params, setParams] = useSearchParams();
  const [kind, setKind] = useState("");
  const [last, setLast] = useState(null);

  // Lo que más lleva esperando va primero
  const all = useMemo(
    () => buildApprovals(state, productById).sort((a, b) => (a.date && b.date ? new Date(a.date) - new Date(b.date) : a.date ? -1 : b.date ? 1 : 0)),
    [state, productById],
  );
  const list = all.filter((a) => !kind || a.kind === kind);
  const selKey = params.get("item");
  const selected = all.find((a) => keyOf(a) === selKey);
  const select = (a) => {
    const next = new URLSearchParams(params);
    a ? next.set("item", keyOf(a)) : next.delete("item");
    setParams(next, { replace: !a });
    // En pantallas angostas el reporte reemplaza la bandeja: se empieza arriba
    if (window.innerWidth < 1024) window.scrollTo({ top: 0 });
  };

  const total = all.reduce((t, a) => t + (a.amount || 0), 0);
  const mine = all.filter((a) => a.by === user).length;
  const kinds = Object.entries(KINDS).filter(([k]) => all.some((a) => a.kind === k));

  const decide = (a, approve, note) => {
    dispatch({ type: "decide", kind: a.kind, id: a.id, approve, note, by: user, title: a.title, amount: a.amount });
    setLast({ title: a.title, approve });
    const rest = list.filter((x) => keyOf(x) !== keyOf(a));
    const i = list.findIndex((x) => keyOf(x) === keyOf(a));
    select(rest[Math.min(i, rest.length - 1)] || null);
  };

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <p className="max-w-3xl text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">
            {all.length} {all.length === 1 ? "solicitud espera" : "solicitudes esperan"} tu decisión
          </span>
          {total > 0 && <> por {money(total)}</>}
          {mine > 0 && <> · {mine} {mine === 1 ? "la pediste tú" : "las pediste tú"}</>}. Abre cada una para ver el reporte
          completo antes de decidir.
        </p>
        {kinds.length > 1 && (
          <div className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <Segmented
            value={kind}
            onChange={setKind}
            options={[{ value: "", label: "Todo", count: all.length }, ...kinds.map(([k, v]) => ({ value: k, label: v.plural, count: all.filter((a) => a.kind === k).length }))]}
          />
          </div>
        )}
      </div>

      {last && (
        <p role="status" className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm ${last.approve ? "bg-emerald-50 text-emerald-800" : "bg-destructive/5 text-destructive"}`}>
          {last.approve ? <Check size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />}
          <span>
            <strong>{last.approve ? "Aprobaste" : "Rechazaste"}:</strong> {last.title}. Quedó registrado con tu nombre y la hora.
          </span>
          <button type="button" onClick={() => setLast(null)} className="ml-auto grid h-7 w-7 place-items-center rounded-full hover:bg-black/5" aria-label="Cerrar aviso">
            <X size={14} />
          </button>
        </p>
      )}

      {all.length === 0 ? (
        <EmptyState icon={CheckCheck} title="Bandeja al día" text="No hay solicitudes pendientes. Las decisiones quedan en el historial de abajo." />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(19rem,25rem)_1fr]">
          <Queue list={list} selKey={selected ? keyOf(selected) : null} onSelect={select} user={user} productById={productById} hidden={!!selected} />
          {selected ? (
            <Report key={keyOf(selected)} a={selected} user={user} onDecide={decide} onBack={() => select(null)} />
          ) : (
            <div className="hidden min-h-80 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border p-8 text-center lg:flex">
              <ArrowLeft size={20} className="text-muted-foreground" aria-hidden="true" />
              <p className="font-semibold">Elige una solicitud</p>
              <p className="max-w-xs text-sm text-muted-foreground">Verás qué se está aprobando, de dónde sale y qué cambia en el sistema al decidir.</p>
            </div>
          )}
        </div>
      )}

      <History decisions={state.decisions || []} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bandeja
// ---------------------------------------------------------------------------
function Queue({ list, selKey, onSelect, user, productById, hidden }) {
  return (
    <nav aria-label="Solicitudes por decidir" className={`overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:sticky lg:top-20 ${hidden ? "hidden lg:block" : ""}`}>
      <ul className="max-h-[calc(100dvh-12rem)] divide-y divide-border overflow-y-auto">
        {list.map((a) => {
          const { Icon, label } = KINDS[a.kind];
          const on = keyOf(a) === selKey;
          const flags = flagsOf(a, productById);
          return (
            <li key={keyOf(a)}>
              <button
                type="button"
                onClick={() => onSelect(a)}
                aria-current={on ? "true" : undefined}
                className={`relative flex w-full gap-3 px-4 py-3.5 text-left transition-colors duration-150 ${on ? "bg-brand-muted/70" : "hover:bg-muted/50"}`}
              >
                <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${on ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground"}`}>
                  <Icon size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 text-sm font-semibold text-foreground">{a.title}</span>
                    {a.amount != null && <span className="shrink-0 font-display text-sm font-bold tabular-nums">{money(a.amount)}</span>}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {label} · {a.by}
                    {a.date && ` · ${ago(a.date)}`}
                  </span>
                  {(flags.length > 0 || a.by === user) && (
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {a.by === user && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                          <Lock size={10} aria-hidden="true" /> Tuya
                        </span>
                      )}
                      {flags.map((f) => (
                        <span key={f} className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/25">
                          {f}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Nada pendiente en esta categoría.</li>}
      </ul>
    </nav>
  );
}

// ---------------------------------------------------------------------------
// Reporte de la solicitud
// ---------------------------------------------------------------------------
function Report({ a, user, onDecide, onBack }) {
  const { state, productById } = useDemo();
  const k = KINDS[a.kind];
  const own = a.by === user;
  const [note, setNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const body = BODIES[a.kind]?.(a, state, productById) || {};
  const titleId = `reporte-${a.kind}-${a.id}`.replace(/[^a-z0-9-]/gi, "-");
  const trail = [...(body.trail || [{ label: `Solicitó ${a.by}`, at: a.date }]), { label: "Espera tu decisión", at: null, now: true }];

  return (
    <article aria-labelledby={titleId} className="animate-fade overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <header className="px-5 pt-5 pb-5 sm:px-7 sm:pt-6">
        <button type="button" onClick={onBack} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground lg:hidden">
          <ArrowLeft size={15} aria-hidden="true" /> Volver a la bandeja
        </button>
        <div className="flex flex-wrap items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-muted text-brand">
            <k.Icon size={22} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-display text-[1.375rem] font-bold leading-tight tracking-tight text-balance">
              {a.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {k.label} · solicitó <span className="font-medium text-foreground">{a.by}</span>
              {a.date && <> · {ago(a.date)}</>}
            </p>
          </div>
          {a.amount != null && (
            <div className="w-full border-t border-border pt-3 sm:w-auto sm:border-0 sm:pt-0 sm:text-right">
              <span className="block text-xs text-muted-foreground">{body.amountLabel || "Monto"}</span>
              <span className="font-display text-[1.75rem] font-bold leading-none tracking-tight tabular-nums">{money(a.amount)}</span>
            </div>
          )}
        </div>

        {body.summary && <p className="mt-4 max-w-[68ch] text-[15px] leading-relaxed text-foreground/90">{body.summary}</p>}

        {body.alert && (
          <p className="mt-4 flex items-start gap-2.5 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-950 ring-1 ring-inset ring-amber-500/25">
            <TriangleAlert size={17} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
            <span>{body.alert}</span>
          </p>
        )}

        <Trail steps={trail} />
      </header>

      <div className="space-y-7 border-t border-border px-5 py-6 sm:px-7">
        {body.facts && <Sheet facts={body.facts.filter(Boolean)} />}
        {body.content}
        <Outcomes approve={body.onApprove} reject={body.onReject} />
        <Link to={k.source} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand underline-offset-4 hover:underline">
          <ExternalLink size={14} aria-hidden="true" /> {k.sourceLabel}
        </Link>
      </div>

      <footer className="border-t border-border bg-muted/30 px-5 py-4 sm:px-7">
        <label htmlFor={`${titleId}-nota`} className={modalStyles.label}>
          {rejecting ? "Motivo del rechazo (obligatorio)" : "Comentario (opcional)"}
        </label>
        <textarea
          id={`${titleId}-nota`}
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={rejecting ? "Explica por qué, para que quien lo pidió sepa qué corregir" : "Queda guardado junto a la decisión"}
          className={`${modalStyles.input} mt-1.5 h-auto resize-y py-2 ${rejecting && note.trim().length < 5 ? "border-amber-500" : ""}`}
        />
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          {body.blockApprove && (
            <span className="mr-auto inline-flex items-center gap-1.5 text-sm text-amber-800">
              <Lock size={14} aria-hidden="true" /> {body.blockApprove}
            </span>
          )}
          {own && !body.blockApprove && (
            <span className="mr-auto text-sm text-muted-foreground">La pediste tú. Tu decisión queda en el historial.</span>
          )}
          {rejecting ? (
            <>
              <button type="button" className={modalStyles.secondary} onClick={() => setRejecting(false)}>
                Volver
              </button>
              <button type="button" className={modalStyles.danger} disabled={note.trim().length < 5} onClick={() => onDecide(a, false, note.trim())}>
                <X size={16} /> Confirmar rechazo
              </button>
            </>
          ) : (
            <>
              <button type="button" className={modalStyles.secondary} onClick={() => setRejecting(true)}>
                <X size={16} /> Rechazar…
              </button>
              <button type="button" className={modalStyles.primary} disabled={!!body.blockApprove} title={body.blockApprove} onClick={() => onDecide(a, true, note.trim())}>
                <Check size={16} /> {body.approveLabel || "Aprobar"}
              </button>
            </>
          )}
        </div>
      </footer>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Piezas del reporte
// ---------------------------------------------------------------------------

// Recorrido de la solicitud: de dónde viene y dónde está ahora
function Trail({ steps }) {
  return (
    <ol aria-label="Recorrido de la solicitud" className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-2 text-xs">
      {steps.map((s, i) => (
        <li key={i} className="flex items-center gap-2">
          {i > 0 && <span className="h-px w-5 bg-border" aria-hidden="true" />}
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ${s.now ? "bg-amber-50 font-semibold text-amber-900 ring-1 ring-inset ring-amber-500/30" : "bg-muted text-muted-foreground"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${s.now ? "bg-amber-500" : "bg-muted-foreground/50"}`} aria-hidden="true" />
            {s.label}
            {s.at && <span className="tabular-nums">· {fmtDateTime(s.at)}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

// Ficha de datos: celdas separadas por líneas finas, como un documento
const SPAN2 = { 1: "col-span-1", 2: "col-span-2" };
const SPAN3 = { 1: "sm:col-span-1", 2: "sm:col-span-2", 3: "sm:col-span-3" };
function Sheet({ facts }) {
  const n = facts.length;
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
      {facts.map(([label, value, wide], i) => {
        const last = i === n - 1;
        const cls = wide ? "col-span-2 sm:col-span-3" : last ? `${SPAN2[2 - ((n - 1) % 2)]} ${SPAN3[3 - ((n - 1) % 3)]}` : "";
        return (
          <div key={label} className={`min-w-0 bg-card px-4 py-3 ${cls}`}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-sm font-medium text-foreground">{value ?? "—"}</dd>
          </div>
        );
      })}
    </dl>
  );
}

function Block({ title, aside, children }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

// Número con su etiqueta, para comparar antes y después
function Figure({ label, value, strong, tone = "" }) {
  return (
    <span className="flex flex-col items-center">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span className={`font-display tabular-nums leading-none ${strong ? "text-2xl font-bold" : "text-xl font-semibold text-foreground/70"} ${tone}`}>{value}</span>
    </span>
  );
}

function Delta({ d, unit }) {
  return (
    <span className={`inline-flex min-w-14 items-center justify-center rounded-lg px-2.5 py-1.5 font-display text-lg font-bold tabular-nums ${d < 0 ? "bg-destructive/10 text-destructive" : "bg-emerald-50 text-emerald-700"}`}>
      {signed(d)}
      {unit && <span className="ml-1 text-xs font-semibold">{unit}</span>}
    </span>
  );
}

// Barra con un límite marcado: acumulado del Taller, anticipo de un pedido
function Meter({ parts, limit, limitLabel, max, total }) {
  const pct = (v) => `${Math.min(100, (v / max) * 100)}%`;
  let left = 0;
  return (
    <div className="pt-6">
      <div className="relative h-3.5 rounded-full bg-muted">
        {parts.map((p, i) => {
          const el = <span key={i} className={`absolute inset-y-0 ${i === 0 ? "rounded-l-full" : ""} ${p.cls}`} style={{ left: pct(left), width: pct(p.value) }} />;
          left += p.value;
          return el;
        })}
        <span className="absolute -top-6 flex -translate-x-1/2 flex-col items-center" style={{ left: pct(limit) }}>
          <span className="whitespace-nowrap rounded bg-foreground px-1.5 py-0.5 text-[10px] font-semibold text-background">{limitLabel}</span>
        </span>
        <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded bg-foreground" style={{ left: pct(limit) }} aria-hidden="true" />
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        {parts.map((p) => (
          <li key={p.label} className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-sm ${p.cls}`} aria-hidden="true" />
            {p.label}: <strong className="tabular-nums text-foreground">{p.text}</strong>
          </li>
        ))}
        {total && <li className="font-semibold text-foreground sm:ml-auto">{total}</li>}
      </ul>
    </div>
  );
}

// Stock de un repuesto con lo que llega: disponible, lo que entra y el mínimo
function StockGauge({ now, add, min }) {
  const max = Math.max(now + add, min * 1.6, 1);
  const pct = (v) => `${(v / max) * 100}%`;
  return (
    <span className="block w-36">
      <span className="relative block h-2 rounded-full bg-muted">
        <span className={`absolute inset-y-0 left-0 rounded-l-full ${now < min ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: pct(now) }} />
        <span className="absolute inset-y-0 rounded-r-full bg-brand/60" style={{ left: pct(now), width: pct(add) }} />
        <span className="absolute -inset-y-1 w-px bg-foreground/60" style={{ left: pct(min) }} aria-hidden="true" />
      </span>
      <span className="mt-1 block text-[11px] text-muted-foreground tabular-nums">
        {now} → <strong className="text-foreground">{now + add}</strong> · mín. {min}
      </span>
    </span>
  );
}

function Outcomes({ approve, reject }) {
  if (!approve && !reject) return null;
  return (
    <section aria-label="Qué pasa al decidir" className="grid overflow-hidden rounded-xl border border-border sm:grid-cols-2">
      <div className="p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-100 text-emerald-700">
            <Check size={13} aria-hidden="true" />
          </span>
          Si apruebas
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{approve}</p>
      </div>
      <div className="border-t border-border bg-muted/30 p-4 sm:border-t-0 sm:border-l">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-muted text-muted-foreground">
            <X size={13} aria-hidden="true" />
          </span>
          Si rechazas
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{reject}</p>
      </div>
    </section>
  );
}

// Tabla compacta del reporte
function RTable({ caption, head, rows, foot }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[34rem] text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
            {head.map((h, i) => (
              <th key={i} scope="col" className={`px-3.5 py-2.5 font-semibold whitespace-nowrap ${h.right ? "text-right" : ""}`}>
                {h.label ?? h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{rows}</tbody>
        {foot && <tfoot className="border-t border-border bg-muted/30 font-semibold">{foot}</tfoot>}
      </table>
    </div>
  );
}
const C = ({ children, right, className = "", ...p }) => (
  <td className={`px-3.5 py-3 align-middle ${right ? "text-right tabular-nums" : ""} ${className}`} {...p}>
    {children}
  </td>
);
const signed = (d) => (d > 0 ? `+${d}` : String(d).replace("-", "−"));
const zoneName = (z) => ({ A: "Principal", B: "Taller", C: "Cuarentena" })[z] || z;

// ---------------------------------------------------------------------------
// Qué muestra cada tipo de solicitud
// ---------------------------------------------------------------------------
const BODIES = {
  conteo(a, state, productById) {
    const { adjs, count } = a.ref;
    const lines = count?.lines || [];
    const pendingIds = new Set(adjs.map((x) => x.productId));
    const unknown = adjs.filter((x) => x.cause === "sin_identificar").length;
    const resolved = lines.filter((l) => l.diff && !pendingIds.has(l.productId));
    return {
      amountLabel: "Valor al costo",
      summary: `${count?.by || a.by} contó el estante ${count?.shelf || ""} y encontró ${adjs.length} ${adjs.length === 1 ? "diferencia que necesita" : "diferencias que necesitan"} ajuste. Apruebas o rechazas el paquete completo.`,
      alert: unknown ? `${unknown} ${unknown === 1 ? "diferencia no tiene" : "diferencias no tienen"} motivo identificado. Si las apruebas, quedan marcadas así en Movimientos. Considera pedir un reconteo antes.` : null,
      trail: count
        ? [
            { label: `${count.by} inició el conteo`, at: count.startedAt },
            { label: "Cerró y envió", at: count.closedAt },
          ]
        : null,
      facts: count && [
        ["Estante", <span key="e" className="inline-flex items-center gap-2"><span className="code font-semibold">{count.shelf}</span><ZonePill zone={count.zone} short /></span>],
        ["Modo", count.blind ? "A ciegas" : "Viendo el sistema"],
        ["Resultado", <span key="r"><strong className="tabular-nums">{count.summary.matched}</strong> de {count.summary.pieces} piezas coinciden</span>],
      ],
      content: (
        <>
          <Block title="Diferencias que se ajustan" aside={`${adjs.length} de ${lines.length || adjs.length} piezas`}>
            <ul className="space-y-3">
              {adjs.map((x) => {
                const p = productById[x.productId];
                const d = x.counted - x.system;
                const line = lines.find((l) => l.productId === x.productId);
                const now = p?.stock[x.zone] ?? x.system;
                const note = x.reason?.includes(":") ? x.reason.split(":").slice(1).join(":").trim() : "";
                return (
                  <li key={x.id} className="overflow-hidden rounded-xl border border-border">
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-4 p-4">
                      <div className="min-w-0 flex-1 basis-56">
                        <p className="font-semibold text-foreground">{p?.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          <span className="code">{x.code || line?.code}</span> · {p?.brand} · <span className="code">{codeOf(p)}</span>
                        </p>
                        <p className="mt-2.5 flex flex-wrap items-center gap-2 text-sm">
                          {x.cause === "sin_identificar" ? <Pill tone="amber">Sin motivo identificado</Pill> : <Pill tone="neutral">{COUNT_CAUSES[x.cause]?.label || "Ajuste"}</Pill>}
                          {note && <span className="text-muted-foreground">{note}</span>}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <Figure label="Sistema" value={line ? line.system : x.system} />
                        <ArrowRight size={16} className="text-muted-foreground" aria-hidden="true" />
                        <Figure label={line?.recount != null ? "Recontado" : "Contado"} value={line ? line.final : x.counted} strong />
                        <Delta d={d} />
                      </div>
                    </div>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-muted/30 px-4 py-2.5 text-sm">
                      <span className="text-muted-foreground">Al aprobar,</span>
                      <ZonePill zone={x.zone} short />
                      <span className="tabular-nums">
                        queda en <span className="text-muted-foreground line-through decoration-1">{now}</span> <strong>{Math.max(0, now + d)}</strong> u.
                      </span>
                      <span className="ml-auto text-muted-foreground tabular-nums">
                        {money(Math.abs(d) * (p?.cost || 0))} al costo · <span className="code">{x.id}</span>
                      </span>
                    </p>
                  </li>
                );
              })}
            </ul>
          </Block>

          {resolved.length > 0 && (
            <Block title="Ya resuelto en el conteo" aside="No necesita aprobación">
              <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                {resolved.map((l, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                    <span className="code w-16 text-xs text-muted-foreground">{l.code}</span>
                    <span className="min-w-0 flex-1 truncate">{productById[l.productId]?.name}</span>
                    <span className="text-muted-foreground">{COUNT_CAUSES[l.cause]?.label}</span>
                    <span className="w-8 text-right font-semibold tabular-nums">{signed(l.diff)}</span>
                  </li>
                ))}
              </ul>
            </Block>
          )}

          {lines.length > 0 && (
            <details className="group rounded-xl border border-border">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                <ArrowRight size={14} className="text-muted-foreground transition-transform duration-200 group-open:rotate-90" aria-hidden="true" />
                Todas las piezas contadas
                <span className="font-normal text-muted-foreground">
                  · {lines.length} en total, {lines.filter((l) => !l.diff).length} coinciden
                </span>
              </summary>
              <ul className="divide-y divide-border border-t border-border text-sm">
                {lines.map((l, i) => (
                  <li key={i} className="flex items-center gap-3 px-4 py-2">
                    <span className="code w-16 shrink-0 text-xs text-muted-foreground">{l.code}</span>
                    <span className="min-w-0 flex-1 truncate">{productById[l.productId]?.name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {l.system} → <span className="font-semibold text-foreground">{l.final}</span>
                    </span>
                    {l.diff ? (
                      <span className={`w-10 text-right font-semibold tabular-nums ${l.diff < 0 ? "text-destructive" : "text-emerald-700"}`}>{signed(l.diff)}</span>
                    ) : (
                      <span className="flex w-10 justify-end">
                        <Check size={15} className="text-emerald-600" aria-label="Coincide" />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      ),
      approveLabel: `Aprobar ${adjs.length} ${adjs.length === 1 ? "ajuste" : "ajustes"}`,
      onApprove: "El inventario cambia como se muestra arriba. Cada ajuste queda en Movimientos con el número de conteo, quién lo pidió y quién lo aprobó.",
      onReject: "El inventario no cambia. Las diferencias quedan rechazadas en el conteo y lo indicado es recontar el estante.",
    };
  },

  ajuste(a, state, productById) {
    const x = a.ref;
    const p = productById[x.productId];
    const d = x.counted - x.system;
    const noDoc = /sin documento/i.test(x.reason);
    return {
      amountLabel: "Valor al costo",
      summary: noDoc
        ? `Entrada sin documento: se quieren sumar ${d} ${d === 1 ? "unidad" : "unidades"} de ${p?.name} a la zona ${zoneName(x.zone)}.`
        : `Ajuste de ${signed(d)} ${Math.abs(d) === 1 ? "unidad" : "unidades"} de ${p?.name} en la zona ${zoneName(x.zone)}.`,
      alert: noDoc ? "No hay orden de compra, devolución ni pedido que respalde esta entrada." : null,
      content: (
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-xl border border-border p-5">
          <div className="min-w-0 flex-1 basis-56">
            <p className="font-semibold">{p?.name}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {p?.brand} · <span className="code">{codeOf(p)}</span>
            </p>
            <p className="mt-2.5 text-sm text-muted-foreground">{x.reason}</p>
          </div>
          <div className="flex items-center gap-4">
            <ZonePill zone={x.zone} short />
            <Figure label="Hoy" value={x.system} />
            <ArrowRight size={16} className="text-muted-foreground" aria-hidden="true" />
            <Figure label="Queda" value={x.counted} strong />
            <Delta d={d} />
          </div>
        </div>
      ),
      onApprove: `La zona ${zoneName(x.zone)} queda con ${x.counted} unidades y se registra un movimiento "Ajuste" con tu aprobación.`,
      onReject: "El inventario no cambia. Quien lo pidió ve el motivo del rechazo.",
    };
  },

  compra(a, state, productById) {
    const po = a.ref;
    const sup = state.suppliers.find((s) => s.id === po.supplierId);
    const units = po.lines.reduce((t, l) => t + l.qty, 0);
    return {
      amountLabel: "Total de la orden",
      summary: `${po.requestedBy} pide comprar ${units} unidades de ${po.lines.length} ${po.lines.length === 1 ? "repuesto" : "repuestos"} a ${sup?.name || "un proveedor"}. Motivo: ${po.reason.toLowerCase()}.`,
      alert: po.urgent ? "Compra urgente: al aprobarla se recibe directo, sin pasar por enviada." : null,
      facts: [
        ["Proveedor", sup?.name],
        ["Tiempo de entrega", sup?.leadDays ? `${sup.leadDays} ${sup.leadDays === 1 ? "día" : "días"}` : "—"],
        ["Condiciones", sup?.terms || "—"],
      ],
      content: (
        <Block title="Lo que se compra" aside="Barra: disponible, lo que llega y el mínimo">
          <RTable
            caption="Lo que se compra"
            head={["Repuesto", "Stock con esta compra", { label: "Cant.", right: true }, { label: "Precio", right: true }, { label: "Subtotal", right: true }]}
            rows={po.lines.map((l) => {
              const p = productById[l.productId];
              const disp = p ? availableTaller(p) : 0;
              const change = p?.cost > 0 ? l.price / p.cost - 1 : 0;
              return (
                <tr key={l.productId}>
                  <C>
                    <span className="block font-medium">{p?.name}</span>
                    <span className="code text-xs text-muted-foreground">{codeOf(p)}</span>
                  </C>
                  <C>{p && <StockGauge now={disp} add={l.qty} min={p.min} />}</C>
                  <C right className="font-semibold">
                    {l.qty}
                    {l.pack && <span className="block text-[11px] font-normal text-muted-foreground">{packLabel(l.pack)}</span>}
                  </C>
                  <C right>
                    {money(l.price)}
                    {p && Math.abs(change) >= 0.01 && (
                      <span className={`mt-0.5 block text-[11px] font-semibold ${change > 0.1 ? "text-amber-700" : change > 0 ? "text-muted-foreground" : "text-emerald-700"}`}>
                        {change > 0 ? <TrendingUp size={11} className="-mt-0.5 mr-0.5 inline" aria-hidden="true" /> : <TrendingDown size={11} className="-mt-0.5 mr-0.5 inline" aria-hidden="true" />}
                        {change > 0 ? "+" : "−"}{Math.round(Math.abs(change) * 100)} % vs. {money(p.cost)}
                      </span>
                    )}
                  </C>
                  <C right>{money(l.qty * l.price)}</C>
                </tr>
              );
            })}
            foot={
              <tr>
                <C colSpan={4}>Total</C>
                <C right>{money(a.amount)}</C>
              </tr>
            }
          />
        </Block>
      ),
      approveLabel: "Aprobar la compra",
      onApprove: "La orden queda aprobada y se puede pedir al proveedor. Al recibirla se le asigna ubicación y cada pieza forma un grupo en la bodega.",
      onReject: "La orden no se envía. Quien la pidió ve el motivo para corregirla.",
    };
  },

  caja(a) {
    const s = a.ref;
    const total = METHODS.reduce((t, m) => t + (s.counted[m] - s.expected[m]), 0);
    return {
      amountLabel: total < 0 ? "Faltante" : "Sobrante",
      summary: `${s.closedBy} cerró la caja ${s.id} con una diferencia de ${money(Math.abs(total))}, mayor al límite de B/.5. Revisa la explicación y decide si se acepta.`,
      trail: [
        { label: `${s.openedBy} abrió con ${money(s.opening?.total ?? 0)}`, at: s.date },
        { label: `${s.closedBy} cerró`, at: s.closedAt },
      ],
      facts: [
        ["Explicación", s.note || "—"],
        ["Fondo que quedó", money(s.left ?? 0)],
        ["Para depositar", money(s.deposit ?? 0)],
      ],
      content: (
        <Block title="Esperado y contado por medio de pago">
          <ul className="divide-y divide-border rounded-xl border border-border text-sm">
            {METHODS.map((m) => {
              const d = +(s.counted[m] - s.expected[m]).toFixed(2);
              return (
                <li key={m} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <span className="min-w-0 flex-1 font-medium">{m}</span>
                  <span className="tabular-nums text-muted-foreground">{money(s.expected[m])} → {money(s.counted[m])}</span>
                  <span className={`w-24 text-right font-semibold tabular-nums ${d < 0 ? "text-destructive" : d > 0 ? "text-amber-700" : "text-emerald-700"}`}>{d === 0 ? "Cuadra" : `${d > 0 ? "+" : "−"}${money(Math.abs(d))}`}</span>
                </li>
              );
            })}
          </ul>
        </Block>
      ),
      approveLabel: "Aceptar la diferencia",
      onApprove: "El cierre queda revisado con tu nombre y la diferencia se registra como faltante o sobrante de caja.",
      onReject: "El cierre queda observado: quien cerró ve el motivo y se revisa con ella.",
    };
  },
  deposito(a) {
    const m = a.ref;
    return {
      amountLabel: "Retirado de caja",
      summary: `${m.by} sacó ${money(m.amount)} de la caja para depositar. Confírmalo cuando lo veas en la cuenta del banco.`,
      facts: [
        ["Banco y cuenta", m.reason || "—"],
        ["Boleta", m.ref || "Sin boleta todavía"],
        ["Retiro", fmtDateTime(m.date)],
      ],
      approveLabel: "Confirmar depósito",
      onApprove: "El retiro queda como depositado. Cuadra la caja con el banco.",
      onReject: "Queda como no depositado: el dinero salió de caja y no llegó al banco. Hay que aclararlo con quien lo retiró.",
    };
  },
  gasto(a) {
    const e = a.ref;
    const share = e.area === "Compartido" ? e.share : e.area === "Repuestos" ? 100 : 0;
    const rep = (e.amount * share) / 100;
    return {
      summary: `${e.requestedBy} pide pagar "${e.concept}".`,
      facts: [
        ["Categoría", e.category],
        ["Se carga a", e.area === "Compartido" ? "Repuestos y Taller" : e.area],
        ["Pedido", fmtDateTime(e.date)],
      ],
      content: e.area === "Compartido" && (
        <Block title="Cómo se reparte el gasto">
          <div className="flex h-3.5 overflow-hidden rounded-full bg-muted">
            {share > 0 && <span className="bg-brand" style={{ width: `${share}%` }} />}
            {share < 100 && <span className="bg-amber-500" style={{ width: `${100 - share}%` }} />}
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <li className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-brand" aria-hidden="true" /> Repuestos <strong className="tabular-nums">{money(rep)}</strong>
            </li>
            <li className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" aria-hidden="true" /> Taller <strong className="tabular-nums">{money(e.amount - rep)}</strong>
            </li>
          </ul>
        </Block>
      ),
      approveLabel: "Aprobar el gasto",
      onApprove: "Queda listo para pagar en Caja y gastos y cuenta en el resultado del área que corresponde.",
      onReject: "No se paga. Quien lo pidió ve el motivo.",
    };
  },

  taller(a, state, productById) {
    const r = a.ref;
    const p = productById[r.productId];
    const cost = r.qty * r.unitCost;
    const after = r.orderCostBefore + cost;
    return {
      amountLabel: "Costo de la pieza",
      summary: `El mecánico ${r.mechanic} pide ${r.qty} × ${p?.name} para la orden ${r.order}.`,
      alert: after > TALLER_LIMIT ? `Con esta pieza la orden acumula ${money(after)} en repuestos y pasa el límite de ${money(TALLER_LIMIT)}: por eso necesita tu aprobación.` : null,
      facts: [
        ["Orden", <span key="o" className="code font-semibold">{r.order}</span>],
        ["Vehículo", r.vehicle],
        ["Pieza", p?.name],
        ["Disponible", p ? `${availableTaller(p)} u.` : "—"],
        ["Costo unitario", money(r.unitCost)],
        ["Nota", r.note],
      ],
      content: (
        <Block title="Repuestos acumulados en la orden">
          <Meter
            max={Math.max(after, TALLER_LIMIT) * 1.12}
            limit={TALLER_LIMIT}
            limitLabel={`Límite ${money(TALLER_LIMIT)}`}
            total={`Total ${money(after)}${after > TALLER_LIMIT ? ` · pasa el límite por ${money(after - TALLER_LIMIT)}` : ""}`}
            parts={[
              { label: "Ya pedido", value: r.orderCostBefore, text: money(r.orderCostBefore), cls: "bg-brand/45" },
              { label: "Esta pieza", value: cost, text: money(cost), cls: after > TALLER_LIMIT ? "bg-amber-500" : "bg-brand" },
            ]}
          />
        </Block>
      ),
      onApprove: "Almacén puede reservar y entregar la pieza para esta orden.",
      onReject: "La pieza no se entrega. El mecánico ve el motivo.",
    };
  },

  precio(a, state, productById) {
    const s = a.ref;
    const out = needsPriceApproval(s.lines, productById);
    const client = state.clients.find((c) => c.id === s.clientId);
    return {
      amountLabel: "Total de la venta",
      summary: `${s.seller} cotizó a ${client?.name || "un cliente"} con precios fuera del límite permitido (15 % o B/.5).`,
      alert: out.some((l) => l.price < l.cost) ? "Hay piezas por debajo del costo: la venta deja pérdida en esas líneas." : null,
      content: (
        <Block title="Precios que se autorizan">
          <ul className="space-y-2">
            {out.map((l, i) => {
              const p = productById[l.productId];
              const chk = priceCheck(l, p);
              const margin = l.price ? ((l.price - l.cost) / l.price) * 100 : 0;
              const mTone = margin < 0 ? "bg-destructive/10 text-destructive" : margin < 20 ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700";
              return (
                <li key={i} className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-border p-4">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="font-semibold">{p?.name || l.name}</p>
                    <p className="text-xs text-muted-foreground">Costo {money(l.cost)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Figure label="Precio general" value={p ? money(p.price) : "—"} />
                    <ArrowRight size={16} className="text-muted-foreground" aria-hidden="true" />
                    <Figure label="Propuesto" value={money(l.price)} strong />
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    {p && <span className="font-semibold tabular-nums text-muted-foreground">{chk.diff < 0 ? "−" : "+"}{Math.round(chk.pct * 100)} %</span>}
                    <span className={`rounded-lg px-2 py-1 text-xs font-semibold tabular-nums ${mTone}`}>Margen {Math.round(margin)} %</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </Block>
      ),
      onApprove: "La cotización queda con estos precios y se puede cobrar.",
      onReject: "Las piezas vuelven a su precio general y quien cotizó ve el motivo.",
    };
  },

  nota(a, state, productById) {
    const r = a.ref;
    const p = productById[r.productId];
    const client = state.clients.find((c) => c.id === r.clientId);
    const sub = r.qty * r.price;
    return {
      amountLabel: "Crédito con ITBMS",
      summary: `${client?.name || "El cliente"} devolvió ${r.qty} × ${p?.name} de la venta ${r.saleId}. Se pide emitir una nota de crédito.`,
      trail: [
        { label: `Recibió ${r.by}`, at: r.date },
        r.inspectedBy && { label: `Inspeccionó ${r.inspectedBy}`, at: null },
        { label: `Pidió el crédito ${r.credit?.requestedBy || ""}`.trim(), at: null },
      ].filter(Boolean),
      facts: [
        ["Tipo", r.kind === "garantia" ? "Garantía" : "Devolución"],
        ["Cliente", client?.name],
        ["Verificación", r.verification ? { reintegrar: "Sirve: volvió al stock", baja: "No sirve: baja", garantia: "Garantía al proveedor" }[r.verification.outcome] : r.result ? (r.result === "apta" ? "Apta para volver a venta" : "Defectuosa") : "Pendiente (después de la nota)"],
        ["Lo que dijo el cliente", r.reason, true],
      ],
      content: (
        <Block title="Cálculo del crédito">
          <dl className="max-w-sm space-y-1.5 rounded-xl border border-border p-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{r.qty} × {money(r.price)}</dt>
              <dd className="tabular-nums">{money(sub)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">ITBMS 7 %</dt>
              <dd className="tabular-nums">{money(creditAmount(r) - sub)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-border pt-1.5 font-semibold">
              <dt>Nota de crédito</dt>
              <dd className="tabular-nums">{money(creditAmount(r))}</dd>
            </div>
          </dl>
          {r.credit?.reason && <p className="text-sm text-muted-foreground">Motivo del crédito: {r.credit.reason}</p>}
        </Block>
      ),
      onApprove: `Se emite la nota de crédito por ${money(creditAmount(r))} a nombre del cliente.`,
      onReject: "No se emite crédito. La devolución sigue su curso sin nota.",
    };
  },

  pedido(a, state) {
    const o = a.ref;
    const client = state.clients.find((c) => c.id === o.clientId);
    const sup = state.suppliers.find((s) => s.id === o.supplierId);
    const pct = Math.round((o.deposit / o.price) * 100);
    return {
      amountLabel: "Anticipo",
      summary: `${client?.name || "El cliente"} encargó "${o.description}" y dejó un anticipo de ${pct} %. La regla pide al menos 50 %.`,
      facts: [
        ["Cliente", client?.name],
        ["Proveedor", sup?.name],
        ["Llega", o.eta ? fmtDate(o.eta) : "—"],
      ],
      content: (
        <Block title="Anticipo contra el precio">
          <Meter
            max={o.price}
            limit={o.price / 2}
            limitLabel="Mínimo 50 %"
            parts={[
              { label: "Anticipo", value: o.deposit, text: `${money(o.deposit)} (${pct} %)`, cls: "bg-amber-500" },
              { label: "Saldo al entregar", value: o.price - o.deposit, text: money(o.price - o.deposit), cls: "bg-muted-foreground/25" },
            ]}
          />
        </Block>
      ),
      onApprove: "El pedido sigue con este anticipo y se hace la compra al proveedor.",
      onReject: "El pedido se cancela. Hay que devolver el anticipo al cliente.",
    };
  },

  compat(a) {
    const { product: p, compat: c } = a.ref;
    return {
      summary: `Se propone que ${p.name} sirve para ${c.make} ${c.model} ${c.years}. Revisa la evidencia antes de confirmar.`,
      ...(!c.source?.trim() && {
        alert: "No tiene fuente ni evidencia. Coincidir en medidas u OEM no basta para confirmarla.",
        blockApprove: "Sin evidencia no se puede confirmar.",
      }),
      content: (
        <Block title="Lo que se confirma">
          <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
            <div className="rounded-xl border border-border p-4">
              <p className="font-semibold">{p.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {p.brand} · <span className="code">{codeOf(p)}</span>
              </p>
            </div>
            <span className="mx-auto grid h-9 w-9 place-items-center rounded-full bg-brand-muted text-brand">
              <Link2 size={16} aria-hidden="true" />
            </span>
            <div className="rounded-xl border border-border p-4">
              <p className="flex items-center gap-1.5 font-semibold">
                <Car size={15} className="text-muted-foreground" aria-hidden="true" /> {c.make} {c.model}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {c.years} · {compatDetail(c)}
              </p>
            </div>
          </div>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Evidencia:</span>
            {c.source ? <Pill tone="neutral">{c.source}</Pill> : <Pill tone="amber">Sin evidencia</Pill>}
          </p>
        </Block>
      ),
      onApprove: "La compatibilidad queda confirmada y aparece en las búsquedas por vehículo.",
      onReject: "Queda marcada como incompatible. No se borra: el historial se conserva.",
    };
  },
};

// ---------------------------------------------------------------------------
// Historial de decisiones (se guarda: quién, cuándo, qué y por qué)
// ---------------------------------------------------------------------------
function History({ decisions }) {
  if (!decisions.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">Decisiones registradas</h2>
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {decisions.slice(0, 12).map((d) => {
          const k = KINDS[d.kind];
          return (
            <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${d.approve ? "bg-emerald-50 text-emerald-700" : "bg-destructive/10 text-destructive"}`}>
                {d.approve ? <Check size={14} aria-label="Aprobada" /> : <X size={14} aria-label="Rechazada" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{d.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {k?.label} · {d.approve ? "aprobó" : "rechazó"} {d.by} · {fmtDateTime(d.at)}
                  {d.note && <> · “{d.note}”</>}
                </span>
              </span>
              {d.amount != null && <span className="font-semibold tabular-nums">{money(d.amount)}</span>}
              <span className="code text-xs text-muted-foreground">{d.id}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
