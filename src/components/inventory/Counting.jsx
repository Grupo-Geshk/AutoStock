// Conteos por estante y entradas con origen.
// Reglas del documento: conteos parciales semanales por zonas; toda diferencia se
// investiga y el ajuste lo aprueba Administración (nadie aprueba lo suyo); nada
// entra al inventario sin documento, y si no lo hay, pasa por aprobación.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, Play, Eye, EyeOff, Plus, RotateCcw, ArrowLeft, Check, CalendarCheck, PackageCheck, Undo2, Truck, FilePlus2, Printer, ChevronRight } from "lucide-react";
import { useDemo, locationsOf, shelfOf, shelfLastCount, COUNT_CAUSES, openPurchasesFor, PLAN, defaultCodeFor, packLabel, allLots } from "@/store/DemoStore";
import { UnitLinks } from "@/components/inventory/Units";
import Combobox, { productOptions } from "@/components/ui/Combobox";
import { money, fmtDateTime } from "@/lib/format";
import { Card, SectionTitle, ZonePill, ZONES, RuleNote, StatusPill, Pill, Segmented, EmptyState, Table, Td } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { useRole } from "@/lib/role";

import { codeOf } from "@/lib/catalog";
export { PLAN };

export const activeCount = (state) => state.counts.find((c) => c.status === "en_curso");

// ---------------------------------------------------------------------------
// Pestaña Conteos y ajustes
// ---------------------------------------------------------------------------
export function Counts({ onStart }) {
  const { state, productById } = useDemo();
  const active = activeCount(state);
  const [closed, setClosed] = useState(null);

  if (active) return <CountSession count={active} onClosed={setClosed} />;

  const history = state.counts.filter((c) => c.status === "cerrado");
  return (
    <>
      {closed && (
        <RuleNote tone="brand">
          <Check size={14} className="-mt-0.5 mr-1.5 inline" aria-hidden="true" />
          <strong>Conteo {closed.id} cerrado.</strong> {closed.summary.matched} de {closed.summary.pieces} coinciden
          {closed.summary.results.length ? ` · ${closed.summary.results.join(" · ")}` : ""}.
          {closed.summary.results.some((r) => r.includes("por aprobar")) && (
            <>
              {" "}
              <Link to={`/app/aprobaciones?item=conteo:${closed.id}`} className="font-semibold underline underline-offset-2">Ver en Aprobaciones</Link>
            </>
          )}
        </RuleNote>
      )}

      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-muted text-brand">
          <ClipboardList size={24} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">Contar un estante</h2>
          <p className="text-sm text-muted-foreground">
            Eliges zona y estante, escribes lo que cuentas y el sistema compara. Las diferencias se explican y, si hace
            falta un ajuste, lo aprueba Administración.
          </p>
        </div>
        <button type="button" className={modalStyles.primary} onClick={onStart}>
          <Play size={16} /> Iniciar conteo
        </button>
      </Card>

      <CountPlan onStart={onStart} />

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Conteos anteriores</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay conteos cerrados.</p>
        ) : (
          <Table head={["Conteo", "Estante", "Contó", { label: "Piezas", className: "text-right" }, { label: "Diferencias", className: "text-right" }, "Resultado"]}>
            {history.map((c) => {
              const pending = state.adjustments.some((a) => a.countId === c.id && a.status === "pendiente");
              return (
                <tr key={c.id}>
                  <Td>
                    <div className="code font-semibold">{c.id}</div>
                    <div className="text-xs text-muted-foreground">{fmtDateTime(c.closedAt)}</div>
                  </Td>
                  <Td>
                    <span className="inline-flex items-center gap-2">
                      <span className="code font-semibold">{c.shelf}</span>
                      <ZonePill zone={c.zone} short />
                    </span>
                  </Td>
                  <Td>{c.by}</Td>
                  <Td className="text-right tabular-nums">{c.summary.pieces}</Td>
                  <Td className={`text-right font-semibold tabular-nums ${c.summary.diffs ? "text-amber-700" : "text-emerald-700"}`}>{c.summary.diffs}</Td>
                  <Td>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {pending ? (
                        <Link to={`/app/aprobaciones?item=conteo:${c.id}`} className="hover:opacity-80">
                          <Pill tone="amber">Ajustes por aprobar</Pill>
                        </Link>
                      ) : (
                        <Pill tone="green">Cerrado</Pill>
                      )}
                      <span className="text-xs text-muted-foreground">{c.summary.results.join(" · ") || "Todo coincide"}</span>
                    </div>
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Ajustes</h2>
        <Table head={["Ajuste", "Repuesto", "Zona", { label: "Sistema", className: "text-right" }, { label: "Queda en", className: "text-right" }, { label: "Diferencia", className: "text-right" }, "Estado"]}>
          {state.adjustments.map((a) => {
            const p = productById[a.productId];
            const d = a.counted - a.system;
            return (
              <tr key={a.id}>
                <Td>
                  <div className="code font-semibold">{a.id}</div>
                  <div className="text-xs text-muted-foreground">
                    {fmtDateTime(a.date)}
                    {a.countId && ` · ${a.countId}`}
                  </div>
                </Td>
                <Td>
                  <div className="font-medium">{p?.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {a.cause === "sin_identificar" && <span className="mr-1 font-semibold text-amber-700">Sin motivo identificado ·</span>}
                    {a.reason}
                  </div>
                </Td>
                <Td><ZonePill zone={a.zone} short /></Td>
                <Td className="text-right tabular-nums">{a.system}</Td>
                <Td className="text-right tabular-nums">{a.counted}</Td>
                <Td className={`text-right font-semibold tabular-nums ${d < 0 ? "text-destructive" : "text-emerald-700"}`}>{d > 0 ? `+${d}` : d}</Td>
                <Td>
                  {a.status === "pendiente" ? (
                    <Link to={a.countId ? `/app/aprobaciones?item=conteo:${a.countId}` : `/app/aprobaciones?item=ajuste:${a.id}`} className="hover:opacity-80">
                      <StatusPill status="pendiente" />
                    </Link>
                  ) : (
                    <Pill tone={a.status === "aprobado" ? "green" : "red"}>{a.status === "aprobado" ? "Ajustado" : "Rechazado"}</Pill>
                  )}
                </Td>
              </tr>
            );
          })}
        </Table>
      </section>
    </>
  );
}

function CountPlan({ onStart }) {
  const today = new Date().getDay(); // 1 = lunes
  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle title="Plan de conteo de esta semana" subtitle="Conteos parciales: cada día una parte de la bodega" />
      <ol className="mt-4 grid gap-2 sm:grid-cols-5">
        {PLAN.map((d, i) => {
          const done = i + 1 < today;
          const now = i + 1 === today;
          return (
            <li key={d.day} className={`rounded-xl border p-3 text-sm ${now ? "border-brand/40 bg-brand-muted/60" : "border-border"}`}>
              <div className="flex items-center justify-between">
                <span className="font-semibold">{d.day}</span>
                <ZonePill zone={d.zone} short />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                <span className="code">{d.shelves.length > 1 ? `${d.shelves[0]} a ${d.shelves[d.shelves.length - 1]}` : d.shelves[0]}</span> · {d.area}
              </p>
              {now ? (
                <button type="button" onClick={onStart} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
                  <Play size={12} aria-hidden="true" /> Hoy: contar
                </button>
              ) : (
                <p className={`mt-2 inline-flex items-center gap-1 text-xs font-medium ${done ? "text-emerald-700" : "text-muted-foreground"}`}>
                  {done && <CalendarCheck size={12} aria-hidden="true" />}
                  {done ? "Contado" : "Pendiente"}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Iniciar: zona y estante (sugiere los de hoy) y si el conteo es a ciegas
// ---------------------------------------------------------------------------
export function StartCountModal({ open, onClose, onStarted, initialShelf = "" }) {
  const { state, dispatch } = useDemo();
  const { user } = useRole();
  const todayPlan = PLAN[new Date().getDay() - 1];
  const [zone, setZone] = useState(initialShelf ? initialShelf[0] : todayPlan?.zone || "A");
  const [shelf, setShelf] = useState(initialShelf);
  const [blind, setBlind] = useState(true);

  // Estantes con lo que el sistema dice que hay en cada uno
  const shelves = useMemo(() => {
    const map = {};
    for (const p of state.products)
      for (const l of locationsOf(p)) {
        const s = shelfOf(l.code);
        map[s] ??= { shelf: s, zone: l.zone, pieces: 0, units: 0 };
        map[s].pieces++;
        map[s].units += l.qty;
      }
    for (const s of Object.values(map)) s.days = Math.floor((Date.now() - new Date(shelfLastCount(state, s.shelf))) / 864e5);
    return Object.values(map).sort((a, b) => a.shelf.localeCompare(b.shelf));
  }, [state]);
  const options = shelves.filter((s) => s.zone === zone);
  const current = options.find((s) => s.shelf === shelf) ? shelf : options.find((s) => todayPlan?.shelves.includes(s.shelf))?.shelf || options[0]?.shelf || "";
  const sel = options.find((s) => s.shelf === current);

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="Iniciar conteo"
      description="Toca la zona y luego el estante. Se cuenta un estante a la vez y queda registrado con tu nombre y la hora."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={!current}
            onClick={() => {
              dispatch({ type: "startCount", shelf: current, blind, by: user });
              onClose();
              onStarted?.();
            }}
          >
            <Play size={16} /> Contar {current || "estante"}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <fieldset>
          <legend className={modalStyles.label}>1. Zona</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {Object.entries(ZONES).map(([k, z]) => {
              const n = shelves.filter((s) => s.zone === k).length;
              const on = zone === k;
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setZone(k);
                    setShelf("");
                  }}
                  className={`pressable flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-colors duration-150 ${on ? `${z.soft} ${z.border}` : "border-border hover:border-foreground/20"}`}
                >
                  <span className={`h-3 w-3 shrink-0 rounded-full ${z.dot}`} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block font-bold">{z.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {n} {n === 1 ? "estante" : "estantes"}
                      {todayPlan?.zone === k && " · hoy toca aquí"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className={modalStyles.label}>2. Estante de la zona {ZONES[zone].name}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {options.map((s) => {
              const on = s.shelf === current;
              const today = todayPlan?.shelves.includes(s.shelf);
              return (
                <button
                  key={s.shelf}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setShelf(s.shelf)}
                  className={`pressable flex flex-col rounded-xl border-2 p-3 text-left transition-colors duration-150 ${on ? "border-brand bg-brand-muted/60" : "border-border hover:border-brand/40"}`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="code text-base font-bold">{s.shelf}</span>
                    {today && <span className="rounded-full bg-brand px-2 text-[11px] font-semibold text-brand-foreground">Hoy</span>}
                  </span>
                  <span className="mt-1 text-sm">
                    {s.pieces} {s.pieces === 1 ? "pieza" : "piezas"} · {s.units} u.
                  </span>
                  <span className={`text-xs ${s.days >= 7 ? "font-semibold text-amber-700" : "text-muted-foreground"}`}>
                    Contado hace {s.days === 0 ? "menos de un día" : `${s.days} ${s.days === 1 ? "día" : "días"}`}
                  </span>
                </button>
              );
            })}
          </div>
          {sel && (
            <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
              Vas a contar <span className="code font-semibold text-foreground">{sel.shelf}</span>: {sel.pieces} piezas distintas.
            </p>
          )}
        </fieldset>

        <label className="flex items-start gap-3 rounded-xl border border-border p-3">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--brand)]" checked={blind} onChange={(e) => setBlind(e.target.checked)} />
          <span className="text-sm">
            <span className="font-semibold">Conteo a ciegas</span>
            <span className="block text-muted-foreground">
              No se muestra cuánto dice el sistema mientras cuentas. Así se cuenta de verdad y no se "confirma" el número.
            </span>
          </span>
        </label>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Sesión: contar → revisar diferencias → cerrar
// ---------------------------------------------------------------------------
function CountSession({ count, onClosed }) {
  const { state, dispatch, productById } = useDemo();
  const { user } = useRole();
  const [step, setStep] = useState("contar");
  const [showSystem, setShowSystem] = useState(!count.blind);
  const [extra, setExtra] = useState("");
  const [extraQty, setExtraQty] = useState("");
  const [res, setRes] = useState({}); // causa por línea

  const set = (index, patch) => dispatch({ type: "setCountLine", id: count.id, index, patch });
  const counted = count.lines.filter((l) => l.counted != null).length;
  const final = (l) => l.recount ?? l.counted;
  const diffs = count.lines.map((l, i) => ({ l, i, d: final(l) - l.system })).filter((x) => x.l.counted != null && x.d !== 0);
  const value = diffs.reduce((t, x) => t + Math.abs(x.d) * (productById[x.l.productId]?.cost ?? 0), 0);
  const unresolved = diffs.filter((x) => !res[x.i]?.cause || (res[x.i].cause === "compra" && !res[x.i].poId));

  const close = () => {
    dispatch({ type: "closeCount", id: count.id, resolutions: res, by: user });
    onClosed({ id: count.id, summary: summarize() });
  };
  // Resumen local para el aviso (el store guarda el definitivo)
  const summarize = () => {
    const causes = diffs.map((x) => res[x.i]?.cause || "sin_identificar");
    const n = (k) => causes.filter((c) => c === k).length;
    const adj = causes.filter((c) => !["otra_ubicacion", "danada", "compra"].includes(c)).length;
    return {
      pieces: count.lines.length,
      matched: count.lines.length - diffs.length,
      results: [
        n("otra_ubicacion") && `${n("otra_ubicacion")} reubicación${n("otra_ubicacion") > 1 ? "es" : ""}`,
        n("danada") && `${n("danada")} a Cuarentena`,
        n("compra") && `${n("compra")} recepción de compra`,
        adj && `${adj} ajuste${adj > 1 ? "s" : ""} por aprobar`,
      ].filter(Boolean),
    };
  };

  const onList = new Set(count.lines.map((l) => l.productId));

  return (
    <div className="space-y-5">
      <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold">Conteo {count.id} · estante <span className="code">{count.shelf}</span></h2>
            <ZonePill zone={count.zone} short />
            {count.blind && <Pill tone="neutral">A ciegas</Pill>}
          </div>
          <p className="text-sm text-muted-foreground">
            Inició {count.by} · {fmtDateTime(count.startedAt)}. Lo que se venda o mueva mientras cuentas se descuenta aparte.
          </p>
        </div>
        <ol className="flex items-center gap-2 text-sm" aria-label="Pasos del conteo">
          {[
            ["contar", "1. Contar"],
            ["revisar", "2. Revisar"],
          ].map(([k, label]) => (
            <li key={k} aria-current={step === k ? "step" : undefined} className={`rounded-full px-3 py-1 font-semibold ${step === k ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground"}`}>
              {label}
            </li>
          ))}
        </ol>
      </Card>

      {step === "contar" ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              <span className="font-semibold text-foreground tabular-nums">{counted}</span> de {count.lines.length} contadas
            </p>
            {count.blind && (
              <button type="button" onClick={() => setShowSystem((v) => !v)} className={`${modalStyles.secondary} h-9 px-3`} aria-pressed={showSystem}>
                {showSystem ? <EyeOff size={15} /> : <Eye size={15} />}
                {showSystem ? "Ocultar lo que dice el sistema" : "Mostrar lo que dice el sistema"}
              </button>
            )}
          </div>

          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {count.lines.map((l, i) => {
              const p = productById[l.productId];
              return (
                <li key={`${l.code}-${l.productId}`} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{p?.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {p?.brand} · <span className="code">{codeOf(p)}</span> · <span className="code">{l.code}</span>
                      {l.extra && <span className="ml-1 font-semibold text-amber-700">· no estaba en la lista</span>}
                    </div>
                  </div>
                  {showSystem && (
                    <span className="text-sm text-muted-foreground">
                      Sistema <span className="font-semibold tabular-nums text-foreground">{l.system}</span>
                    </span>
                  )}
                  <label className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">Contadas</span>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      aria-label={`Contadas de ${p?.name} en ${l.code}`}
                      className={`${modalStyles.input} h-10 max-w-24 text-right tabular-nums`}
                      value={l.counted ?? ""}
                      onChange={(e) => set(i, { counted: e.target.value === "" ? null : Math.max(0, +e.target.value), recount: null })}
                    />
                  </label>
                </li>
              );
            })}
          </ul>

          <Card className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <Combobox
                className="min-w-0 flex-1"
                label="¿Encontraste una pieza que no está en la lista?"
                placeholder="Escribe el nombre o el código…"
                items={productOptions(state.products.filter((p) => !onList.has(p.id)))}
                value={extra}
                onChange={setExtra}
              />
              <ModalField label="Contadas" className="sm:w-28">
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  className={`${modalStyles.input} text-right tabular-nums`}
                  value={extraQty}
                  onChange={(e) => setExtraQty(e.target.value === "" ? "" : String(Math.max(0, +e.target.value)))}
                />
              </ModalField>
              <button
                type="button"
                className={modalStyles.secondary}
                disabled={!extra}
                onClick={() => {
                  dispatch({ type: "addCountLine", id: count.id, productId: extra, counted: extraQty === "" ? null : +extraQty });
                  setExtra("");
                  setExtraQty("");
                }}
              >
                <Plus size={16} /> Añadir al conteo
              </button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Busca por nombre, marca o cualquier código (interno, OEM, alterno o de barras).</p>
          </Card>

          <div className="flex flex-wrap justify-between gap-2">
            <button
              type="button"
              className={modalStyles.secondary}
              onClick={() => window.confirm(`¿Cancelar el conteo ${count.id}? Se pierde lo anotado.`) && dispatch({ type: "cancelCount", id: count.id })}
            >
              Cancelar conteo
            </button>
            <button type="button" className={modalStyles.primary} disabled={counted < count.lines.length} onClick={() => setStep("revisar")}>
              Revisar diferencias
            </button>
          </div>
          {counted < count.lines.length && <p className="text-right text-xs text-muted-foreground">Escribe la cantidad de todas las piezas (0 si no hay ninguna).</p>}
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Summary label="Coinciden" value={count.lines.length - diffs.length} tone="green" />
            <Summary label="Con diferencia" value={diffs.length} tone={diffs.length ? "amber" : "green"} />
            <Summary label="Valor de las diferencias" value={money(value)} tone="neutral" small />
          </div>

          {diffs.length === 0 ? (
            <EmptyState icon={Check} title="Todo coincide" text="Al cerrar, todas las piezas del estante quedan con la fecha de conteo de hoy." />
          ) : (
            <>
              <RuleNote>
                Primero <strong>vuelve a contar</strong> lo que no coincide. Después elige la causa: muchas diferencias se
                resuelven con un traslado o registrando una recepción, sin ajuste.
              </RuleNote>
              <ul className="space-y-3">
                {diffs.map(({ l, i, d }) => (
                  <DiffCard key={i} line={l} index={i} d={d} res={res[i] || {}} onRes={(r) => setRes((x) => ({ ...x, [i]: r }))} onRecount={(v) => set(i, { recount: v })} />
                ))}
              </ul>
            </>
          )}

          {unresolved.length > 0 && (
            <RuleNote tone="amber">
              {unresolved.length} {unresolved.length === 1 ? "diferencia queda" : "diferencias quedan"} como <strong>sin identificar</strong>.
              Se permite cerrar así: van a Aprobaciones y en Movimientos quedan marcadas como sin motivo identificado.
            </RuleNote>
          )}

          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" className={modalStyles.secondary} onClick={() => setStep("contar")}>
              <ArrowLeft size={16} /> Volver a contar
            </button>
            <button type="button" className={modalStyles.primary} onClick={close}>
              <Check size={16} /> {diffs.some((x) => !["otra_ubicacion", "danada", "compra"].includes(res[x.i]?.cause) || (res[x.i]?.cause === "compra" && !res[x.i]?.poId)) ? "Cerrar y enviar a aprobación" : "Cerrar conteo"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Summary({ label, value, tone, small }) {
  const cls = { green: "text-emerald-700", amber: "text-amber-700", neutral: "text-foreground" }[tone];
  return (
    <Card className="p-4">
      <span className="block text-xs font-medium text-muted-foreground">{label}</span>
      <span className={`font-display font-bold tabular-nums ${small ? "text-xl" : "text-2xl"} ${cls}`}>{value}</span>
    </Card>
  );
}

function DiffCard({ line, index, d, res, onRes, onRecount }) {
  const { state, productById } = useDemo();
  const p = productById[line.productId];
  const causes = Object.entries(COUNT_CAUSES).filter(([k, c]) => (c.sign === 0 || c.sign === Math.sign(d)) && !(k === "devolucion" && line.zone === "C"));
  const pos = openPurchasesFor(state, line.productId);
  const cause = res.cause || "";
  const id = `causa-${index}`;

  return (
    <li>
      <Card className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-semibold">{p?.name}</div>
            <div className="text-xs text-muted-foreground">
              <span className="code">{line.code}</span> · Sistema {line.system} · Contadas {line.counted}
              {line.recount != null && ` · Recontadas ${line.recount}`}
            </div>
          </div>
          <span className={`rounded-full px-2.5 py-0.5 font-display text-lg font-bold tabular-nums ${d < 0 ? "bg-destructive/10 text-destructive" : "bg-emerald-50 text-emerald-700"}`}>
            {d > 0 ? `Sobran ${d}` : `Faltan ${-d}`}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
          <ModalField label="Volver a contar">
            <span className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                inputMode="numeric"
                className={`${modalStyles.input} h-10 text-right tabular-nums`}
                value={line.recount ?? ""}
                placeholder={String(line.counted)}
                onChange={(e) => onRecount(e.target.value === "" ? null : Math.max(0, +e.target.value))}
              />
              <RotateCcw size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
            </span>
          </ModalField>
          <div>
            <label htmlFor={id} className={modalStyles.label}>Causa</label>
            <select id={id} className={`${modalStyles.input} mt-1.5`} value={cause} onChange={(e) => onRes({ ...res, cause: e.target.value, poId: e.target.value === "compra" ? pos[0]?.po.id : undefined })}>
              <option value="">Elige la causa (si no, queda sin identificar)</option>
              {causes.map(([k, c]) => (
                <option key={k} value={k} disabled={k === "compra" && !pos.length}>
                  {c.label}
                  {k === "compra" && !pos.length ? " (no hay órdenes por recibir)" : ""}
                </option>
              ))}
            </select>
            {cause && <p className="mt-1 text-xs text-muted-foreground">{COUNT_CAUSES[cause].effect}</p>}
          </div>
        </div>
        {cause === "compra" && (
          <ModalField label="Orden de compra">
            <select className={modalStyles.input} value={res.poId || ""} onChange={(e) => onRes({ ...res, poId: e.target.value })}>
              {pos.map(({ po, pending }) => (
                <option key={po.id} value={po.id}>{po.id} · faltan {pending} por recibir</option>
              ))}
            </select>
          </ModalField>
        )}
        {cause && !["otra_ubicacion", "compra"].includes(cause) && (
          <ModalField label="Nota (opcional)">
            <input className={modalStyles.input} value={res.note || ""} onChange={(e) => onRes({ ...res, note: e.target.value })} placeholder="Ej.: factura de la venta, quién la entregó…" />
          </ModalField>
        )}
      </Card>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Registrar entrada: siempre con origen
// ---------------------------------------------------------------------------
export function ReceiveModal({ open, onClose, poId: fixedPo }) {
  const { state, dispatch, productById } = useDemo();
  const { user } = useRole();
  const [origin, setOrigin] = useState("compra");
  const openPOs = state.purchases.filter((po) => ["enviada", "parcial"].includes(po.status) || (po.status === "aprobada" && po.urgent));
  const [poId, setPoId] = useState(fixedPo || "");
  const [codes, setCodes] = useState({});
  const po = openPOs.find((x) => x.id === poId) || openPOs[0];
  const [lines, setLines] = useState({});
  const [zones, setZones] = useState({});
  // Otra entrada
  const [pid, setPid] = useState("");
  const [qty, setQty] = useState(1);
  const [ozone, setOzone] = useState("A");
  const [reason, setReason] = useState("");
  // Quién trajo la mercancía y con qué factura (queda en cada grupo y en cada unidad)
  const [deliveredBy, setDeliveredBy] = useState("");
  const [invoice, setInvoice] = useState("");
  const [done, setDone] = useState(null); // { poId, lotIds }

  const pendingOf = (l) => l.qty - (po?.received?.[l.productId] || 0);
  const lineVal = (l, k) => lines[`${po?.id}:${l.productId}`]?.[k] ?? (k === "qty" ? pendingOf(l) : 0);
  const setLine = (l, k, v) => setLines((x) => ({ ...x, [`${po.id}:${l.productId}`]: { qty: lineVal(l, "qty"), damaged: lineVal(l, "damaged"), [k]: Math.max(0, +v || 0) } }));

  const zoneOf = (l) => zones[`${po?.id}:${l.productId}`] || "A";
  // Formato de ubicación: zona-estante-posición (B-01-5)
  const typedCode = (l) => codes[`${po?.id}:${l.productId}`]?.trim().toUpperCase();
  const validCode = (l) => new RegExp(`^${zoneOf(l)}-\\d{2}-\\d+$`).test(typedCode(l) || "");
  const codeOf = (l) => (validCode(l) ? typedCode(l) : defaultCodeFor(productById[l.productId], zoneOf(l)));

  // Código del grupo que formará cada línea (el siguiente número libre, en orden)
  const lotBase = Math.max(0, ...allLots(state).map((lot) => parseInt(lot.id.split("-")[1], 10)).filter(Number.isFinite)) + 1;
  const pendingLines = po ? po.lines.filter((l) => pendingOf(l) > 0) : [];
  const lotIdOf = {};
  {
    let n = lotBase;
    for (const l of pendingLines) if (lineVal(l, "qty") + lineVal(l, "damaged") > 0) lotIdOf[l.productId] = `L-${String(n++).padStart(4, "0")}`;
  }

  const reset = () => {
    setDone(null);
    setDeliveredBy("");
    setInvoice("");
    setLines({});
    setCodes({});
    setZones({});
    setReason("");
    setQty(1);
    onClose();
  };

  const footer = {
    compra: (
      <>
        <button className={modalStyles.secondary} onClick={reset}>Cancelar</button>
        <button
          className={modalStyles.primary}
          disabled={!po || Object.keys(lotIdOf).length === 0}
          onClick={() => {
            dispatch({
              type: "receivePO",
              id: po.id,
              by: user,
              delivery: { by: deliveredBy.trim(), invoice: invoice.trim() },
              lines: pendingLines.map((l) => ({ productId: l.productId, qty: lineVal(l, "qty"), damaged: lineVal(l, "damaged"), zone: zoneOf(l), code: codeOf(l) })),
            });
            setDone({ poId: po.id, lotIds: Object.values(lotIdOf) });
          }}
        >
          <PackageCheck size={16} /> Registrar recepción
        </button>
      </>
    ),
    otro: (
      <>
        <button className={modalStyles.secondary} onClick={reset}>Cancelar</button>
        <button
          className={modalStyles.primary}
          disabled={!pid || qty < 1 || reason.trim().length < 5}
          onClick={() => {
            const system = productById[pid].stock[ozone];
            dispatch({ type: "requestAdjustment", by: user, adj: { productId: pid, zone: ozone, system, counted: system + +qty, reason: `Entrada sin documento: ${reason.trim()}`, cause: "entrada" } });
            reset();
          }}
        >
          Enviar a aprobación
        </button>
      </>
    ),
  }[origin] || <button className={modalStyles.secondary} onClick={reset}>Cerrar</button>;

  // Recepción registrada: se muestran los grupos y los códigos que se crearon
  if (done) {
    const made = allLots(state).filter((lot) => done.lotIds.includes(lot.id));
    const units = made.reduce((a, lot) => a + (lot.units?.length || 0), 0);
    return (
      <Modal
        open={open}
        onClose={reset}
        size="lg"
        title="Recepción registrada"
        description={`${done.poId} · ${made.length} ${made.length === 1 ? "grupo" : "grupos"} · ${units} unidades con su propio código`}
        footer={
          <>
            <button className={modalStyles.secondary} onClick={() => window.print()}>
              <Printer size={16} /> Imprimir etiquetas
            </button>
            <button className={modalStyles.primary} onClick={reset}>Listo</button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Pega a cada pieza la etiqueta con su código. Toca un código para ver el perfil de esa unidad.</p>
          <ul className="space-y-3">
            {made.map((lot) => {
              const list = (lot.units || []).slice().sort((a, b) => a.n - b.n);
              return (
                <li key={lot.id} className="rounded-xl border border-border p-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium">{lot.product.name}</span>
                    <span className="text-sm text-muted-foreground">
                      Grupo <span className="code font-semibold text-foreground">{lot.id}</span> · {list.length} u.
                    </span>
                  </div>
                  <p className="mb-2 text-xs text-muted-foreground">
                    Del <span className="code">{list[0]?.id}</span> al <span className="code">{list[list.length - 1]?.id}</span> · en {lot.places.map((x) => x.code).join(", ")}
                  </p>
                  <UnitLinks units={list} label={`Unidades del grupo ${lot.id}`} />
                </li>
              );
            })}
          </ul>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={reset} closeOnBackdrop={false} size="lg" title="Registrar entrada" description="Toda entrada viene de un documento. Si no lo hay, la aprueba Administración." footer={footer}>
      <div className="space-y-4">
        {!fixedPo && <Segmented
          value={origin}
          onChange={setOrigin}
          options={[
            { value: "compra", label: "Orden de compra", count: openPOs.length },
            { value: "devolucion", label: "Devolución" },
            { value: "pedido", label: "Pedido especial" },
            { value: "otro", label: "Otro" },
          ]}
        />}

        {origin === "compra" &&
          (po ? (
            <>
              <ol className="flex flex-wrap items-center gap-1.5 text-xs" aria-label="Cómo entra una compra">
                {["Compras: se hizo la orden", "Aquí: se cuenta lo que llegó", "Cada línea forma un grupo y cada pieza recibe su código"].map((t, i) => (
                  <li key={t} className="flex items-center gap-1.5">
                    {i > 0 && <ChevronRight size={13} className="text-muted-foreground" aria-hidden="true" />}
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${i === 1 ? "bg-brand text-brand-foreground" : "bg-muted text-foreground/80"}`}>
                      <span className="tabular-nums">{i + 1}</span> {t}
                    </span>
                  </li>
                ))}
              </ol>
              <div className="grid gap-4">
                <Combobox
                  label="Orden de compra"
                  placeholder="Número de orden o proveedor"
                  disabled={!!fixedPo}
                  items={openPOs.map((x) => ({ value: x.id, label: `${x.id} · ${state.suppliers.find((s) => s.id === x.supplierId)?.name ?? "Proveedor"}`, sub: x.status === "parcial" ? "Recibida en parte" : "Enviada", keywords: x.lines.map((l) => productById[l.productId]?.name).filter(Boolean) }))}
                  value={po.id}
                  onChange={(v) => v && setPoId(v)}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <ModalField label="Quién lo entregó" hint="Repartidor o transporte del proveedor (opcional).">
                  <input className={modalStyles.input} value={deliveredBy} onChange={(e) => setDeliveredBy(e.target.value)} placeholder="Ej.: Carlos, camión de Istmo Parts" />
                </ModalField>
                <ModalField label="Factura o nota de entrega" hint="Número del documento del proveedor (opcional).">
                  <input className={`${modalStyles.input} code`} value={invoice} onChange={(e) => setInvoice(e.target.value)} placeholder="Ej.: F-004512" />
                </ModalField>
              </div>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {po.lines.filter((l) => pendingOf(l) > 0).map((l) => {
                  const p = productById[l.productId];
                  const got = lineVal(l, "qty");
                  return (
                    <li key={l.productId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div className="min-w-48 flex-1">
                        <div className="font-medium">{p?.name}</div>
                        <div className="text-xs text-muted-foreground">
                          Por recibir {pendingOf(l)} de {l.qty} unidades
                          {l.pack && ` (${packLabel(l.pack)})`}
                        </div>
                      </div>
                      <label className="flex items-center gap-1.5 text-sm">
                        <span className="text-muted-foreground">Buenas</span>
                        <input type="number" min={0} className={`${modalStyles.input} h-9 max-w-20 text-right`} value={got} onChange={(e) => setLine(l, "qty", e.target.value)} aria-label={`Recibidas en buen estado de ${p?.name}`} />
                      </label>
                      <label className="flex items-center gap-1.5 text-sm">
                        <span className="text-muted-foreground">Dañadas</span>
                        <input type="number" min={0} className={`${modalStyles.input} h-9 max-w-20 text-right`} value={lineVal(l, "damaged")} onChange={(e) => setLine(l, "damaged", e.target.value)} aria-label={`Recibidas dañadas de ${p?.name}`} />
                      </label>
                      <label className="flex items-center gap-1.5 text-sm">
                        <span className="text-muted-foreground">Zona</span>
                        <select
                          className={`${modalStyles.input} h-9 w-32`}
                          value={zoneOf(l)}
                          aria-label={`Zona de ${p?.name}`}
                          onChange={(e) => {
                            setZones((x) => ({ ...x, [`${po.id}:${l.productId}`]: e.target.value }));
                            setCodes((x) => ({ ...x, [`${po.id}:${l.productId}`]: undefined }));
                          }}
                        >
                          <option value="A">{ZONES.A.name}</option>
                          <option value="B">{ZONES.B.name}</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5 text-sm">
                        <span className="text-muted-foreground">Ubicación</span>
                        <input
                          className={`${modalStyles.input} code h-9 w-28`}
                          value={codes[`${po.id}:${l.productId}`] ?? codeOf(l)}
                          onChange={(e) => setCodes((x) => ({ ...x, [`${po.id}:${l.productId}`]: e.target.value }))}
                          aria-label={`Ubicación de ${p?.name}`}
                        />
                      </label>
                      {typedCode(l) && !validCode(l) && (
                        <span className="w-full text-xs font-medium text-amber-700">
                          «{typedCode(l)}» no es una ubicación de {ZONES[zoneOf(l)].name} (ej.: {zoneOf(l)}-01-5). Se usará {codeOf(l)}.
                        </span>
                      )}
                      {lotIdOf[l.productId] && (
                        <span className="w-full text-xs text-muted-foreground">
                          Forma el grupo <span className="code font-semibold text-foreground">{lotIdOf[l.productId]}</span>
                          {" · "}unidades <span className="code">{lotIdOf[l.productId]}-01</span>
                          {got + lineVal(l, "damaged") > 1 && <> a <span className="code">{lotIdOf[l.productId]}-{String(got + lineVal(l, "damaged")).padStart(2, "0")}</span></>}
                          {lineVal(l, "damaged") > 0 && " · las dañadas van a Cuarentena"}
                        </span>
                      )}
                      {got + lineVal(l, "damaged") !== pendingOf(l) && (
                        <span className={`w-full text-xs font-medium ${got + lineVal(l, "damaged") < pendingOf(l) ? "text-amber-700" : "text-sky-700"}`}>
                          {got + lineVal(l, "damaged") < pendingOf(l) ? `Faltante: ${pendingOf(l) - got - lineVal(l, "damaged")} (la orden queda parcial)` : `Sobrante: ${got + lineVal(l, "damaged") - pendingOf(l)}`}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-muted-foreground">Cada línea recibida forma un grupo nuevo ligado a esta orden, a su proveedor y a quien lo entregó. Cada pieza del grupo recibe su propio código para pegarle la etiqueta. Lo dañado entra a Cuarentena para el reclamo.</p>
            </>
          ) : (
            <EmptyState icon={Truck} title="No hay órdenes por recibir" text="Las órdenes aparecen aquí cuando ya se enviaron al proveedor." action={<Link to="/app/compras" className={modalStyles.secondary} onClick={reset}>Ir a Compras</Link>} />
          ))}

        {origin === "devolucion" && (
          <OriginLink icon={Undo2} text="Lo que devuelve un cliente se registra en Devoluciones: entra a Cuarentena, se inspecciona y se decide si vuelve a venta." to="/app/devoluciones" label="Ir a Devoluciones" onGo={reset} />
        )}
        {origin === "pedido" && (
          <OriginLink icon={Truck} text="Los pedidos especiales se reciben desde Ventas → Pedidos especiales: la pieza queda reservada para el cliente hasta que pague el saldo." to="/app/ventas?tab=pedidos" label="Ir a Pedidos especiales" onGo={reset} />
        )}

        {origin === "otro" && (
          <>
            <RuleNote tone="amber">Una entrada sin documento no suma al inventario hasta que Administración la apruebe.</RuleNote>
            <div className="grid gap-4 sm:grid-cols-2">
              <Combobox className="sm:col-span-2" label="Repuesto" placeholder="Escribe el nombre o el código…" items={productOptions(state.products)} value={pid} onChange={setPid} />
              <ModalField label="Cantidad">
                <input type="number" min={1} className={modalStyles.input} value={qty} onChange={(e) => setQty(Math.max(1, +e.target.value || 1))} />
              </ModalField>
              <ModalField label="Zona">
                <select className={modalStyles.input} value={ozone} onChange={(e) => setOzone(e.target.value)}>
                  {Object.entries(ZONES).map(([k, z]) => (
                    <option key={k} value={k}>{z.name}</option>
                  ))}
                </select>
              </ModalField>
              <ModalField label="Motivo" className="sm:col-span-2" hint="Obligatorio. Ej.: muestra que dejó el proveedor, préstamo devuelto por otro taller…">
                <input className={modalStyles.input} value={reason} onChange={(e) => setReason(e.target.value)} />
              </ModalField>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function OriginLink({ icon: Icon, text, to, label, onGo }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-muted text-brand">
        <Icon size={18} aria-hidden="true" />
      </span>
      <p className="min-w-0 flex-1 text-sm text-muted-foreground">{text}</p>
      <Link to={to} onClick={onGo} className={modalStyles.secondary}>
        <FilePlus2 size={16} /> {label}
      </Link>
    </div>
  );
}
