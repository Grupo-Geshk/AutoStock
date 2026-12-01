import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, Send, PackageCheck, Lightbulb, ShoppingCart, Check, Plus, Zap } from "lucide-react";
import { useDemo, available, isLow, allLots, lotQty, OPEN_PO, packLabel } from "@/store/DemoStore";
import { ReceiveModal } from "@/components/inventory/Counting";
import { money, fmtDateTime } from "@/lib/format";
import { Card, Table, Td, Segmented, StatusPill, RuleNote, EmptyState, SectionTitle, Pill } from "@/components/ui/kit";
import Modal from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";

import { codeOf, supplierCodeOf } from "@/lib/catalog";
const poTotal = (po) => po.lines.reduce((a, l) => a + l.qty * l.price, 0);

export default function Purchases() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "ordenes";
  const { state } = useDemo();
  const suggestions = state.products.filter(isLow).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={tab}
          onChange={(v) => setParams({ tab: v }, { replace: true })}
          options={[
            { value: "ordenes", label: "Órdenes de compra", count: state.purchases.length },
            { value: "sugerencias", label: "Sugerencias de reposición", count: suggestions },
          ]}
        />
        <Link to="/app/compras/nueva" className={modalStyles.primary}>
          <Plus size={16} /> Nueva orden de compra
        </Link>
      </div>
      {tab === "ordenes" ? <Orders /> : <Suggestions />}
    </div>
  );
}

function Orders() {
  const { state, supplierById } = useDemo();
  const [params] = useSearchParams();
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(params.get("orden"));
  const list = state.purchases.filter((p) => !status || (status === "abiertas" ? OPEN_PO.includes(p.status) : p.status === status));
  const count = (s) => state.purchases.filter((p) => p.status === s).length;

  return (
    <>
      <RuleNote>Toda compra, de cualquier monto, la aprueba Administración antes de pedirla al proveedor.</RuleNote>
      <Segmented
        value={status}
        onChange={setStatus}
        options={[
          { value: "", label: "Todas" },
          { value: "abiertas", label: "Abiertas", count: state.purchases.filter((p) => OPEN_PO.includes(p.status)).length },
          { value: "pendiente", label: "Por aprobar", count: count("pendiente") },
          { value: "aprobada", label: "Aprobadas", count: count("aprobada") },
          { value: "enviada", label: "Enviadas", count: count("enviada") },
          { value: "parcial", label: "Parciales", count: count("parcial") },
          { value: "recibida", label: "Recibidas", count: count("recibida") },
        ]}
      />
      {list.length === 0 ? (
        <EmptyState icon={ShoppingCart} title="Sin órdenes con ese estado" />
      ) : (
        <Table head={["Orden", "Proveedor", "Motivo", "Estado", { label: "Total", className: "text-right" }, ""]}>
          {list.map((po) => (
            <tr key={po.id} className="cursor-pointer hover:bg-muted/40" onClick={() => setOpen(po.id)}>
              <Td>
                <button type="button" className="code font-semibold hover:text-brand" onClick={(e) => (e.stopPropagation(), setOpen(po.id))}>
                  {po.id}
                </button>
                <span className="block text-xs text-muted-foreground">{fmtDateTime(po.date)}</span>
              </Td>
              <Td className="font-medium">{supplierById[po.supplierId]?.name}</Td>
              <Td className="text-muted-foreground">{po.reason}</Td>
              <Td><StatusPill status={po.status} /></Td>
              <Td className="text-right font-semibold tabular-nums whitespace-nowrap">{money(poTotal(po))}</Td>
              <Td className="text-right"><ChevronRight size={16} className="inline text-muted-foreground" /></Td>
            </tr>
          ))}
        </Table>
      )}
      <OrderModal id={open} onClose={() => setOpen(null)} />
    </>
  );
}

function OrderModal({ id, onClose }) {
  const { state, dispatch, supplierById, productById } = useDemo();
  const [receiving, setReceiving] = useState(false);
  const po = state.purchases.find((p) => p.id === id);
  if (!po) return <Modal open={false} onClose={onClose} />;
  const total = poTotal(po);
  const groups = allLots(state).filter((lot) => lot.poId === po.id);
  const supplier = supplierById[po.supplierId];

  // Comparación de cotizaciones (ilustrativa): el proveedor elegido y dos alternativas
  const quotes = [
    { name: supplier?.name, total, days: supplier?.leadDays, chosen: true },
    { name: state.suppliers.find((s) => s.id !== po.supplierId)?.name, total: total * 1.08, days: (supplier?.leadDays || 2) - 1 || 1 },
    { name: "AutoPartes Zona Libre, S.A.", total: total * 0.94, days: 6 },
  ].filter((q, i, arr) => arr.findIndex((x) => x.name === q.name) === i);

  const footer = {
    pendiente: (
      <Link to="/app/aprobaciones" className={modalStyles.primary}>
        Ir a aprobaciones
      </Link>
    ),
    aprobada: po.urgent ? (
      <button className={modalStyles.primary} onClick={() => setReceiving(true)}>
        <PackageCheck size={16} /> Registrar recepción
      </button>
    ) : (
      <button className={modalStyles.primary} onClick={() => dispatch({ type: "sendPurchase", id: po.id })}>
        <Send size={16} /> Enviar al proveedor
      </button>
    ),
    enviada: (
      <button className={modalStyles.primary} onClick={() => setReceiving(true)}>
        <PackageCheck size={16} /> Registrar recepción
      </button>
    ),
    parcial: (
      <button className={modalStyles.primary} onClick={() => setReceiving(true)}>
        <PackageCheck size={16} /> Recibir lo pendiente
      </button>
    ),
  }[po.status];

  return (
    <>
    {receiving && <ReceiveModal open poId={po.id} onClose={() => setReceiving(false)} />}
    <Modal open={!receiving} onClose={onClose} size="lg" title={`Orden de compra ${po.id}`} description={`${supplier?.name} · solicitada por ${po.requestedBy}`} headerExtra={<StatusPill status={po.status} />} footer={footer}>
      <div className="space-y-5">
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {po.urgent && <Pill tone="amber"><Zap size={12} className="-mt-0.5 mr-1 inline" aria-hidden="true" />Urgente</Pill>}
          Motivo: {po.reason}
          {po.approvedBy && ` · aprobó ${po.approvedBy}`}
        </p>
        <ul className="divide-y divide-border rounded-xl border border-border">
          {po.lines.map((l) => {
            const p = productById[l.productId];
            const got = po.received?.[l.productId];
            return (
              <li key={l.productId} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{p?.name}</span>
                  <span className="text-xs text-muted-foreground">
                    <span className="code">{codeOf(p)}</span> · {p?.brand}
                    {supplierCodeOf(p, po.supplierId) && <> · alterno <span className="code font-medium text-foreground">{supplierCodeOf(p, po.supplierId)}</span></>}
                  </span>
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {l.pack && <span className="block text-right text-xs">{packLabel(l.pack)} a {money(l.pack.cost)}</span>}
                  {got != null && po.status === "parcial" ? `${got} de ${l.qty}` : l.qty} u. × {money(l.price)}
                </span>
                <span className="w-24 text-right font-semibold tabular-nums">{money(l.qty * l.price)}</span>
              </li>
            );
          })}
          <li className="flex justify-between px-4 py-3 font-bold">
            <span>Total</span>
            <span className="tabular-nums">{money(total)}</span>
          </li>
        </ul>

        <div>
          <h3 className="mb-2 font-sans text-sm font-semibold">Grupos que entraron con esta orden</h3>
          {groups.length ? (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {groups.map((lot) => {
                const left = lotQty(lot);
                return (
                  <li key={lot.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                    <span className="min-w-0 flex-1">
                      <Link to={`/app/catalogo/${lot.product.id}`} className="block truncate font-medium hover:text-brand">{lot.product.name}</Link>
                      <span className="text-xs text-muted-foreground">
                        Grupo <span className="code">{lot.id}</span> · entró {fmtDateTime(lot.date)}
                        {left > 0 && ` · en ${lot.places.map((x) => `${x.code} (${x.qty})`).join(", ")}`}
                      </span>
                    </span>
                    <span className="tabular-nums">
                      {left ? <><strong>{left}</strong> <span className="text-muted-foreground">de {lot.qtyIn} quedan</span></> : <span className="text-muted-foreground">Agotado · entraron {lot.qtyIn}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Todavía no ha entrado nada de esta orden. Al recibirla, cada pieza forma su grupo.</p>
          )}
        </div>

        {!po.manual && <div>
          <h3 className="mb-2 font-sans text-sm font-semibold">Cotizaciones comparadas</h3>
          <ul className="space-y-1.5">
            {quotes.map((q) => (
              <li key={q.name} className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${q.chosen ? "bg-brand-muted" : "bg-muted/50"}`}>
                <span className="flex items-center gap-2">
                  {q.chosen && <Check size={14} className="text-brand" />}
                  {q.name}
                </span>
                <span className="flex gap-4 tabular-nums">
                  <span className="text-muted-foreground">{q.days} día{q.days !== 1 ? "s" : ""}</span>
                  <span className="w-24 text-right font-medium">{money(q.total)}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Se elige por precio, plazo y confiabilidad. Zona Libre es más barato pero tarda casi una semana.</p>
        </div>}

        {po.status === "parcial" && <RuleNote tone="amber">Recepción parcial: el saldo pendiente sigue visible hasta que llegue.</RuleNote>}
      </div>
    </Modal>
    </>
  );
}

function Suggestions() {
  const { state, dispatch, supplierById } = useDemo();
  const [created, setCreated] = useState([]);

  // Agrupa lo que está bajo mínimo por proveedor principal
  const groups = useMemo(() => {
    const g = {};
    state.products.filter(isLow).forEach((p) => {
      const sid = p.suppliers[0];
      const inTransit = state.purchases
        .filter((po) => ["pendiente", "aprobada", "enviada", "parcial"].includes(po.status))
        .flatMap((po) => po.lines.filter((l) => l.productId === p.id).map((l) => l.qty - (po.received?.[p.id] || 0)))
        .reduce((a, b) => a + b, 0);
      const qty = Math.max(0, p.min * 2 - available(p) - inTransit);
      (g[sid] ||= []).push({ p, qty, inTransit });
    });
    return Object.entries(g);
  }, [state.products, state.purchases]);

  if (!groups.length) return <EmptyState icon={Lightbulb} title="Todo sobre el mínimo" text="No hay sugerencias de reposición en este momento." />;

  return (
    <>
      <RuleNote>
        <Lightbulb size={14} className="mr-1.5 inline -mt-0.5" />
        Sugerencia = el doble del mínimo − disponible − lo que ya viene en camino. Considera ventas de mostrador y consumo del
        Taller. Nunca se compra automáticamente: se crea una orden que Administración aprueba.
      </RuleNote>
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map(([sid, items]) => {
          const lines = items.filter((x) => x.qty > 0);
          const total = lines.reduce((a, x) => a + x.qty * x.p.cost, 0);
          const done = created.includes(sid);
          return (
            <Card key={sid} className="p-5 sm:p-6">
              <SectionTitle title={supplierById[sid]?.name || "Sin proveedor por defecto"} subtitle={supplierById[sid] ? `Entrega en ${supplierById[sid].leadDays} días · ${supplierById[sid].terms}` : "Elige a quién comprarle al crear la orden"} />
              <ul className="mt-4 divide-y divide-border">
                {items.map(({ p, qty, inTransit }) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      <Link to={`/app/catalogo/${p.id}`} className="block truncate font-medium hover:text-brand">{p.name}</Link>
                      <span className="text-xs text-muted-foreground">
                        Disponible {available(p)} · mín. {p.min}
                        {inTransit > 0 && ` · ${inTransit} en camino`}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="font-display text-lg font-bold tabular-nums">{qty}</span>
                      <span className="block text-xs text-muted-foreground">{money(qty * p.cost)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-4">
                <span className="text-sm text-muted-foreground">
                  Estimado <span className="font-semibold text-foreground">{money(total)}</span>
                </span>
                {!supplierById[sid] ? (
                  <Link to={`/app/compras/nueva?add=${items[0].p.id}`} className={modalStyles.primary}>Crear orden de compra</Link>
                ) : <button
                  className={modalStyles.primary}
                  disabled={done || !lines.length}
                  onClick={() => {
                    dispatch({ type: "addPurchase", purchase: { supplierId: sid, reason: "Sugerencia por stock mínimo", lines: lines.map((x) => ({ productId: x.p.id, qty: x.qty, price: x.p.cost })) } });
                    setCreated((c) => [...c, sid]);
                  }}
                >
                  {done ? "Orden creada · por aprobar" : lines.length ? "Crear orden de compra" : "Ya viene en camino"}
                </button>}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
