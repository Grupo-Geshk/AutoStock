// Devoluciones y garantías, en los dos sentidos:
// - Del cliente al local: se recibe (Cuarentena) → se resuelve con el cliente (nota de
//   crédito, cambio por otra igual o no procede) → se verifica por dentro (¿es defecto
//   de fábrica y se reclama al proveedor? ¿fue error del local y la pieza sirve? → se
//   reintegra al stock; si no sirve → baja aprobada por Administración) → cerrada.
// - Del local al proveedor: garantías y devoluciones que se envían y su respuesta.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, SearchCheck, ShieldAlert, FileMinus, Truck, Undo2, Check, Repeat, Ban, PackageCheck, ClipboardCheck, Send, CircleSlash, Receipt } from "lucide-react";
import { useDemo, creditAmount, findUnit, defaultCodeFor, RETURN_STATUS, CLAIM_STATUS, PACK, available } from "@/store/DemoStore";
import { UnitChips, UnitButton } from "@/components/inventory/Units";
import Combobox, { productOptions } from "@/components/ui/Combobox";
import { money, fmtDateTime, fmtDate } from "@/lib/format";
import { Card, Segmented, RuleNote, Pill, EmptyState } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { useRole } from "@/lib/role";

const KIND = { devolucion: "Devolución", garantia: "Garantía" };
const CREDIT = {
  por_aprobar: ["amber", "Nota de crédito por aprobar"],
  emitida: ["green", "Nota de crédito emitida"],
  rechazada: ["red", "Nota de crédito rechazada"],
};
const CLIENT_HOW = {
  nota: { label: "Nota de crédito", text: "Se le devuelve el dinero. La nota la aprueba Administración.", icon: FileMinus },
  cambio: { label: "Cambio por otra igual", text: "Se le entrega otra unidad igual de la zona Principal, la que llegó primero.", icon: Repeat },
  no_procede: { label: "No procede", text: "No aplica devolución ni garantía: se le regresa su misma pieza y se cierra.", icon: Ban },
};
const CAUSE = {
  fabrica: { label: "Defecto de fábrica", text: "La pieza vino mala. Se puede pedir garantía al proveedor." },
  local: { label: "Error del local", text: "Se vendió la pieza equivocada, se instaló mal o se dio mala información." },
  cliente: { label: "El cliente no la necesitó", text: "Compró de más o cambió de opinión; la pieza no tiene falla." },
};
const OUTCOME = {
  garantia: "Garantía pedida al proveedor",
  reintegrar: "Sirve: se reintegró al stock",
  baja: "No sirve: dada de baja",
};
const STEPS = ["Recibida", "Con el cliente", "Verificación", "Cerrada"];
const stepOf = (r) => ({ recibida: 0, por_verificar: 2, en_garantia: 3, cerrada: 4 })[r.status] ?? 0;
const supplierOf = (c, p) => c.supplierId ?? p?.suppliers?.[0] ?? null;

export default function Returns() {
  const { state } = useDemo();
  const [params, setParams] = useSearchParams();
  const side = params.get("lado") === "proveedor" ? "proveedor" : "cliente";
  const presetSale = params.get("venta");
  const [creating, setCreating] = useState(!!presetSale);
  const claims = state.supplierClaims || [];
  const openClaims = claims.filter((c) => ["por_enviar", "enviada"].includes(c.status)).length;
  const openReturns = state.returns.filter((r) => r.status !== "cerrada").length;

  const setSide = (v) => setParams(v === "cliente" ? {} : { lado: v }, { replace: true });
  const closeNew = () => {
    setCreating(false);
    if (presetSale) setParams({}, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Segmented
          value={side}
          onChange={setSide}
          options={[
            { value: "cliente", label: "Del cliente al local", count: openReturns },
            { value: "proveedor", label: "Del local al proveedor", count: openClaims },
          ]}
        />
        {side === "cliente" ? (
          <button className={modalStyles.primary} onClick={() => setCreating(true)}>
            <Plus size={16} /> Registrar devolución
          </button>
        ) : (
          <NewClaimButton />
        )}
      </div>
      {side === "cliente" ? <ClientReturns /> : <SupplierClaims />}
      {creating && <NewReturn open onClose={closeNew} presetSale={presetSale} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Del cliente al local
// ---------------------------------------------------------------------------
function ClientReturns() {
  const { state } = useDemo();
  const [filter, setFilter] = useState("abiertas");
  const FILTERS = {
    abiertas: (r) => r.status !== "cerrada",
    recibida: (r) => r.status === "recibida",
    por_verificar: (r) => r.status === "por_verificar",
    en_garantia: (r) => r.status === "en_garantia",
    cerrada: (r) => r.status === "cerrada",
    todas: () => true,
  };
  const count = (k) => state.returns.filter(FILTERS[k]).length;
  const list = state.returns.filter(FILTERS[filter]);
  return (
    <>
      <Segmented
        value={filter}
        onChange={setFilter}
        options={[
          { value: "abiertas", label: "Abiertas", count: count("abiertas") },
          { value: "recibida", label: "Por resolver", count: count("recibida") },
          { value: "por_verificar", label: "Por verificar", count: count("por_verificar") },
          { value: "en_garantia", label: "En garantía", count: count("en_garantia") },
          { value: "cerrada", label: "Cerradas", count: count("cerrada") },
          { value: "todas", label: "Todas", count: state.returns.length },
        ]}
      />
      <RuleNote>
        Lo devuelto entra a Cuarentena y no se vende. Primero se resuelve con el cliente (nota de crédito, cambio o no procede). Después se
        verifica por dentro: si es defecto de fábrica se pide garantía al proveedor; si fue un error del local y la pieza sirve, se reintegra al
        stock; si no sirve, se da de baja. La verificación la hace solo Administración.
      </RuleNote>
      {list.length === 0 ? (
        <EmptyState icon={Undo2} title="Sin devoluciones" text="No hay devoluciones en este filtro." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((r, i) => (
            <ReturnCard key={r.id} r={r} i={i} />
          ))}
        </div>
      )}
    </>
  );
}

function Steps({ at }) {
  return (
    <ol className="flex items-center gap-1" aria-label="Avance">
      {STEPS.map((s, i) => {
        const done = i < at;
        const now = i === at;
        return (
          <li key={s} className="flex flex-1 flex-col gap-1">
            <span className={`h-1.5 rounded-full ${done ? "bg-brand" : now ? "bg-signal" : "bg-muted"}`} aria-hidden="true" />
            <span className={`text-[11px] ${now ? "font-semibold text-foreground" : done ? "text-foreground/80" : "text-muted-foreground"}`}>
              {done && <Check size={10} className="-mt-0.5 mr-0.5 inline" aria-hidden="true" />}
              {s}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function ReturnCard({ r, i }) {
  const { state, productById, clientById } = useDemo();
  const { can } = useRole();
  const [modal, setModal] = useState(null); // cliente | verificar
  const p = productById[r.productId];
  const [tone, label] = RETURN_STATUS[r.status] ?? ["neutral", r.status];
  const claim = r.claimId && (state.supplierClaims || []).find((c) => c.id === r.claimId);
  const canAct = can.page("devoluciones");

  return (
    <Card className="animate-enter flex flex-col gap-4 p-5" style={{ "--i": i }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="code font-semibold">{r.id}</span>
            <span className="text-muted-foreground">· {KIND[r.kind]} de</span>
            <Link to={`/app/ventas?doc=${r.saleId}`} className="code text-brand hover:underline">{r.saleId}</Link>
          </div>
          <h2 className="mt-1 font-sans text-base font-semibold text-foreground">
            {r.qty} × {p?.name}
          </h2>
          {r.unitIds?.length > 0 && (
            <p className="mt-0.5 flex flex-wrap gap-1.5 text-xs">
              {r.unitIds.map((u) => (
                <UnitButton key={u} uid={u} className="code rounded-md bg-muted px-1.5 py-0.5 font-semibold text-foreground hover:text-brand">{u}</UnitButton>
              ))}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {clientById[r.clientId]?.name} · {fmtDateTime(r.date)} · recibió {r.by}
          </p>
        </div>
        <Pill tone={tone}>{label}</Pill>
      </div>

      <Steps at={stepOf(r)} />

      <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
        <span className="text-muted-foreground">Lo que dijo el cliente: </span>
        {r.reason}
      </p>

      <dl className="space-y-1.5 text-sm">
        {r.client && (
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-muted-foreground">Al cliente</dt>
            <dd>
              {CLIENT_HOW[r.client.how]?.label}
              {r.client.units?.length > 0 && <span className="text-muted-foreground"> · se le dio <span className="code">{r.client.units.join(", ")}</span></span>}
              {r.client.by && <span className="text-muted-foreground"> · {r.client.by}</span>}
            </dd>
          </div>
        )}
        {r.credit && (
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-muted-foreground">Nota de crédito</dt>
            <dd>
              <Pill tone={CREDIT[r.credit.status][0]}>{CREDIT[r.credit.status][1]} · {money(creditAmount(r))}</Pill>
            </dd>
          </div>
        )}
        {r.verification && (
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-muted-foreground">Verificación</dt>
            <dd>
              {CAUSE[r.verification.cause]?.label} · {OUTCOME[r.verification.outcome]}
              {r.verification.by && <span className="text-muted-foreground"> · {r.verification.by}</span>}
              {r.verification.note && <span className="block text-xs text-muted-foreground">{r.verification.note}</span>}
            </dd>
          </div>
        )}
        {claim && (
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-muted-foreground">Proveedor</dt>
            <dd>
              <Link to="/app/devoluciones?lado=proveedor" className="code font-semibold text-brand hover:underline">{claim.id}</Link> · {CLAIM_STATUS[claim.status][1]}
            </dd>
          </div>
        )}
      </dl>

      {canAct && (
        <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          {r.status === "recibida" && (
            <button className={`${modalStyles.primary} h-9 px-3`} onClick={() => setModal("cliente")}>
              <Receipt size={15} /> Resolver con el cliente
            </button>
          )}
          {r.status === "por_verificar" &&
            (can.approve ? (
              <button className={`${modalStyles.primary} h-9 px-3`} onClick={() => setModal("verificar")}>
                <ClipboardCheck size={15} /> Verificar la pieza
              </button>
            ) : (
              <span className="text-sm text-muted-foreground">La verificación la hace Administración</span>
            ))}
          {r.credit?.status === "por_aprobar" && (
            <Link to="/app/aprobaciones" className={`${modalStyles.secondary} h-9 px-3`}>Nota en aprobaciones</Link>
          )}
        </div>
      )}

      {modal === "cliente" && <ResolveClientModal r={r} onClose={() => setModal(null)} />}
      {modal === "verificar" && can.approve && <VerifyModal r={r} onClose={() => setModal(null)} />}
    </Card>
  );
}

// Paso 2: qué se le da al cliente
function ResolveClientModal({ r, onClose }) {
  const { dispatch, productById } = useDemo();
  const { user } = useRole();
  const p = productById[r.productId];
  const [how, setHow] = useState(r.kind === "garantia" ? "cambio" : "nota");
  const [note, setNote] = useState("");
  const stockA = p ? available(p) : 0;
  const blocked = (how === "cambio" && stockA < r.qty) || ((how === "nota" || how === "no_procede") && note.trim().length < 4);

  return (
    <Modal
      open
      onClose={onClose}
      closeOnBackdrop={false}
      title={`Resolver con el cliente · ${r.id}`}
      description={`${r.qty} × ${p?.name} · venta ${r.saleId}`}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={blocked}
            onClick={() => {
              dispatch({ type: "resolveReturnClient", id: r.id, how, note: note.trim(), by: user, ...(how === "no_procede" ? { unitIds: r.unitIds } : {}) });
              onClose();
            }}
          >
            {how === "no_procede" ? "Cerrar: no procede" : "Confirmar y pasar a verificación"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-2" role="radiogroup" aria-label="Qué se le da al cliente">
          {Object.entries(CLIENT_HOW).map(([k, o]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={how === k}
              onClick={() => setHow(k)}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${how === k ? "border-brand bg-brand-muted/50" : "border-border hover:bg-muted/50"}`}
            >
              <o.icon size={18} className={how === k ? "mt-0.5 text-brand" : "mt-0.5 text-muted-foreground"} aria-hidden="true" />
              <span>
                <span className="block font-semibold">{o.label}</span>
                <span className="block text-sm text-muted-foreground">{o.text}</span>
              </span>
            </button>
          ))}
        </div>
        {how === "nota" && <p className="text-sm">Crédito: <strong>{money(creditAmount(r))}</strong> con ITBMS.</p>}
        {how === "cambio" && (stockA < r.qty ? <RuleNote tone="amber">Solo hay {stockA} disponibles en mostrador. Ofrece nota de crédito o un pedido especial.</RuleNote> : <p className="text-sm text-muted-foreground">Hay {stockA} disponibles en mostrador.</p>)}
        {how !== "cambio" && (
          <ModalField label={how === "nota" ? "Motivo de la nota" : "¿Por qué no procede?"}>
            <textarea className={modalStyles.textarea} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={how === "nota" ? "Ej.: no era la medida, se devuelve el dinero" : "Ej.: la pieza fue mal instalada por un tercero"} />
          </ModalField>
        )}
      </div>
    </Modal>
  );
}

// Paso 3: verificación interna
function VerifyModal({ r, onClose }) {
  const { state, dispatch, productById } = useDemo();
  const { user } = useRole();
  const p = productById[r.productId];
  const unit = r.unitIds?.[0] && findUnit(state, r.unitIds[0]);
  const [cause, setCause] = useState(r.kind === "garantia" ? "fabrica" : "cliente");
  const [claim, setClaim] = useState(true); // con defecto de fábrica: ¿se reclama?
  const [works, setWorks] = useState(null);
  const [checks, setChecks] = useState({ funciona: false, completa: false });
  const [pack, setPack] = useState("cerrada");
  const [code, setCode] = useState(p ? defaultCodeFor(p, "A") : "");
  const [note, setNote] = useState("");
  const [supplierId, setSupplierId] = useState(unit?.lot?.supplierId ?? p?.suppliers?.[0] ?? "");

  const outcome = cause === "fabrica" && claim ? "garantia" : works === true ? "reintegrar" : works === false ? "baja" : null;
  const validCode = /^A-\d{2}-\d+$/.test(code.trim().toUpperCase());
  const ready =
    outcome === "garantia" ? !!supplierId : outcome === "reintegrar" ? checks.funciona && checks.completa && validCode : outcome === "baja" ? note.trim().length >= 4 : false;

  const Choice = ({ on, onClick, children, sub }) => (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className={`flex-1 rounded-xl border p-3 text-left text-sm transition-colors ${on ? "border-brand bg-brand-muted/50" : "border-border hover:bg-muted/50"}`}>
      <span className="block font-semibold">{children}</span>
      {sub && <span className="block text-xs text-muted-foreground">{sub}</span>}
    </button>
  );

  return (
    <Modal
      open
      onClose={onClose}
      closeOnBackdrop={false}
      size="lg"
      title={`Verificar la pieza · ${r.id}`}
      description={`${r.qty} × ${p?.name} · el cliente dijo: ${r.reason}`}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={outcome === "baja" ? modalStyles.danger : modalStyles.primary}
            disabled={!ready}
            onClick={() => {
              dispatch({ type: "verifyReturn", id: r.id, cause, works: outcome === "garantia" ? false : works, outcome, note: note.trim(), code: code.trim().toUpperCase(), pack, supplierId, by: user, unitIds: r.unitIds });
              onClose();
            }}
          >
            {outcome === "garantia" ? (
              <><Truck size={16} /> Pedir garantía al proveedor</>
            ) : outcome === "reintegrar" ? (
              <><PackageCheck size={16} /> Reintegrar al stock</>
            ) : outcome === "baja" ? (
              <><CircleSlash size={16} /> Dar de baja</>
            ) : (
              "Completa la verificación"
            )}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <section>
          <h3 className="mb-2 text-sm font-semibold">1. ¿Por qué volvió?</h3>
          <div className="flex flex-col gap-2 sm:flex-row" role="radiogroup" aria-label="Causa">
            {Object.entries(CAUSE).map(([k, c]) => (
              <Choice key={k} on={cause === k} onClick={() => setCause(k)} sub={c.text}>{c.label}</Choice>
            ))}
          </div>
        </section>

        {cause === "fabrica" && (
          <section>
            <h3 className="mb-2 text-sm font-semibold">2. ¿Se pide garantía al proveedor?</h3>
            <div className="flex flex-col gap-2 sm:flex-row" role="radiogroup" aria-label="Garantía al proveedor">
              <Choice on={claim} onClick={() => setClaim(true)} sub="La pieza sigue en Cuarentena hasta enviarla.">Sí, pedir garantía</Choice>
              <Choice on={!claim} onClick={() => setClaim(false)} sub="Por ejemplo, venció la garantía del proveedor.">No es necesario</Choice>
            </div>
            {claim && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Combobox
                  label="Proveedor"
                  placeholder="Escribe el proveedor…"
                  items={state.suppliers.map((s) => ({ value: s.id, label: s.name }))}
                  value={supplierId}
                  onChange={setSupplierId}
                  hint={unit?.lot?.supplierId ? `Esta unidad vino del grupo ${unit.lot.id}${unit.lot.poId ? ` (${unit.lot.poId})` : ""}.` : undefined}
                />
                <ModalField label="Detalle para el proveedor (opcional)">
                  <input className={modalStyles.input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: chirrido al frenar, pastilla cristalizada" />
                </ModalField>
              </div>
            )}
          </section>
        )}

        {!(cause === "fabrica" && claim) && (
          <section>
            <h3 className="mb-2 text-sm font-semibold">{cause === "fabrica" ? "3" : "2"}. ¿La pieza sigue sirviendo?</h3>
            <div className="flex flex-col gap-2 sm:flex-row" role="radiogroup" aria-label="La pieza sirve">
              <Choice on={works === true} onClick={() => setWorks(true)} sub="Se revisa y vuelve a la venta.">Sí, sirve</Choice>
              <Choice on={works === false} onClick={() => setWorks(false)} sub="Sale de Cuarentena como baja.">No sirve</Choice>
            </div>
          </section>
        )}

        {outcome === "reintegrar" && (
          <section className="space-y-3 rounded-xl border border-border p-4">
            <h3 className="text-sm font-semibold">Reintegro al stock</h3>
            <div className="space-y-2 text-sm">
              {[
                ["funciona", "Revisada: funciona y no tiene daños"],
                ["completa", "Completa: con todas sus partes y accesorios"],
              ].map(([k, l]) => (
                <label key={k} className="flex items-center gap-2">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={checks[k]} onChange={(e) => setChecks((c) => ({ ...c, [k]: e.target.checked }))} />
                  {l}
                </label>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <ModalField label="Empaque">
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(PACK).map(([k, v]) => (
                    <button key={k} type="button" aria-pressed={pack === k} onClick={() => setPack(k)} className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${pack === k ? "border-brand bg-brand text-brand-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
                      {v.label}
                    </button>
                  ))}
                </div>
              </ModalField>
              <ModalField label="Ubicación en Principal" hint={code && !validCode ? "Formato: A-01-2" : "Donde se guarda; se puede cambiar."}>
                <input className={`${modalStyles.input} code`} value={code} onChange={(e) => setCode(e.target.value)} />
              </ModalField>
            </div>
            <ModalField label="Nota (opcional)">
              <input className={modalStyles.input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: el vendedor entregó la medida equivocada" />
            </ModalField>
          </section>
        )}

        {outcome === "baja" && (
          <ModalField label="¿Qué tiene la pieza?">
            <textarea className={modalStyles.textarea} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: se dañó la rosca al instalarla" />
          </ModalField>
        )}

        {outcome && (
          <RuleNote tone={outcome === "baja" ? "amber" : undefined}>
            {outcome === "garantia" && "Se abre una garantía en «Del local al proveedor». La pieza sigue en Cuarentena hasta que se envíe."}
            {outcome === "reintegrar" && `La pieza pasa de Cuarentena a ${code.toUpperCase() || "Principal"} y vuelve a estar a la venta, en su mismo grupo.`}
            {outcome === "baja" && "La pieza sale de Cuarentena como baja, aprobada por ti. Queda registrado el motivo."}
          </RuleNote>
        )}
      </div>
    </Modal>
  );
}

function NewReturn({ open, onClose, presetSale }) {
  const { state, dispatch, productById, clientById } = useDemo();
  const { user } = useRole();
  const sales = state.sales.filter((s) => s.status === "facturada");
  const [saleId, setSaleId] = useState(sales.some((s) => s.id === presetSale) ? presetSale : sales[0]?.id);
  const sale = sales.find((s) => s.id === saleId);
  const lines = sale?.lines.filter((l) => l.productId) ?? [];
  const [pid, setPid] = useState("");
  const line = lines.find((l) => l.productId === pid) ?? lines[0];
  const [qty, setQty] = useState(1);
  const [kind, setKind] = useState("devolucion");
  const [reason, setReason] = useState("");
  // Unidades exactas que salieron en esa venta (las que siguen fuera del local)
  const sold = (line?.picks ?? []).flatMap((k) => k.units ?? []).map((u) => findUnit(state, u)?.unit).filter((u) => u && !u.place);
  const [unitIds, setUnitIds] = useState([]);
  useEffect(() => setUnitIds([]), [saleId, line?.productId]);
  const byUnit = sold.length > 0;
  const n = byUnit ? unitIds.length : Math.min(qty, line?.qty ?? 1);
  const preset = presetSale && saleId === presetSale;

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      size="lg"
      title="Registrar devolución o garantía"
      description={preset ? `Desde la venta ${presetSale} · ${clientById[sale?.clientId]?.name ?? ""}` : "Se busca la venta original. La pieza entra a Cuarentena."}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={!line || !reason.trim() || n < 1}
            onClick={() => {
              dispatch({
                type: "addReturn",
                ret: { saleId, clientId: sale.clientId, productId: line.productId, qty: n, price: line.price, kind, reason: reason.trim(), by: user, ...(byUnit ? { unitIds } : {}) },
              });
              onClose();
            }}
          >
            <SearchCheck size={16} /> Recibir la pieza
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Combobox
          label="Venta original"
          placeholder="Número de venta o cliente"
          items={sales.map((s) => ({ value: s.id, label: `${s.id} · ${clientById[s.clientId]?.name ?? "Cliente"}`, sub: fmtDate(s.date), keywords: (s.lines || []).map((l) => productById[l.productId]?.name).filter(Boolean) }))}
          value={saleId}
          onChange={(v) => {
            if (!v) return;
            setSaleId(v);
            setPid("");
          }}
        />
        <Combobox
          label="Pieza"
          placeholder="Escribe la pieza…"
          items={lines.map((l) => ({ value: l.productId, label: productById[l.productId]?.name ?? "Pieza", sub: `${l.qty} vendidas · ${money(l.price)} c/u` }))}
          value={line?.productId ?? ""}
          onChange={(v) => v && setPid(v)}
        />
        {byUnit ? (
          <div className="sm:col-span-2">
            <span className={modalStyles.label}>¿Cuál unidad devuelve?</span>
            <p className="mb-2 text-xs text-muted-foreground">Las que salieron en esta venta. Vuelve a su propio grupo, en Cuarentena, y se sabe de qué compra vino.</p>
            <UnitChips units={sold} selected={unitIds} onToggle={(u) => setUnitIds((x) => (x.includes(u) ? x.filter((y) => y !== u) : [...x, u]))} />
          </div>
        ) : (
          <ModalField label="Cantidad" hint="Venta anterior al registro por unidad: se devuelve por cantidad.">
            <input type="number" min={1} max={line?.qty ?? 1} className={modalStyles.input} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(line?.qty ?? 1, +e.target.value)))} />
          </ModalField>
        )}
        <fieldset>
          <legend className={modalStyles.label}>Tipo</legend>
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: "devolucion", label: "Devolución" },
              { value: "garantia", label: "Garantía" },
            ]}
          />
        </fieldset>
        <ModalField label="Lo que dice el cliente" className="sm:col-span-2">
          <textarea className={modalStyles.textarea} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: no era la medida, falla al instalar" />
        </ModalField>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Del local al proveedor
// ---------------------------------------------------------------------------
function SupplierClaims() {
  const { state } = useDemo();
  const [filter, setFilter] = useState("abiertas");
  const claims = state.supplierClaims || [];
  const FILTERS = {
    abiertas: (c) => ["por_enviar", "enviada"].includes(c.status),
    cerradas: (c) => !["por_enviar", "enviada"].includes(c.status),
    todas: () => true,
  };
  const list = claims.filter(FILTERS[filter]);
  return (
    <>
      <Segmented
        value={filter}
        onChange={setFilter}
        options={[
          { value: "abiertas", label: "Abiertas", count: claims.filter(FILTERS.abiertas).length },
          { value: "cerradas", label: "Respondidas", count: claims.filter(FILTERS.cerradas).length },
          { value: "todas", label: "Todas", count: claims.length },
        ]}
      />
      <RuleNote>
        Garantías y devoluciones que el local hace a sus proveedores: piezas que vinieron con defecto de fábrica (de un cliente o desde la
        recepción). Al enviarla, la pieza sale de Cuarentena. Si el proveedor la repone, entra como grupo nuevo a la venta.
      </RuleNote>
      {list.length === 0 ? (
        <EmptyState icon={Truck} title="Sin garantías con proveedores" text="No hay nada en este filtro." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((c, i) => (
            <ClaimCard key={c.id} c={c} i={i} />
          ))}
        </div>
      )}
    </>
  );
}

function ClaimCard({ c, i }) {
  const { dispatch, productById, supplierById } = useDemo();
  const { user, can } = useRole();
  const [answering, setAnswering] = useState(false);
  const p = productById[c.productId];
  const supplier = supplierById[supplierOf(c, p)]?.name ?? "Proveedor por definir";
  const [tone, label] = CLAIM_STATUS[c.status] ?? ["neutral", c.status];
  const canAct = can.page("devoluciones");
  return (
    <Card className="animate-enter flex flex-col gap-3 p-5" style={{ "--i": i }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="code font-semibold">{c.id}</span>
            <span className="text-muted-foreground">· Garantía a {supplier}</span>
          </div>
          <h2 className="mt-1 font-sans text-base font-semibold text-foreground">
            {c.qty} × {p?.name}
          </h2>
          {c.unitIds?.length > 0 && (
            <p className="mt-0.5 flex flex-wrap gap-1.5 text-xs">
              {c.unitIds.map((u) => (
                <UnitButton key={u} uid={u} className="code rounded-md bg-muted px-1.5 py-0.5 font-semibold text-foreground hover:text-brand">{u}</UnitButton>
              ))}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {fmtDateTime(c.date)} · {c.by}
            {c.returnId && <> · viene de la devolución <span className="code">{c.returnId}</span></>}
          </p>
        </div>
        <Pill tone={tone}>{label}</Pill>
      </div>
      <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm">{c.reason}</p>
      {c.sentAt && <p className="text-xs text-muted-foreground">Enviada el {fmtDate(c.sentAt)}{c.sentBy ? ` por ${c.sentBy}` : ""}{c.answeredAt ? ` · respondió el ${fmtDate(c.answeredAt)}` : ""}</p>}
      {canAct && ["por_enviar", "enviada"].includes(c.status) && (
        <div className="mt-auto flex flex-wrap justify-end gap-2 border-t border-border pt-3">
          {c.status === "por_enviar" && (
            <button className={`${modalStyles.primary} h-9 px-3`} onClick={() => dispatch({ type: "claimSend", id: c.id, by: user, unitIds: c.unitIds })}>
              <Send size={15} /> Enviar al proveedor
            </button>
          )}
          {c.status === "enviada" && (
            <button className={`${modalStyles.primary} h-9 px-3`} onClick={() => setAnswering(true)}>
              <Check size={15} /> Registrar respuesta
            </button>
          )}
        </div>
      )}
      {answering && <AnswerModal c={c} p={p} supplier={supplier} onClose={() => setAnswering(false)} />}
    </Card>
  );
}

function AnswerModal({ c, p, supplier, onClose }) {
  const { dispatch } = useDemo();
  const { user } = useRole();
  const [answer, setAnswer] = useState("repuso");
  const [note, setNote] = useState("");
  const OPTS = {
    repuso: ["Repuso la pieza", `Entran ${c.qty} a la zona Principal como grupo nuevo (reposición de garantía).`],
    credito: ["Dio nota de crédito", "No entra pieza; queda el saldo a favor con el proveedor."],
    rechazo: ["Rechazó la garantía", "No repone ni acredita. Queda registrado el motivo."],
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Respuesta de ${supplier}`}
      description={`${c.id} · ${c.qty} × ${p?.name}`}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={answer === "rechazo" && note.trim().length < 4}
            onClick={() => {
              dispatch({ type: "claimAnswer", id: c.id, answer, note: note.trim(), by: user });
              onClose();
            }}
          >
            Guardar respuesta
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {Object.entries(OPTS).map(([k, [l, t]]) => (
          <button key={k} type="button" role="radio" aria-checked={answer === k} onClick={() => setAnswer(k)} className={`w-full rounded-xl border p-3 text-left ${answer === k ? "border-brand bg-brand-muted/50" : "border-border hover:bg-muted/50"}`}>
            <span className="block font-semibold">{l}</span>
            <span className="block text-sm text-muted-foreground">{t}</span>
          </button>
        ))}
        <ModalField label={answer === "rechazo" ? "Motivo del rechazo" : "Nota (opcional)"}>
          <input className={modalStyles.input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: número de nota de crédito, guía de envío" />
        </ModalField>
      </div>
    </Modal>
  );
}

// Garantía al proveedor sin devolución de cliente (p. ej. llegó dañada en la recepción)
function NewClaimButton() {
  const { state, dispatch } = useDemo();
  const { user } = useRole();
  const [open, setOpen] = useState(false);
  const inC = useMemo(() => state.products.filter((p) => p.stock.C > 0), [state.products]);
  const [pid, setPid] = useState("");
  const p = inC.find((x) => x.id === pid);
  const units = p ? (p.lots || []).flatMap((lot) => (lot.units || []).filter((u) => u.zone === "C").map((u) => ({ ...u, lot }))) : [];
  const [unitIds, setUnitIds] = useState([]);
  const [supplierId, setSupplierId] = useState("");
  const [reason, setReason] = useState("");
  useEffect(() => {
    setUnitIds([]);
    setSupplierId(p?.suppliers?.[0] ?? "");
  }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => {
    setOpen(false);
    setPid("");
    setReason("");
  };
  return (
    <>
      <button className={modalStyles.primary} onClick={() => setOpen(true)}>
        <Plus size={16} /> Nueva garantía al proveedor
      </button>
      {open && (
        <Modal
          open
          onClose={close}
          closeOnBackdrop={false}
          size="lg"
          title="Nueva garantía al proveedor"
          description="Para piezas en Cuarentena que vinieron con defecto (por ejemplo, dañadas al recibir la compra)."
          footer={
            <>
              <button className={modalStyles.secondary} onClick={close}>Cancelar</button>
              <button
                className={modalStyles.primary}
                disabled={!p || !unitIds.length || !supplierId || reason.trim().length < 4}
                onClick={() => {
                  dispatch({ type: "addSupplierClaim", claim: { productId: p.id, qty: unitIds.length, unitIds, supplierId, reason: reason.trim(), by: user } });
                  for (const u of unitIds) dispatch({ type: "unitClaim", unitId: u, by: user, reason: reason.trim(), fromReturn: true });
                  close();
                }}
              >
                <ShieldAlert size={16} /> Crear garantía
              </button>
            </>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Combobox className="sm:col-span-2" label="Pieza en Cuarentena" placeholder="Nombre o código" items={productOptions(inC).map((o) => ({ ...o, sub: `${inC.find((x) => x.id === o.value).stock.C} en Cuarentena · ${o.sub}` }))} value={pid} onChange={setPid} />
            {p && (
              <div className="sm:col-span-2">
                <span className={modalStyles.label}>¿Cuáles unidades?</span>
                <div className="mt-1.5">
                  <UnitChips units={units} selected={unitIds} onToggle={(u) => setUnitIds((x) => (x.includes(u) ? x.filter((y) => y !== u) : [...x, u]))} />
                </div>
              </div>
            )}
            <Combobox label="Proveedor" placeholder="Escribe el proveedor…" items={state.suppliers.map((s) => ({ value: s.id, label: s.name }))} value={supplierId} onChange={setSupplierId} />
            <ModalField label="Qué tiene">
              <input className={modalStyles.input} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: llegó con la caja golpeada" />
            </ModalField>
          </div>
        </Modal>
      )}
    </>
  );
}
