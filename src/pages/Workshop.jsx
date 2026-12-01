import Combobox, { productOptions } from "@/components/ui/Combobox";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Link2, PackageCheck, Wrench, Undo2, Bookmark } from "lucide-react";
import { useDemo, availableTaller } from "@/store/DemoStore";
import { money, fmtDateTime } from "@/lib/format";
import { Card, Segmented, StatusPill, RuleNote } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { LotPickModal } from "@/components/inventory/Lots";
import { UnitButton } from "@/components/inventory/Units";
import { modalStyles } from "@/components/ui/modalStyles";

import { codeOf } from "@/lib/catalog";
const THRESHOLD = 100;

const ORDERS = [
  { id: "OT-2481", vehicle: "Toyota Hilux 2019 · BX4521", mechanic: "Pedro Jaén" },
  { id: "OT-2480", vehicle: "Toyota Corolla 2016 · AZ5590", mechanic: "Pedro Jaén" },
  { id: "OT-2479", vehicle: "Hyundai Tucson 2018 · DE7712", mechanic: "Iván Morales" },
  { id: "OT-2477", vehicle: "Toyota Hilux 2021 · AF2210", mechanic: "Iván Morales" },
  { id: "OT-2482", vehicle: "Isuzu D-Max 2020 · CK1180", mechanic: "Ramón Pitti" },
];

export default function Workshop() {
  const { state, dispatch, productById } = useDemo();
  const [status, setStatus] = useState("");
  const [creating, setCreating] = useState(false);
  const [delivering, setDelivering] = useState(null);
  const list = state.tallerRequests.filter((r) => !status || r.status === status);
  const count = (s) => state.tallerRequests.filter((r) => r.status === s).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Segmented
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "Todas" },
            { value: "pendiente_aprobacion", label: "Requieren aprobación", count: count("pendiente_aprobacion") },
            { value: "solicitada", label: "Por reservar", count: count("solicitada") },
            { value: "reservada", label: "Por entregar", count: count("reservada") },
            { value: "entregada", label: "Entregadas", count: count("entregada") },
            { value: "instalada", label: "Instaladas", count: count("instalada") },
            { value: "devuelta", label: "Devueltas", count: count("devuelta") },
          ]}
        />
        <button className={modalStyles.primary} onClick={() => setCreating(true)}>
          <Plus size={16} /> Nueva solicitud
        </button>
      </div>

      <RuleNote>
        <Link2 size={14} className="mr-1.5 inline -mt-0.5" />
        Cada solicitud va ligada a una orden de AutoClient. Por debajo de B/.100 acumulados por orden, almacén entrega; desde
        B/.100 o si la pieza es especial, aprueba Administración. Dividir la solicitud no evita la aprobación. Recorrido:
        solicitada → reservada → entregada → instalada o devuelta; el inventario se descuenta una sola vez, al entregar.
      </RuleNote>

      <div className="grid gap-4 lg:grid-cols-2">
        {list.map((r, i) => {
          const p = productById[r.productId];
          const cost = r.qty * r.unitCost;
          const acc = r.orderCostBefore + cost;
          const pct = Math.min(100, (acc / THRESHOLD) * 100);
          return (
            <Card key={r.id} className="animate-enter flex flex-col gap-4 p-5" style={{ "--i": i }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="code font-semibold">{r.order}</span>
                    <span className="text-muted-foreground">· {r.vehicle}</span>
                  </div>
                  <h2 className="mt-1 font-sans text-base font-semibold text-foreground">
                    {r.qty} × <Link to={`/app/catalogo/${p?.id}`} className="hover:text-brand hover:underline" title="Ver dónde está, por ubicación y por grupo">{p?.name}</Link>
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {r.mechanic} · {fmtDateTime(r.date)} · <span className="code">{r.id}</span>
                  </p>
                  {r.picks?.some((k) => k.units?.length) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>Unidad entregada:</span>
                      {r.picks.flatMap((k) => k.units ?? []).map((u) => (
                        <UnitButton key={u} uid={u} className="code rounded-md border border-border bg-card px-2 py-0.5 font-semibold text-foreground hover:border-brand hover:text-brand">{u}</UnitButton>
                      ))}
                    </div>
                  )}
                </div>
                <StatusPill status={r.status} context="taller" />
              </div>

              <div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Acumulado de la orden {money(acc)}</span>
                  <span>Umbral {money(THRESHOLD)}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                  <div className={`animate-grow h-full rounded-full ${acc >= THRESHOLD ? "bg-amber-500" : "bg-brand"}`} style={{ width: `${pct}%`, "--i": i }} />
                </div>
                {r.note && <p className="mt-1.5 text-xs font-medium text-amber-700">{r.note}</p>}
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                {r.status === "pendiente_aprobacion" && (
                  <Link to="/app/aprobaciones" className={`${modalStyles.secondary} h-9 px-3`}>Ver en aprobaciones</Link>
                )}
                {r.status === "solicitada" && (
                  <button
                    className={`${modalStyles.primary} h-9 px-3`}
                    disabled={availableTaller(p) < r.qty}
                    title={availableTaller(p) < r.qty ? "No hay suficiente disponible en las zonas Principal y Taller" : undefined}
                    onClick={() => dispatch({ type: "tallerReserve", id: r.id })}
                  >
                    <Bookmark size={15} /> Reservar pieza
                  </button>
                )}
                {r.status === "reservada" && (
                  <button className={`${modalStyles.primary} h-9 px-3`} onClick={() => setDelivering(r)}>
                    <PackageCheck size={15} /> Entregar al mecánico
                  </button>
                )}
                {r.status === "entregada" && (
                  <>
                    <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => dispatch({ type: "tallerReturn", id: r.id })}>
                      <Undo2 size={15} /> Devolvió
                    </button>
                    <button className={`${modalStyles.primary} h-9 px-3`} onClick={() => dispatch({ type: "tallerInstall", id: r.id })}>
                      <Wrench size={15} /> Marcar instalada
                    </button>
                  </>
                )}
                {["instalada", "devuelta", "rechazada"].includes(r.status) && (
                  <span className="text-sm text-muted-foreground">
                    {r.status === "instalada" ? "Instalar no vuelve a descontar inventario." : r.status === "devuelta" ? "Entró a cuarentena hasta inspección." : "Rechazada por Administración."}
                  </span>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {delivering && (
        <LotPickModal
          title="¿Qué unidad se entrega?"
          description={`${delivering.order} · ${delivering.mechanic}. Primero sale de la zona Taller y, dentro de ella, lo que llegó primero.`}
          confirmLabel="Entregar al mecánico"
          items={[{ key: delivering.id, product: productById[delivering.productId], qty: delivering.qty, zones: ["B", "A"] }]}
          onClose={() => setDelivering(null)}
          onConfirm={(picks) => {
            dispatch({ type: "tallerDeliver", id: delivering.id, picks: picks[delivering.id] });
            setDelivering(null);
          }}
        />
      )}
      <NewRequest open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function NewRequest({ open, onClose }) {
  const { state, dispatch, productById } = useDemo();
  const [order, setOrder] = useState(ORDERS[0].id);
  const [pid, setPid] = useState("p6");
  const [qty, setQty] = useState(1);
  const o = ORDERS.find((x) => x.id === order);
  const p = productById[pid];
  const before = state.tallerRequests
    .filter((x) => x.order === order && !["devuelta", "rechazada"].includes(x.status))
    .reduce((s, x) => s + x.qty * x.unitCost, 0);
  const acc = before + (p?.cost ?? 0) * qty;
  const needs = p?.special || acc >= THRESHOLD;

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      title="Nueva solicitud de pieza"
      description="Así la vería el mecánico. En producción llega desde la orden de AutoClient."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            onClick={() => {
              dispatch({ type: "addTallerRequest", request: { order, vehicle: o.vehicle, mechanic: o.mechanic, productId: pid, qty: +qty } });
              onClose();
            }}
          >
            Solicitar
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Combobox
          className="sm:col-span-2"
          label="Orden de trabajo"
          placeholder="Orden, vehículo o mecánico"
          items={ORDERS.map((x) => ({ value: x.id, label: `${x.id} · ${x.vehicle}`, sub: x.mechanic, keywords: [x.mechanic] }))}
          value={order}
          onChange={(v) => v && setOrder(v)}
        />
        <Combobox
          className="sm:col-span-2"
          label="Pieza"
          placeholder="Nombre, marca o código"
          items={productOptions(state.products)}
          value={pid}
          onChange={(v) => v && setPid(v)}
        />
        <ModalField label="Cantidad">
          <input type="number" min={1} className={modalStyles.input} value={qty} onChange={(e) => setQty(Math.max(1, +e.target.value))} />
        </ModalField>
        <ModalField label="Costo de control">
          <div className="flex h-10 items-center text-sm tabular-nums">{money((p?.cost ?? 0) * qty)}</div>
        </ModalField>
      </div>
      <RuleNote tone={needs ? "amber" : "brand"} className="mt-4">
        Ya pedido en {order}: {money(before)} → acumulado {money(acc)}.{" "}
        {needs ? (p?.special ? "Pieza especial: requiere aprobación." : "Llega o supera B/.100: requiere aprobación de Administración.") : "Almacén puede entregar directamente."}
      </RuleNote>
    </Modal>
  );
}
