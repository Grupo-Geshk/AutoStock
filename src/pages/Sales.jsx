import DecimalInput from "@/components/ui/DecimalInput";
import Combobox from "@/components/ui/Combobox";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Receipt, Printer, Truck, ChevronRight, Trash2, BadgeCheck, PackageCheck, Ban, Wallet, MessageCircle, Undo2, Send, ThumbsUp, Check, X } from "lucide-react";
import { useDemo, lineTotals, available } from "@/store/DemoStore";
import { QUOTE_STEPS, REJECT_REASONS, payStage, paidOf, shortages } from "@/lib/quotes";
import { openSession } from "@/lib/cash";
import { SendDocModal } from "@/components/sales/InvoiceShare";
import { money, fmtDate, fmtDateTime } from "@/lib/format";
import { Card, Table, Td, Segmented, StatusPill, CompatPill, compatSummary, RuleNote, EmptyState, SearchInput } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { MarginPill, MarginLegend } from "@/lib/margin";
import { useRole } from "@/lib/role";
import { ClientDocument } from "@/pages/QuoteEditor";
import InvoiceMatrix, { useDocFormat, DocFormatSwitch } from "@/components/sales/InvoiceMatrix";
import InvoiceShare from "@/components/sales/InvoiceShare";
import { LotPickModal } from "@/components/inventory/Lots";

import { KeyLink } from "@/components/catalog/Brands";
export default function Sales() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "ventas";
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Segmented
          value={tab}
          onChange={(v) => setParams({ tab: v }, { replace: true })}
          options={[
            { value: "ventas", label: "Ventas y cotizaciones" },
            { value: "pedidos", label: "Pedidos especiales" },
          ]}
        />
        {tab === "ventas" && (
          <Link to="/app/ventas/nueva" className={modalStyles.primary}>
            <Plus size={16} /> Nueva cotización
          </Link>
        )}
      </div>
      {tab === "ventas" ? <SalesList params={params} setParams={setParams} /> : <SpecialOrders />}
    </div>
  );
}

const FILTERS = [
  { value: "", label: "Todas", test: () => true },
  { value: "borrador", label: "Borradores", test: (s) => ["borrador", "precio_por_autorizar"].includes(s.status) },
  { value: "enviada", label: "Enviadas", test: (s) => s.status === "enviada" },
  { value: "aprobada", label: "Aprobadas", test: (s) => s.status === "aprobada" },
  { value: "facturada", label: "Facturadas", test: (s) => s.status === "facturada" },
  { value: "perdidas", label: "Rechazadas y vencidas", test: (s) => ["rechazada", "vencida"].includes(s.status) },
];

function SalesList({ params, setParams }) {
  const { state, clientById, productById } = useDemo();
  const status = params.get("estado") || "";
  const openId = params.get("doc");
  const [q, setQ] = useState("");

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.value, state.sales.filter(f.test).length])), [state.sales]);
  const filter = FILTERS.find((f) => f.value === status) || FILTERS[0];

  const list = state.sales.filter((s) => {
    if (!filter.test(s)) return false;
    // También por la llave de cualquiera de sus ítems
    if (q && !`${s.id} ${clientById[s.clientId]?.name} ${s.lines.map((l) => productById[l.productId]?.sku || "").join(" ")}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    v ? next.set(k, v) : next.delete(k);
    setParams(next, { replace: true });
  };

  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="Documento, cliente o llave" className="lg:w-72" />
        <Segmented value={status} onChange={(v) => setParam("estado", v)} options={FILTERS.map((f) => ({ ...f, count: counts[f.value] || 0 }))} />
      </div>

      {list.length === 0 ? (
        <EmptyState icon={Receipt} title="Nada por aquí" text="No hay documentos con ese estado." />
      ) : (
        <>
        {/* Móvil: lista compacta */}
        <Card className="divide-y divide-border sm:hidden">
          {list.map((s) => (
            <button key={s.id} onClick={() => setParam("doc", s.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left">
              <span className="min-w-0 flex-1">
                <span className="code font-semibold">{s.id}</span>
                <span className="block truncate text-sm font-medium">{clientById[s.clientId]?.name}</span>
                <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                  {fmtDateTime(s.date)}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="font-semibold tabular-nums">{money(lineTotals(s.lines, s.discount).total)}</span>
                <StatusPill status={s.status} context="venta" />
              </span>
            </button>
          ))}
        </Card>
        <Table className="hidden sm:block" head={["Documento", "Cliente", "Fecha", "Estado", { label: "Total", className: "text-right" }, ""]}>
          {list.map((s) => (
            <tr key={s.id} className="cursor-pointer hover:bg-muted/40" onClick={() => setParam("doc", s.id)}>
              <Td>
                <button type="button" className="code font-semibold text-foreground hover:text-brand" onClick={(e) => (e.stopPropagation(), setParam("doc", s.id))}>
                  {s.id}
                </button>
                <span className="block text-xs text-muted-foreground">{s.id.startsWith("C-") ? "Cotización" : "Venta"} · {s.seller}</span>
              </Td>
              <Td className="font-medium">{clientById[s.clientId]?.name}</Td>
              <Td className="text-muted-foreground whitespace-nowrap">{fmtDateTime(s.date)}</Td>
              <Td><StatusPill status={s.status} context="venta" /></Td>
              <Td className="text-right font-semibold tabular-nums whitespace-nowrap">{money(lineTotals(s.lines, s.discount).total)}</Td>
              <Td className="text-right"><ChevronRight size={16} className="inline text-muted-foreground" /></Td>
            </tr>
          ))}
        </Table>
        </>
      )}

      <SaleDetail saleId={openId} onClose={() => setParam("doc", "")} />
    </>
  );
}

// Devoluciones y garantías de esta venta, y el acceso para registrar una nueva
function SaleReturns({ sale }) {
  const { state, productById } = useDemo();
  const { can } = useRole();
  const rets = state.returns.filter((r) => r.saleId === sale.id);
  if (!can.page("devoluciones") && !rets.length) return null;
  return (
    <div className="rounded-xl border border-border p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Devolución o garantía</h3>
          <p className="text-xs text-muted-foreground">{rets.length ? `${rets.length} registrada${rets.length > 1 ? "s" : ""} de esta venta` : "El cliente trae una pieza de esta venta."}</p>
        </div>
        {can.page("devoluciones") && (
          <Link to={`/app/devoluciones?venta=${sale.id}`} className={`${modalStyles.secondary} h-9 px-3`}>
            <Undo2 size={15} /> Registrar devolución
          </Link>
        )}
      </div>
      {rets.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {rets.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2">
              <span><span className="code font-semibold">{r.id}</span> · {r.qty} × {productById[r.productId]?.name}</span>
              <StatusPill status={`dv_${r.status}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SaleDetail({ saleId, onClose }) {
  const { state, dispatch, clientById, productById } = useDemo();
  // Al facturar cambia el número (C- → V-): el enlace a la cotización sigue sirviendo
  const sale = state.sales.find((s) => s.id === saleId) || state.sales.find((s) => s.quoteId === saleId);
  const { user } = useRole();
  const [sending, setSending] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [charging, setCharging] = useState(false);
  const [view, setView] = useState("interna");
  const [doc, setDoc] = useState(false);
  const [format, setFormat] = useDocFormat();
  const [picking, setPicking] = useState(false);
  if (!sale) return <Modal open={false} onClose={onClose} />;

  const t = lineTotals(sale.lines, sale.discount);
  const client = clientById[sale.clientId];
  const hasPending = sale.lines.some((l) => l.productId && ["pendiente", "insuficiente", "incompatible"].includes(compatSummary(productById[l.productId])));
  const costOf = (l) => l.cost ?? productById[l.productId]?.cost ?? 0;
  const costTotal = sale.lines.reduce((a, l) => a + l.qty * costOf(l), 0);
  const { can } = useRole();
  const internal = can.costs && view === "interna";
  // Cotización todavía abierta: si el precio del ítem cambió, se ve por su llave
  const quoteOpen = ["borrador", "enviada", "vencida", "precio_por_autorizar"].includes(sale.status);
  const short = ["borrador", "enviada"].includes(sale.status) ? shortages(sale, productById, available) : [];
  const stage = sale.status === "aprobada" ? payStage(sale, t.total) : null;
  const rejectBtn = !sale.payments.length && (
    <button className={`${modalStyles.secondary} mr-auto`} onClick={() => setRejecting(true)}>
      <Ban size={16} /> Rechazar
    </button>
  );
  const approveBtn = (primary) => (
    <button
      className={primary ? modalStyles.primary : modalStyles.secondary}
      disabled={short.length > 0}
      title={short.length ? "No hay stock suficiente para apartar" : "El cliente aceptó: se aparta el stock"}
      onClick={() => dispatch({ type: "approveQuote", saleId: sale.id, by: user })}
    >
      <ThumbsUp size={16} /> {primary ? "Cliente aprobó" : "Aprobó en mostrador"}
    </button>
  );

  const actions = {
    borrador: (
      <>
        {rejectBtn}
        {approveBtn(false)}
        <button className={modalStyles.primary} onClick={() => setSending(true)}>
          <Send size={16} /> Enviar al cliente
        </button>
      </>
    ),
    enviada: (
      <>
        {rejectBtn}
        {approveBtn(true)}
      </>
    ),
    aprobada: (
      <>
        {rejectBtn}
        {stage === "por_cobrar" && (
          <button className={modalStyles.primary} onClick={() => setCharging(true)}>
            <Wallet size={16} /> Cobrar
          </button>
        )}
        {stage === "por_verificar" && (
          <button className={modalStyles.primary} onClick={() => dispatch({ type: "verifyPayments", saleId: sale.id })}>
            <BadgeCheck size={16} /> Confirmar pago recibido
          </button>
        )}
        {stage === "pagada" && (
          <button
            className={modalStyles.primary}
            onClick={() => (sale.lines.some((l) => l.productId) ? setPicking(true) : dispatch({ type: "deliver", saleId: sale.id, by: user }))}
          >
            <PackageCheck size={16} /> Entregar y facturar
          </button>
        )}
      </>
    ),
    facturada: (
      <button className={modalStyles.secondary} onClick={() => window.print()}>
        <Printer size={16} /> Imprimir
      </button>
    ),
  }[sale.status];

  return (
    <>
      <Modal
        open={!!sale && !charging && !doc && !picking && !sending && !rejecting}
        onClose={onClose}
        size={format === "matriz" ? "xl" : "lg"}
        title={`${sale.status === "facturada" ? "Venta" : "Cotización"} ${sale.id}`}
        description={`${client?.name} · ${fmtDateTime(sale.date)} · ${sale.seller}`}
        headerExtra={<StatusPill status={sale.status} context="venta" />}
        footer={actions}
      >
        <div className="space-y-4">
          <QuoteSteps sale={sale} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {can.costs ? (
              <Segmented value={view} onChange={setView} options={[{ value: "interna", label: "Interna (local)" }, { value: "cliente", label: "Para el cliente" }]} />
            ) : (
              <span className="text-sm text-muted-foreground">Precios de venta · tu rol no ve costos</span>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <DocFormatSwitch value={format} onChange={setFormat} />
              <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setDoc(true)}>
                <Printer size={15} /> Documento cliente
              </button>
            </div>
          </div>
          {format === "matriz" ? (
            <>
              <InvoiceMatrix
                title={sale.invoice ? `Factura al CONTADO · ${sale.invoice.number}` : sale.id.startsWith("C-") ? (internal ? "Cotización · uso interno" : "Cotización") : "Venta · pago por verificar"}
                lines={sale.lines}
                productById={productById}
                discount={sale.discount}
                internal={internal}
                minRows={5}
                tone={sale.invoice ? "factura" : "cotizacion"}
                linkKeys
                priceNow={quoteOpen}
              />
              {internal && (
                <p className="flex flex-wrap items-center justify-end gap-3 text-sm">
                  <span className="text-muted-foreground">Costo de las piezas {money(costTotal)}</span>
                  <MarginPill price={t.subtotal} cost={costTotal} />
                </p>
              )}
            </>
          ) : (
          <>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {sale.lines.map((l, i) => {
              const p = productById[l.productId];
              return (
                <li key={i} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-foreground">{p?.name || l.name}</div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {p ? (
                        <>
                          <KeyLink p={p} /> · {p.brand}
                          <CompatPill status={compatSummary(p)} short />
                          {quoteOpen && p.price > 0 && Math.abs(p.price - l.price) >= 0.005 && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800 ring-1 ring-inset ring-amber-600/30">
                              Precio de hoy {money(p.price)} · {p.price > l.price ? "subió" : "bajó"}
                            </span>
                          )}
                        </>
                      ) : (
                        <span>{internal && l.ref && <span className="code">{l.ref} · </span>}Pieza externa{internal && l.supplier ? ` · ${l.supplier}` : ""}</span>
                      )}
                    </div>
                  </div>
                  <div className="text-sm tabular-nums text-muted-foreground sm:w-28 sm:text-right">
                    {l.qty} × {money(l.price)}
                    {internal && <span className="block text-xs">Costo {money(costOf(l))}</span>}
                  </div>
                  {internal && <MarginPill price={l.price} cost={costOf(l)} qty={l.qty} className="self-start sm:self-auto" />}
                  <div className="font-semibold tabular-nums sm:w-28 sm:text-right">{money(l.qty * l.price)}</div>
                </li>
              );
            })}
          </ul>

          {internal && <MarginLegend />}
          <dl className="ml-auto max-w-xs space-y-1.5 text-sm">
            {internal && (
              <>
                <div className="flex justify-between"><dt className="text-muted-foreground">Costo de las piezas</dt><dd className="tabular-nums">{money(costTotal)}</dd></div>
                <div className="flex items-center justify-between border-b border-border pb-1.5"><dt className="text-muted-foreground">Ganancia</dt><dd><MarginPill price={t.subtotal} cost={costTotal} /></dd></div>
              </>
            )}
            {t.discount > 0 && (
              <div className="flex justify-between"><dt className="text-muted-foreground">Descuento especial</dt><dd className="tabular-nums">− {money(t.discount)}</dd></div>
            )}
            <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{money(t.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">ITBMS 7 %</dt><dd className="tabular-nums">{money(t.tax)}</dd></div>
            <div className="flex justify-between border-t border-border pt-1.5 text-base font-bold"><dt>Total</dt><dd className="tabular-nums">{money(t.total)}</dd></div>
          </dl>
          </>
          )}

          {sale.payments.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold">Pagos</h3>
              <ul className="space-y-1.5 text-sm">
                {sale.payments.map((p, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2">
                    <span>{p.method}</span>
                    <span className="flex items-center gap-3">
                      <span className="tabular-nums font-medium">{money(p.amount)}</span>
                      <span className={`text-xs font-medium ${p.verified ? "text-emerald-700" : "text-amber-700"}`}>{p.verified ? "Verificado" : "Por verificar"}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {sale.status === "facturada" && <SaleReturns sale={sale} />}

          {["borrador", "enviada"].includes(sale.status) ? (
            <InvoiceShare kind="cotizacion" sale={sale} client={client} total={t.total} />
          ) : (
            <InvoiceShare sale={sale} client={client} total={t.total} />
          )}

          {short.length > 0 && (
            <RuleNote tone="amber">
              No alcanza el stock para aprobarla:{" "}
              {short.map((x, i) => (
                <span key={x.p.id}>{i > 0 && ", "}<strong>{x.p.sku}</strong> pide {x.qty}, hay {x.have}</span>
              ))}
              . Ajusta la cantidad o abre un{" "}
              <Link to="/app/ventas?tab=pedidos" className="font-semibold underline underline-offset-2">pedido especial</Link>.
            </RuleNote>
          )}
          {sale.status === "enviada" && sale.validUntil && (
            <RuleNote>Precio fijo hasta el {fmtDate(sale.validUntil)}. Después pasa sola a Vencida.</RuleNote>
          )}
          {sale.status === "aprobada" && (
            <RuleNote tone={stage === "por_verificar" ? "amber" : undefined}>
              {stage === "por_cobrar" && <>Stock apartado hasta el {fmtDate(sale.reservedUntil)}. Si no se cobra antes, la reserva se libera.</>}
              {stage === "por_verificar" && "No se entrega hasta confirmar que la transferencia o el Yappy llegaron."}
              {stage === "pagada" && "Pago confirmado. Al entregar sale del inventario, se libera la reserva y se emite la factura."}
            </RuleNote>
          )}
          {sale.status === "rechazada" && sale.rejected && (
            <RuleNote tone="amber">
              Rechazada por {sale.rejected.by} el {fmtDate(sale.rejected.at)}: {REJECT_REASONS[sale.rejected.reason] || sale.rejected.reason}
              {sale.rejected.note && <> · {sale.rejected.note}</>}
            </RuleNote>
          )}
          {hasPending && ["borrador", "enviada"].includes(sale.status) && (
            <RuleNote tone="amber">Esta cotización incluye piezas con compatibilidad no confirmada. El cliente debe saberlo antes de aceptar.</RuleNote>
          )}
          {sale.status === "precio_por_autorizar" && (
            <RuleNote tone="amber">Hay precios fuera del límite o bajo costo. Administración debe autorizarlos en Aprobaciones antes de cobrar.</RuleNote>
          )}
          {sale.note && <RuleNote>{sale.note}</RuleNote>}
        </div>
      </Modal>
      <ClientDocument open={doc} onClose={() => setDoc(false)} client={client} vehicle={sale.vehicle} lines={sale.lines} productById={productById} docId={sale.invoice?.number || sale.id} discount={sale.discount} title={sale.invoice ? "Factura" : "Cotización"} seller={sale.seller} date={sale.invoice?.issuedAt || sale.sentAt || sale.date} validUntil={sale.validUntil} />
      {picking && (
        <LotPickModal
          title="¿Qué unidades salen?"
          description="Vienen marcadas las que llegaron primero. Mostrador solo toma de la zona Principal."
          confirmLabel="Entregar y facturar"
          items={sale.lines.flatMap((l, i) => (l.productId ? [{ key: i, product: productById[l.productId], qty: l.qty, zones: ["A"] }] : []))}
          onClose={() => setPicking(false)}
          onConfirm={(picks) => {
            dispatch({ type: "deliver", saleId: sale.id, picks, by: user });
            setPicking(false);
          }}
        />
      )}
      <SendDocModal kind="cotizacion" open={sending} onClose={() => setSending(false)} sale={sale} client={client} total={t.total} />
      <RejectModal open={rejecting} sale={sale} onClose={() => setRejecting(false)} />
      <ChargeModal key={sale.id} open={charging} sale={sale} total={+(t.total - paidOf(sale)).toFixed(2)} onClose={() => setCharging(false)} onDone={() => { setCharging(false); onClose(); }} />
    </>
  );
}

const METHODS = ["Efectivo", "Tarjeta", "Yappy", "Transferencia"];
const INSTANT = ["Efectivo", "Tarjeta"];

// Pasos de la cotización con su fecha; rechazada o vencida cierran el camino
function QuoteSteps({ sale }) {
  const order = QUOTE_STEPS.map((x) => x.key);
  const lost = ["rechazada", "vencida"].includes(sale.status);
  const reached = sale.status === "precio_por_autorizar" ? 0 : lost ? (sale.approvedAt ? 2 : sale.sentAt ? 1 : 0) : order.indexOf(sale.status);
  const dates = { borrador: sale.created || (sale.quoteId ? null : sale.date), enviada: sale.sentAt, aprobada: sale.approvedAt, facturada: sale.status === "facturada" ? sale.date : null };
  const steps = lost ? [...QUOTE_STEPS.slice(0, reached + 1), { key: sale.status, label: sale.status === "rechazada" ? "Rechazada" : "Vencida", end: true }] : QUOTE_STEPS;
  return (
    <ol className="flex flex-wrap gap-x-1 gap-y-2 text-xs" aria-label="Avance de la cotización">
      {steps.map((st, i) => {
        const done = !st.end && (i < reached || (lost && i <= reached) || (i === reached && sale.status === "facturada"));
        const current = st.end || (i === reached && !lost && sale.status !== "facturada");
        return (
          <li key={st.key} aria-current={current ? "step" : undefined} className="flex items-center gap-1">
            {i > 0 && <ChevronRight size={14} className="text-muted-foreground/60" aria-hidden="true" />}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${
                st.end ? (st.key === "rechazada" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground") : done ? "bg-emerald-50 text-emerald-800" : current ? "bg-brand-muted text-brand" : "bg-muted/60 text-muted-foreground"
              }`}
            >
              {done && <Check size={12} aria-hidden="true" />}
              {st.end && st.key === "rechazada" && <X size={12} aria-hidden="true" />}
              {st.label}
              {dates[st.key] && (done || current) && <span className="font-normal opacity-80">· {fmtDate(dates[st.key])}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function RejectModal({ open, sale, onClose }) {
  const { dispatch } = useDemo();
  const { user } = useRole();
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const close = () => {
    setReason("");
    setNote("");
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title={`Rechazar ${sale.id}`}
      description={sale.status === "aprobada" ? "El stock apartado vuelve a quedar disponible. El motivo queda como demanda perdida." : "El motivo queda como demanda perdida del cliente."}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={close}>Cancelar</button>
          <button
            className={modalStyles.danger}
            disabled={!reason || (reason === "otro" && note.trim().length < 3)}
            onClick={() => {
              dispatch({ type: "rejectQuote", saleId: sale.id, reason, note: note.trim(), by: user });
              close();
            }}
          >
            <Ban size={16} /> Rechazar cotización
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <fieldset>
          <legend className={modalStyles.label}>Motivo</legend>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
            {Object.entries(REJECT_REASONS).map(([k, label]) => (
              <label key={k} className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm ${reason === k ? "border-brand bg-brand-muted/50" : "border-border hover:bg-muted/50"}`}>
                <input type="radio" name="motivo" className="accent-[var(--brand)]" checked={reason === k} onChange={() => setReason(k)} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <ModalField label={reason === "otro" ? "Detalle (obligatorio)" : "Detalle (opcional)"}>
          <textarea className={modalStyles.textarea} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: encontró el precio más bajo en otro local" />
        </ModalField>
      </div>
    </Modal>
  );
}

export function ChargeModal({ open, sale, total, onClose, onDone }) {
  const { state, dispatch } = useDemo();
  const { user } = useRole();
  const cashOpen = !!openSession(state);
  const [rows, setRows] = useState([{ method: "Efectivo", amount: total, verified: true }]);
  const sum = +rows.reduce((a, r) => a + (+r.amount || 0), 0).toFixed(2);
  const diff = +(total - sum).toFixed(2);

  const update = (i, patch) =>
    setRows((rs) =>
      rs.map((r, j) => {
        if (j !== i) return r;
        const next = { ...r, ...patch };
        if (patch.method) next.verified = INSTANT.includes(patch.method);
        return next;
      }),
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      title="Cobrar"
      description={`${sale?.id} · Por cobrar ${money(total)}. No hay ventas a crédito: el pago debe cubrir el total.`}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={diff !== 0 || !cashOpen}
            onClick={() => {
              dispatch({ type: "charge", saleId: sale.id, by: user, payments: rows.map((r) => ({ ...r, amount: +r.amount })) });
              onDone();
            }}
          >
            Registrar cobro
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {!cashOpen && (
          <RuleNote tone="amber">
            La caja está cerrada: todo cobro queda en una caja abierta.{" "}
            <Link to="/app/caja" className="font-semibold underline underline-offset-2">Abrir caja</Link>
          </RuleNote>
        )}
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 rounded-xl border border-border p-3">
            <ModalField label="Medio">
              <select className={modalStyles.input} value={r.method} onChange={(e) => update(i, { method: e.target.value })}>
                {METHODS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </ModalField>
            <ModalField label="Monto (B/.)">
              <DecimalInput className={modalStyles.input} value={r.amount} onChange={(n) => update(i, { amount: n || "" })} />
            </ModalField>
            <button
              className="pressable grid h-10 w-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-30"
              disabled={rows.length === 1}
              onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
              aria-label="Quitar"
            >
              <Trash2 size={16} />
            </button>
            {!INSTANT.includes(r.method) && (
              <label className="col-span-3 inline-flex items-center gap-2 text-sm text-foreground/80">
                <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={r.verified} onChange={(e) => update(i, { verified: e.target.checked })} />
                Ya verifiqué que el dinero llegó a la cuenta
              </label>
            )}
          </div>
        ))}
        <button
          className="text-sm font-semibold text-brand hover:underline"
          onClick={() => setRows((rs) => [...rs, { method: "Yappy", amount: diff > 0 ? diff : 0, verified: false }])}
        >
          + Agregar otro medio (pago mixto)
        </button>
        <div className={`flex justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium ${diff === 0 ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
          <span>{diff === 0 ? "El pago cubre el total" : diff > 0 ? "Falta por cubrir" : "Excede el total"}</span>
          <span className="tabular-nums">{money(Math.abs(diff))}</span>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Pedidos especiales
// ---------------------------------------------------------------------------
const STEPS = [
  ["abonado", "Anticipo"],
  ["solicitado", "Pedido"],
  ["recibido", "Recibido"],
  ["entregado", "Entregado"],
];

function SpecialOrders() {
  const { state, dispatch, clientById, supplierById } = useDemo();
  const { user } = useRole();
  const [creating, setCreating] = useState(false);
  const now = new Date();

  const nextLabel = { abonado: "Marcar pedido al proveedor", solicitado: "Registrar llegada y reservar", recibido: "Cobrar saldo y entregar" };

  return (
    <>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <RuleNote className="md:max-w-2xl">
          Anticipo mínimo del 50 % (menos requiere autorización). Al llegar la pieza se reserva para el cliente y se cobra el saldo antes de entregar.
        </RuleNote>
        <button className={modalStyles.primary} onClick={() => setCreating(true)}>
          <Plus size={16} /> Nuevo pedido especial
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {state.specialOrders.map((o, i) => {
          const late = o.status === "solicitado" && new Date(o.eta) < now;
          const stepIdx = STEPS.findIndex(([s]) => s === o.status);
          return (
            <Card key={o.id} className="animate-enter flex flex-col gap-4 p-5" style={{ "--i": i }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="code font-semibold">{o.id}</span>
                    {late && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">Atrasado</span>}
                  </div>
                  <h3 className="mt-1 font-sans text-base font-semibold text-foreground">{o.description}</h3>
                  <p className="text-sm text-muted-foreground">
                    {clientById[o.clientId]?.name} · <Truck size={13} className="inline -mt-0.5" /> {supplierById[o.supplierId]?.name}
                  </p>
                </div>
                <StatusPill status={o.status} context="pedido" />
              </div>

              {stepIdx >= 0 && (
                <ol className="grid grid-cols-4 gap-1.5">
                  {STEPS.map(([s, label], j) => (
                    <li key={s}>
                      <div className={`h-1.5 rounded-full ${j <= stepIdx ? "bg-brand" : "bg-muted"}`} />
                      <span className={`mt-1 block text-xs ${j <= stepIdx ? "text-foreground font-medium" : "text-muted-foreground"}`}>{label}</span>
                    </li>
                  ))}
                </ol>
              )}

              <dl className="grid grid-cols-3 gap-3 text-sm">
                <div><dt className="text-xs text-muted-foreground">Precio</dt><dd className="font-semibold tabular-nums">{money(o.price)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Abonado</dt><dd className="font-semibold tabular-nums">{money(o.deposit)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Saldo</dt><dd className={`font-semibold tabular-nums ${o.price - o.deposit > 0 ? "text-amber-700" : "text-emerald-700"}`}>{money(o.price - o.deposit)}</dd></div>
              </dl>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
                <span className="text-muted-foreground">
                  {o.status === "entregado" ? "Cerrado" : `Llega aprox. ${fmtDate(o.eta)}`}
                  {o.notes && <span className="block text-xs">{o.notes}</span>}
                  {o.notifiedAt && (
                    <span className="block text-xs text-emerald-700">
                      Cliente avisado {fmtDateTime(o.notifiedAt)} por {o.notifiedBy}
                    </span>
                  )}
                </span>
                {["recibido", "solicitado"].includes(o.status) && (
                  <button
                    className={`${modalStyles.secondary} h-9 px-3`}
                    onClick={() => dispatch({ type: "notifySpecialOrder", id: o.id, by: user })}
                    title="En producción, por WhatsApp mediante integración autorizada"
                  >
                    <MessageCircle size={15} /> {o.notifiedAt ? "Avisar de nuevo" : "Avisar al cliente"}
                  </button>
                )}
                {nextLabel[o.status] && (
                  <button className={`${modalStyles.primary} h-9 px-3`} onClick={() => dispatch({ type: "advanceSpecialOrder", id: o.id })}>
                    {nextLabel[o.status]}
                  </button>
                )}
                {o.status === "por_autorizar" && (
                  <Link to="/app/aprobaciones" className={`${modalStyles.secondary} h-9 px-3`}>
                    Ver en aprobaciones
                  </Link>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <NewSpecialOrder open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function NewSpecialOrder({ open, onClose }) {
  const { state, dispatch } = useDemo();
  const [f, setF] = useState({ clientId: "c4", description: "", supplierId: "s3", price: "", deposit: "", eta: "" });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const price = +f.price || 0;
  const deposit = f.deposit === "" ? price * 0.5 : +f.deposit;
  const below = price > 0 && deposit < price * 0.5;

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      size="lg"
      title="Nuevo pedido especial"
      description="Para piezas que no hay en existencia o se encargan al proveedor."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={!f.description || !price}
            onClick={() => {
              dispatch({
                type: "addSpecialOrder",
                order: { clientId: f.clientId, description: f.description, supplierId: f.supplierId, price, deposit, eta: f.eta ? new Date(f.eta).toISOString() : new Date(Date.now() + 5 * 864e5).toISOString() },
              });
              onClose();
            }}
          >
            {below ? "Enviar a autorización" : "Registrar con anticipo"}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Combobox
          label="Cliente"
          placeholder="Nombre, cédula o teléfono"
          items={state.clients.map((c) => ({ value: c.id, label: c.name, sub: [c.doc, c.phones?.[0]].filter(Boolean).join(" · "), keywords: [c.doc, ...(c.phones || [])] }))}
          value={f.clientId}
          onChange={(v) => setF((x) => ({ ...x, clientId: v }))}
          onCreate={(name) => {
            const id = `c${Math.max(0, ...state.clients.map((c) => parseInt(c.id.slice(1), 10) || 0)) + 1}`;
            dispatch({ type: "addClient", client: { id, name, pending: true } });
            setF((x) => ({ ...x, clientId: id }));
          }}
          createLabel={(t) => `Crear cliente «${t}»`}
          createOnBlur={false}
          createHint="Se registra con este nombre; los demás datos se completan después"
        />
        <Combobox
          label="Proveedor"
          placeholder="Escribe el proveedor…"
          items={state.suppliers.map((s) => ({ value: s.id, label: s.name }))}
          value={f.supplierId}
          onChange={(v) => setF((x) => ({ ...x, supplierId: v }))}
        />
        <ModalField label="Pieza solicitada" className="sm:col-span-2">
          <input className={modalStyles.input} value={f.description} onChange={set("description")} placeholder="Ej.: Radiador Nissan Frontier 2017 2.5 diésel" />
        </ModalField>
        <ModalField label="Precio al cliente (B/.)">
          <DecimalInput className={modalStyles.input} value={f.price} onChange={(n) => setF((x) => ({ ...x, price: n || "" }))} />
        </ModalField>
        <ModalField label="Anticipo (B/.)" hint={price ? `50 % = ${money(price * 0.5)}` : "Mínimo 50 % del precio"}>
          <DecimalInput className={modalStyles.input} value={f.deposit} onChange={(n) => setF((x) => ({ ...x, deposit: n || "" }))} placeholder={price ? String((price * 0.5).toFixed(2)) : ""} />
        </ModalField>
        <ModalField label="Fecha estimada de llegada">
          <input type="date" className={modalStyles.input} value={f.eta} onChange={set("eta")} />
        </ModalField>
      </div>
      {below && <RuleNote tone="amber" className="mt-4">El anticipo es menor al 50 %: el pedido queda en espera hasta que Administración lo autorice.</RuleNote>}
    </Modal>
  );
}
