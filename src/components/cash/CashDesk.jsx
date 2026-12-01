// Caja del día y cierres. Solo Repuestos: los cobros del Taller se hacen en AutoClient.
//
// Ciclo: abrir (fondo contado por denominación) → cobros y movimientos con
// motivo → arqueo en pasos y cierre que se guarda. La secretaria cuenta sin
// ver lo esperado (arqueo ciego); Administración lo ve en todo momento, revisa
// las diferencias grandes y confirma los depósitos.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Banknote, CreditCard, Smartphone, Landmark, Lock, Unlock, ArrowDownLeft, ArrowUpRight, Clock, Plus, Check, X,
  TriangleAlert, Coins, Undo2, ChevronDown, ChevronRight, EyeOff, CircleCheck,
} from "lucide-react";
import { useDemo, creditAmount } from "@/store/DemoStore";
import { useRole } from "@/lib/role";
import { money, fmtDateTime, fmtDate } from "@/lib/format";
import { Card, SectionTitle, Pill, Segmented, EmptyState, RuleNote } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import DecimalInput from "@/components/ui/DecimalInput";
import {
  CASH_RULES, METHODS, DENOMS, MOVE_TYPES, countTotal, openSession, closedSessions, sessionLedger, diffTotal,
} from "@/lib/cash";

const ICONS = { Efectivo: Banknote, Tarjeta: CreditCard, Yappy: Smartphone, Transferencia: Landmark };
const MOVE_ICONS = { cambio: Coins, retiro: Landmark, devolucion: Undo2 };
const round = (n) => +(+n).toFixed(2);
const time = (iso) => new Date(iso).toLocaleTimeString("es-PA", { hour: "2-digit", minute: "2-digit" });
function since(iso) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso)) / 6e4));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}
const signed = (n) => (n === 0 ? money(0) : `${n > 0 ? "+" : "−"}${money(Math.abs(n))}`);

// ---------------------------------------------------------------------------
// Caja del día
// ---------------------------------------------------------------------------
export function CashToday() {
  const { state, clientById } = useDemo();
  const { can } = useRole();
  const session = openSession(state);
  const [modal, setModal] = useState(null); // open | move | close
  const seeExpected = can.approve; // la secretaria hace el arqueo a ciegas

  return (
    <>
      {session ? (
        <OpenDesk session={session} ledger={sessionLedger(state, session, clientById)} seeExpected={seeExpected} onMove={() => setModal("move")} onClose={() => setModal("close")} />
      ) : (
        <ClosedDesk onOpen={() => setModal("open")} />
      )}
      <OpenModal open={modal === "open"} onClose={() => setModal(null)} />
      {session && <MoveModal open={modal === "move"} onClose={() => setModal(null)} />}
      {session && <CloseWizard open={modal === "close"} session={session} seeExpected={seeExpected} onClose={() => setModal(null)} />}
    </>
  );
}

function ClosedDesk({ onOpen }) {
  const { state } = useDemo();
  const last = closedSessions(state)[0];
  return (
    <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
          <Lock size={22} aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-lg font-bold">Caja cerrada</h2>
          <p className="text-sm text-muted-foreground">
            {last ? <>Último cierre {last.id} · {fmtDateTime(last.closedAt)} · {last.closedBy}. Quedó un fondo de {money(last.left ?? 0)}.</> : "Todavía no hay cierres."}
            {" "}Sin caja abierta no se puede cobrar en efectivo ni pagar gastos.
          </p>
        </div>
      </div>
      <button className={modalStyles.primary} onClick={onOpen}>
        <Unlock size={16} /> Abrir caja
      </button>
    </Card>
  );
}

function OpenDesk({ session, ledger, seeExpected, onMove, onClose }) {
  const { state, dispatch } = useDemo();
  const { user } = useRole();
  const [dir, setDir] = useState("");
  const [method, setMethod] = useState("");
  const overCap = ledger.expected.Efectivo > CASH_RULES.cashCap;
  const pendingDeposits = (state.cashMoves || []).filter((m) => m.sessionId === session.id && m.type === "retiro" && m.status === "por_confirmar");
  const moves = ledger.moves.filter((m) => (!dir || (dir === "in" ? m.in : !m.in)) && (!method || m.method === method));

  return (
    <>
      {/* Estado */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
              <Unlock size={22} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold">Caja abierta <span className="code ml-1 text-sm font-semibold text-muted-foreground">{session.id}</span></h2>
              <p className="text-sm text-muted-foreground">
                Desde las {time(session.date)} ({since(session.date)}) · abrió {session.openedBy} · fondo {money(session.opening.total)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={modalStyles.secondary} onClick={onMove}>
              <Plus size={16} /> Registrar movimiento
            </button>
            <button className={modalStyles.primary} onClick={onClose}>
              <Lock size={16} /> Arqueo y cierre
            </button>
          </div>
        </div>
        <div className="grid border-t border-border sm:grid-cols-[minmax(0,1.2fr)_repeat(2,minmax(0,1fr))]">
          <div className="px-5 py-4 sm:px-6">
            <p className="text-xs font-medium text-muted-foreground">Efectivo en caja ahora</p>
            {seeExpected ? (
              <p className="font-display text-3xl font-bold tabular-nums">{money(ledger.expected.Efectivo)}</p>
            ) : (
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground"><EyeOff size={15} aria-hidden="true" /> Se ve después de contar (arqueo ciego)</p>
            )}
            <p className="text-xs text-muted-foreground">Fondo {money(session.opening.total)} + entradas en efectivo − salidas</p>
          </div>
          <div className="border-t border-border px-5 py-4 sm:border-l sm:border-t-0 sm:px-6">
            <p className="text-xs font-medium text-muted-foreground">Entradas en efectivo</p>
            <p className="font-display text-2xl font-bold tabular-nums">{seeExpected ? money(ledger.cashIn) : ledger.moves.filter((m) => m.in && m.method === "Efectivo").length}</p>
            {!seeExpected && <p className="text-xs text-muted-foreground">movimientos</p>}
          </div>
          <div className="border-t border-border px-5 py-4 sm:border-l sm:border-t-0 sm:px-6">
            <p className="text-xs font-medium text-muted-foreground">Salidas en efectivo</p>
            <p className="font-display text-2xl font-bold tabular-nums text-destructive">{seeExpected ? money(ledger.cashOut) : ledger.moves.filter((m) => !m.in).length}</p>
            {!seeExpected && <p className="text-xs text-muted-foreground">movimientos</p>}
          </div>
        </div>
      </Card>

      {overCap && (
        <RuleNote tone="amber">
          <TriangleAlert size={14} className="mr-1.5 inline -mt-0.5" aria-hidden="true" />
          Hay más de {money(CASH_RULES.cashCap)} en efectivo. Haz un retiro para depósito y deja en caja solo lo necesario.{" "}
          <button type="button" className="font-semibold underline underline-offset-2" onClick={onMove}>Registrar retiro</button>
        </RuleNote>
      )}

      {/* Por medio de pago */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {METHODS.map((m) => {
          const Icon = ICONS[m];
          return (
            <Card key={m} className="p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Icon size={15} className="text-brand" aria-hidden="true" /> {m}
              </div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums">{seeExpected ? money(m === "Efectivo" ? ledger.expected.Efectivo : ledger.byMethod[m]) : ledger.count[m]}</div>
              <div className="text-xs text-muted-foreground">
                {seeExpected ? `${ledger.count[m]} cobro${ledger.count[m] !== 1 ? "s" : ""}${m === "Efectivo" ? " · con fondo" : ""}` : `cobro${ledger.count[m] !== 1 ? "s" : ""}`}
              </div>
            </Card>
          );
        })}
        <Card className={`col-span-2 p-4 lg:col-span-1 ${ledger.pending ? "border-amber-600/20 bg-amber-50/60" : ""}`}>
          <div className={`flex items-center gap-2 text-sm ${ledger.pending ? "text-amber-800" : "text-muted-foreground"}`}>
            <Clock size={15} aria-hidden="true" /> Por verificar
          </div>
          <div className={`mt-1 font-display text-2xl font-bold tabular-nums ${ledger.pending ? "text-amber-800" : ""}`}>{money(ledger.pending)}</div>
          <div className="text-xs text-muted-foreground">No cuenta hasta confirmarse</div>
        </Card>
      </div>

      {/* Pagos por verificar */}
      {ledger.pendingList.length > 0 && (
        <Card className="p-5 sm:p-6">
          <SectionTitle title="Pagos por verificar" subtitle="Revisa la app del banco o de Yappy. Hasta confirmar, la pieza no se entrega." />
          <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
            {ledger.pendingList.map(({ sale, p }) => (
              <li key={sale.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="font-medium"><span className="code">{sale.id}</span> · {p.method}</span>
                  <span className="block text-xs text-muted-foreground">{fmtDateTime(sale.date)}{p.reference && <> · ref. <span className="code">{p.reference}</span></>}</span>
                </span>
                <span className="w-24 text-right font-semibold tabular-nums">{money(p.amount)}</span>
                <span className="flex gap-2">
                  <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => dispatch({ type: "rejectPayment", saleId: sale.id, by: user })}>
                    <X size={15} /> No llegó
                  </button>
                  <button className={`${modalStyles.primary} h-9 px-3`} onClick={() => dispatch({ type: "verifyPayments", saleId: sale.id })}>
                    <Check size={15} /> Confirmar
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}


      {pendingDeposits.length > 0 && (
        <p className="flex items-start gap-2 px-1 text-sm text-muted-foreground">
          <Landmark size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          {pendingDeposits.length} retiro{pendingDeposits.length !== 1 ? "s" : ""} esperando que Administración confirme el depósito.
        </p>
      )}

      {/* Movimientos */}
      <Card className="p-5 sm:p-6">
        <SectionTitle title="Movimientos de esta caja" subtitle={`${ledger.moves.length} movimiento${ledger.moves.length !== 1 ? "s" : ""} desde la apertura`} />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Segmented
            value={dir}
            onChange={setDir}
            options={[
              { value: "", label: "Todos" },
              { value: "in", label: "Entradas" },
              { value: "out", label: "Salidas" },
            ]}
          />
          <select aria-label="Medio de pago" className={`${modalStyles.input.replace("w-full ", "")} h-9 w-auto`} value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="">Todos los medios</option>
            {METHODS.map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        {moves.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Nada con ese filtro.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {moves.map((mv) => <MoveRow key={mv.id} mv={mv} />)}
          </ul>
        )}
      </Card>
    </>
  );
}

function MoveRow({ mv }) {
  const Icon = MOVE_ICONS[mv.kind] || (mv.in ? ArrowDownLeft : ArrowUpRight);
  return (
    <li className="flex items-center gap-3 py-3">
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${mv.in ? "bg-emerald-50 text-emerald-700" : "bg-destructive/10 text-destructive"}`}>
        <Icon size={15} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{mv.label}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {time(mv.date)} · {mv.method}{mv.note && <> · {mv.note}</>}{mv.by && <> · {mv.by}</>}
        </span>
      </span>
      {!mv.verified && <Pill tone="amber">Por verificar</Pill>}
      {mv.status === "por_confirmar" && <Pill tone="amber">Depósito por confirmar</Pill>}
      {mv.status === "depositado" && <Pill tone="green">Depositado</Pill>}
      {mv.status === "no_depositado" && <Pill tone="red">No depositado</Pill>}
      <span className={`w-24 shrink-0 text-right font-semibold tabular-nums ${mv.in ? "" : "text-destructive"}`}>
        {mv.in ? "" : "−"}
        {money(mv.amount)}
      </span>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Conteo por denominación
// ---------------------------------------------------------------------------
function DenomCounter({ value, onChange, idPrefix }) {
  const set = (id, v) => onChange({ ...value, [id]: v.replace(/\D/g, "") });
  const groups = [
    ["Billetes", DENOMS.filter((d) => d.kind === "billete")],
    ["Monedas", DENOMS.filter((d) => d.kind === "moneda")],
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {groups.map(([title, list]) => (
        <fieldset key={title}>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</legend>
          <div className="space-y-1.5">
            {list.map((d) => {
              const qty = +value[d.id] || 0;
              return (
                <div key={d.id} className="grid grid-cols-[4.5rem_minmax(0,5.5rem)_1fr] items-center gap-2 text-sm">
                  <label htmlFor={`${idPrefix}-${d.id}`} className="font-medium tabular-nums">B/. {d.label}</label>
                  <input
                    id={`${idPrefix}-${d.id}`}
                    className={`${modalStyles.input} h-9 text-right tabular-nums`}
                    inputMode="numeric"
                    placeholder="0"
                    value={value[d.id] ?? ""}
                    onChange={(e) => set(d.id, e.target.value)}
                  />
                  <span className="text-right tabular-nums text-muted-foreground">{qty ? money(qty * d.value) : ""}</span>
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Apertura
// ---------------------------------------------------------------------------
function OpenModal({ open, onClose }) {
  const { state, dispatch } = useDemo();
  const { user } = useRole();
  const [count, setCount] = useState({});
  const [note, setNote] = useState("");
  const last = closedSessions(state)[0];
  const expectedFrom = last?.left ?? null;
  const total = countTotal(count);
  const mismatch = expectedFrom != null && total > 0 && round(total - expectedFrom) !== 0;
  const close = () => {
    setCount({});
    setNote("");
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      closeOnBackdrop={false}
      size="lg"
      title="Abrir caja"
      description={`Cuenta el fondo con el que empiezas. ${expectedFrom != null ? `En el último cierre (${last.id}) quedaron ${money(expectedFrom)}.` : ""}`}
      footer={
        <>
          <span className="mr-auto text-sm">Fondo contado <strong className="tabular-nums">{money(total)}</strong></span>
          <button className={modalStyles.secondary} onClick={close}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={total <= 0 || (mismatch && note.trim().length < 5)}
            onClick={() => {
              dispatch({ type: "openCash", by: user, total, count, expectedFrom, note: note.trim() });
              close();
            }}
          >
            <Unlock size={16} /> Abrir con {money(total)}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <DenomCounter value={count} onChange={setCount} idPrefix="ap" />
        {mismatch && (
          <>
            <RuleNote tone="amber">
              El fondo no coincide con lo que quedó en el último cierre ({money(expectedFrom)}): {signed(round(total - expectedFrom))}. Explica por qué para poder abrir.
            </RuleNote>
            <ModalField label="Explicación">
              <textarea className={modalStyles.textarea} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </ModalField>
          </>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Movimientos manuales
// ---------------------------------------------------------------------------
function MoveModal({ open, onClose }) {
  const { state, dispatch, clientById } = useDemo();
  const { user } = useRole();
  const empty = { type: "retiro", method: "Efectivo", amount: "", reason: "", ref: "", returnId: "" };
  const [f, setF] = useState(empty);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const notes = state.returns.filter((r) => r.credit?.status === "emitida" && !r.credit.refundedAt);
  const note = notes.find((r) => r.id === f.returnId);
  const amount = f.type === "devolucion" ? (note ? creditAmount(note) : 0) : +f.amount || 0;
  const valid = amount > 0 && (f.type !== "devolucion" || note) && (f.type === "devolucion" || f.reason.trim());
  const close = () => {
    setF(empty);
    onClose();
  };
  const save = () => {
    dispatch({
      type: "addCashMove",
      moveType: f.type,
      method: "Efectivo",
      amount,
      area: "Repuestos",
      reason: f.type === "devolucion" ? `Nota de crédito de ${clientById[note.clientId]?.name ?? "cliente"}` : f.reason.trim(),
      ref: f.type === "devolucion" ? `${note.id} (${note.saleId})` : f.ref.trim(),
      returnId: note?.id,
      by: user,
    });
    close();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      closeOnBackdrop={false}
      title="Registrar movimiento"
      description="Todo lo que entra o sale de la caja y no es el cobro de una venta. Queda con tu nombre, la hora y el motivo."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={close}>Cancelar</button>
          <button className={modalStyles.primary} disabled={!valid} onClick={save}>Registrar {amount > 0 && money(amount)}</button>
        </>
      }
    >
      <div className="space-y-4">
        <fieldset>
          <legend className={modalStyles.label}>Tipo</legend>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
            {Object.entries(MOVE_TYPES).map(([k, t]) => {
              const Icon = MOVE_ICONS[k];
              return (
                <label key={k} className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-colors ${f.type === k ? "border-brand bg-brand-muted/50" : "border-border hover:bg-muted/50"}`}>
                  <input type="radio" name="tipo-mov" className="mt-1 accent-[var(--brand)]" checked={f.type === k} onChange={() => setF({ ...empty, type: k })} />
                  <span>
                    <span className="flex items-center gap-1.5 font-semibold"><Icon size={14} aria-hidden="true" /> {t.label}</span>
                    <span className="block text-xs text-muted-foreground">{t.hint}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {f.type === "devolucion" ? (
          notes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">No hay notas de crédito aprobadas pendientes de pagar.</p>
          ) : (
            <ModalField label="Nota de crédito aprobada" hint="Se paga completa, con ITBMS. La nota queda marcada como pagada.">
              <select className={modalStyles.input} value={f.returnId} onChange={set("returnId")}>
                <option value="">Elegir…</option>
                {notes.map((r) => (
                  <option key={r.id} value={r.id}>{r.id} · {clientById[r.clientId]?.name} · {money(creditAmount(r))}</option>
                ))}
              </select>
            </ModalField>
          )
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <ModalField label="Monto (B/.)">
              <DecimalInput className={modalStyles.input} value={f.amount} onChange={(n) => setF((x) => ({ ...x, amount: n || "" }))} />
            </ModalField>
            {f.type === "retiro" && (
              <ModalField label="Boleta de depósito" hint="Si aún no la tienes, Administración la anota al confirmar">
                <input className={`${modalStyles.input} code`} value={f.ref} onChange={set("ref")} placeholder="Opcional" />
              </ModalField>
            )}
            <ModalField label={f.type === "retiro" ? "Banco y cuenta" : f.type === "cambio" ? "De dónde viene" : "Trabajo"} className="sm:col-span-2">
              <input
                className={modalStyles.input}
                value={f.reason}
                onChange={set("reason")}
                placeholder={f.type === "retiro" ? "Banco General, cuenta corriente" : f.type === "cambio" ? "Sencillo del banco, caja fuerte…" : "Ej.: mantenimiento de 40 000 km"}
              />
            </ModalField>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Arqueo y cierre en pasos
// ---------------------------------------------------------------------------
function CloseWizard({ open, session, seeExpected, onClose }) {
  const { state, dispatch, clientById } = useDemo();
  const { user } = useRole();
  const [step, setStep] = useState(0);
  const [count, setCount] = useState({});
  const [other, setOther] = useState({ Tarjeta: "", Yappy: "", Transferencia: "" });
  const [note, setNote] = useState("");
  const [left, setLeft] = useState(String(CASH_RULES.opening));
  const ledger = useMemo(() => sessionLedger(state, session, clientById), [state, session, clientById]);
  useEffect(() => {
    if (!open) {
      setStep(0);
      setCount({});
      setOther({ Tarjeta: "", Yappy: "", Transferencia: "" });
      setNote("");
      setLeft(String(CASH_RULES.opening));
    }
  }, [open]);

  const cash = countTotal(count);
  const counted = { Efectivo: cash, Tarjeta: +other.Tarjeta || 0, Yappy: +other.Yappy || 0, Transferencia: +other.Transferencia || 0 };
  const expected = Object.fromEntries(METHODS.map((m) => [m, round(ledger.expected[m])]));
  const diffs = Object.fromEntries(METHODS.map((m) => [m, round(counted[m] - expected[m])]));
  const total = round(Object.values(diffs).reduce((a, b) => a + b, 0));
  const anyDiff = METHODS.some((m) => diffs[m] !== 0);
  const big = Math.abs(total) > CASH_RULES.diffLimit;
  const leftN = Math.min(+left || 0, cash);
  const steps = ["Efectivo", "Otros medios", "Resultado"];

  const finish = () => {
    dispatch({ type: "closeCash", by: user, expected, counted, cashCount: count, note: note.trim(), left: leftN, limit: CASH_RULES.diffLimit });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      size="lg"
      title="Arqueo y cierre"
      description={seeExpected ? "Cuenta todo lo que hay. Las diferencias quedan registradas con responsable y explicación." : "Cuenta todo lo que hay. Lo esperado se muestra al final, después de contar."}
      footer={
        <>
          {step > 0 && <button className={`${modalStyles.secondary} mr-auto`} onClick={() => setStep(step - 1)}>Atrás</button>}
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          {step < 2 ? (
            <button className={modalStyles.primary} disabled={step === 0 && cash <= 0} onClick={() => setStep(step + 1)}>
              Siguiente <ChevronRight size={16} />
            </button>
          ) : (
            <button className={modalStyles.primary} disabled={anyDiff && note.trim().length < 5} onClick={finish}>
              <Lock size={16} /> Cerrar caja
            </button>
          )}
        </>
      }
    >
      <ol className="mb-5 flex gap-2" aria-label="Pasos del arqueo">
        {steps.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={`flex flex-1 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${i === step ? "bg-brand-muted text-brand" : i < step ? "bg-muted text-foreground/80" : "bg-muted/50 text-muted-foreground"}`}>
            <span className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] ${i < step ? "bg-emerald-600 text-white" : i === step ? "bg-brand text-brand-foreground" : "bg-background"}`}>
              {i < step ? <Check size={12} aria-hidden="true" /> : i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="space-y-4">
          <DenomCounter value={count} onChange={setCount} idPrefix="ci" />
          <p className="flex justify-between rounded-xl bg-muted/60 px-4 py-3 text-sm">
            <span className="text-muted-foreground">Efectivo contado</span>
            <span className="font-display text-lg font-bold tabular-nums">{money(cash)}</span>
          </p>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <ModalField label="Tarjeta: total del cierre de lote del datáfono" hint={`${ledger.count.Tarjeta} cobro${ledger.count.Tarjeta !== 1 ? "s" : ""} con tarjeta en esta caja`}>
            <DecimalInput className={modalStyles.input} value={other.Tarjeta} onChange={(n) => setOther((x) => ({ ...x, Tarjeta: n ?? "" }))} />
          </ModalField>
          <div className="grid gap-4 sm:grid-cols-2">
            <ModalField label="Yappy: total recibido según la app" hint={`${ledger.count.Yappy} cobro${ledger.count.Yappy !== 1 ? "s" : ""}`}>
              <DecimalInput className={modalStyles.input} value={other.Yappy} onChange={(n) => setOther((x) => ({ ...x, Yappy: n ?? "" }))} />
            </ModalField>
            <ModalField label="Transferencias: total según el banco" hint={`${ledger.count.Transferencia} cobro${ledger.count.Transferencia !== 1 ? "s" : ""}`}>
              <DecimalInput className={modalStyles.input} value={other.Transferencia} onChange={(n) => setOther((x) => ({ ...x, Transferencia: n ?? "" }))} />
            </ModalField>
          </div>
          {ledger.pendingList.length > 0 && (
            <RuleNote tone="amber">
              Hay {ledger.pendingList.length} pago{ledger.pendingList.length !== 1 ? "s" : ""} por verificar ({money(ledger.pending)}). No cuentan en lo esperado: resuélvelos antes de cerrar o quedan pendientes para mañana.
            </RuleNote>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[26rem] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th scope="col" className="pb-2 font-medium">Medio</th>
                  <th scope="col" className="pb-2 text-right font-medium">Esperado</th>
                  <th scope="col" className="pb-2 text-right font-medium">Contado</th>
                  <th scope="col" className="pb-2 text-right font-medium">Diferencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {METHODS.map((m) => (
                  <tr key={m}>
                    <th scope="row" className="py-2 text-left font-medium">{m}</th>
                    <td className="py-2 text-right tabular-nums">{money(expected[m])}</td>
                    <td className="py-2 text-right tabular-nums">{money(counted[m])}</td>
                    <td className={`py-2 text-right font-semibold tabular-nums ${diffs[m] < 0 ? "text-destructive" : diffs[m] > 0 ? "text-amber-700" : "text-emerald-700"}`}>{signed(diffs[m])}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border">
                  <th scope="row" className="pt-2 text-left">Total</th>
                  <td />
                  <td />
                  <td className={`pt-2 text-right font-bold tabular-nums ${total < 0 ? "text-destructive" : total > 0 ? "text-amber-700" : "text-emerald-700"}`}>{signed(total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">Efectivo esperado = fondo {money(ledger.opening)} + entradas {money(ledger.cashIn)} − salidas {money(ledger.cashOut)}.</p>

          {anyDiff ? (
            <>
              <RuleNote tone="amber">
                {total < 0 ? "Faltante" : total > 0 ? "Sobrante" : "Diferencias entre medios"} de {money(Math.abs(total))}.{" "}
                {big ? `Pasa de ${money(CASH_RULES.diffLimit)}: Administración lo revisa en Aprobaciones.` : "Explica el motivo para poder cerrar."}
              </RuleNote>
              <ModalField label="Explicación (obligatoria)">
                <textarea className={modalStyles.textarea} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qué revisaste y qué crees que pasó" />
              </ModalField>
            </>
          ) : (
            <RuleNote><CircleCheck size={14} className="mr-1.5 inline -mt-0.5" aria-hidden="true" /> Cuadra exacto en todos los medios.</RuleNote>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <ModalField label="Fondo que queda en caja" hint="Con esto se abre la próxima vez">
              <DecimalInput className={modalStyles.input} value={left} onChange={(n) => setLeft(n ?? "")} />
            </ModalField>
            <div className="rounded-xl bg-muted/60 px-4 py-3">
              <p className="text-xs text-muted-foreground">Efectivo para depositar</p>
              <p className="font-display text-xl font-bold tabular-nums">{money(Math.max(0, cash - leftN))}</p>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Historial de cierres
// ---------------------------------------------------------------------------
const REVIEW = {
  por_aprobar: ["amber", "En revisión"],
  aprobada: ["green", "Revisada"],
  rechazada: ["red", "Rechazada"],
};

export function CashClosings() {
  const { state } = useDemo();
  const { can, user } = useRole();
  const [params, setParams] = useSearchParams();
  const openId = params.get("cierre");
  const all = closedSessions(state);
  // La secretaria ve sus cierres; Administración, todos
  const list = can.approve ? all : all.filter((s) => s.closedBy === user);
  const toggle = (id) => {
    const next = new URLSearchParams(params);
    if (openId === id) next.delete("cierre");
    else next.set("cierre", id);
    setParams(next, { replace: true });
  };

  if (!list.length) return <EmptyState icon={Lock} title="Sin cierres" text={can.approve ? "Todavía no se ha cerrado la caja." : "Aquí aparecen los cierres que hagas."} />;

  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle title="Cierres de caja" subtitle={can.approve ? "Todos los cierres, con su diferencia y revisión" : "Tus cierres"} />
      <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border">
        {list.map((s) => {
          const d = diffTotal(s);
          const open = openId === s.id;
          const counted = Object.values(s.counted).reduce((a, b) => a + b, 0);
          return (
            <li key={s.id}>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`cierre-${s.id}`}
                onClick={() => toggle(s.id)}
                className={`flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left text-sm hover:bg-muted/50 ${open ? "bg-muted/50" : ""}`}
              >
                <span className="code w-20 font-semibold">{s.id}</span>
                <span className="min-w-0 flex-1 text-muted-foreground">{fmtDate(s.closedAt)} · {time(s.date)}–{time(s.closedAt)} · {s.closedBy}</span>
                {s.review && <Pill tone={REVIEW[s.review.status][0]}>{REVIEW[s.review.status][1]}</Pill>}
                <span className="w-28 text-right tabular-nums text-muted-foreground">{money(counted)}</span>
                <span className={`w-24 text-right font-semibold tabular-nums ${d < 0 ? "text-destructive" : d > 0 ? "text-amber-700" : "text-emerald-700"}`}>{d === 0 ? "Cuadró" : signed(d)}</span>
                <ChevronDown size={16} className={`shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
              </button>
              {open && <ClosingDetail s={s} />}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function ClosingDetail({ s }) {
  const { state } = useDemo();
  const moves = (state.cashMoves || []).filter((m) => m.sessionId === s.id);
  return (
    <div id={`cierre-${s.id}`} className="space-y-5 border-t border-border bg-muted/30 px-4 py-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[22rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="pb-2 font-medium">Medio</th>
                <th scope="col" className="pb-2 text-right font-medium">Esperado</th>
                <th scope="col" className="pb-2 text-right font-medium">Contado</th>
                <th scope="col" className="pb-2 text-right font-medium">Diferencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {METHODS.map((m) => {
                const d = round((s.counted[m] ?? 0) - (s.expected[m] ?? 0));
                return (
                  <tr key={m}>
                    <th scope="row" className="py-1.5 text-left font-medium">{m}</th>
                    <td className="py-1.5 text-right tabular-nums">{money(s.expected[m] ?? 0)}</td>
                    <td className="py-1.5 text-right tabular-nums">{money(s.counted[m] ?? 0)}</td>
                    <td className={`py-1.5 text-right tabular-nums ${d < 0 ? "text-destructive" : d > 0 ? "text-amber-700" : ""}`}>{signed(d)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <dl className="space-y-2 text-sm">
          <Fact label="Abrió">{s.openedBy} · {fmtDateTime(s.date)} · fondo {money(s.opening?.total ?? 0)}</Fact>
          {s.opening?.note && <Fact label="Nota de apertura">{s.opening.note}</Fact>}
          <Fact label="Cerró">{s.closedBy} · {fmtDateTime(s.closedAt)}</Fact>
          <Fact label="Quedó de fondo">{money(s.left ?? 0)}</Fact>
          <Fact label="Para depositar">{money(s.deposit ?? 0)}</Fact>
          {s.note && <Fact label="Explicación">{s.note}</Fact>}
          {s.review && (
            <Fact label="Revisión">
              {REVIEW[s.review.status][1]}
              {s.review.by && <> por {s.review.by}</>}
              {s.review.note && <> · {s.review.note}</>}
              {s.review.status === "por_aprobar" && <> · <Link to={`/app/aprobaciones?item=caja:${s.id}`} className="font-semibold text-brand hover:underline">ver en Aprobaciones</Link></>}
            </Fact>
          )}
        </dl>
      </div>
      {s.cashCount && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Efectivo por denominación</p>
          <ul className="flex flex-wrap gap-1.5 text-xs">
            {DENOMS.filter((d) => +s.cashCount[d.id]).map((d) => (
              <li key={d.id} className="rounded-md bg-background px-2 py-1 ring-1 ring-border tabular-nums">
                {s.cashCount[d.id]} × B/. {d.label} {d.kind === "moneda" ? "(moneda)" : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      {moves.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Movimientos registrados a mano</p>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card px-3">
            {moves.map((m) => (
              <MoveRow
                key={m.id}
                mv={{ ...m, kind: m.type, in: MOVE_TYPES[m.type].in, verified: true, label: `${MOVE_TYPES[m.type].label}${m.ref ? ` · ${m.ref}` : ""}`, note: m.reason }}
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Fact({ label, children }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
