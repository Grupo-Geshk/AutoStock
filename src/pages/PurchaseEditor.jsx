import DecimalInput from "@/components/ui/DecimalInput";
import Combobox from "@/components/ui/Combobox";
// Nueva orden de compra: qué se compra, a quién, en qué presentación, cuántas
// unidades entran y a qué costo. Toda orden va a aprobación antes de pedirse.
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Plus, Trash2, Send, PackagePlus } from "lucide-react";
import { useDemo, nextPurchaseId, OPEN_PO, physical } from "@/store/DemoStore";
import { money } from "@/lib/format";
import { Card, SectionTitle, SearchInput, Segmented, RuleNote, EmptyState } from "@/components/ui/kit";
import { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { useRole } from "@/lib/role";
import NewPartGateway from "@/components/catalog/NewPartGateway";

import { codeOf, searchCodes, supplierCodeOf } from "@/lib/catalog";
const norm = (s) => String(s ?? "").toLowerCase().replace(/[\s\-./]/g, "");
const NEW_SUPPLIER = "__nuevo";

const lineFor = (p) => {
  const size = p.packSize > 1 ? p.packSize : 8;
  return { productId: p.id, mode: p.packSize > 1 ? "paquete" : "unidad", size, count: 1, cost: p.packSize > 1 ? +(p.cost * size).toFixed(2) : p.cost };
};
const unitsOf = (l) => (l.mode === "paquete" ? l.count * l.size : l.count);
const totalOf = (l) => l.count * l.cost;

export default function PurchaseEditor() {
  const { state, dispatch, productById } = useDemo();
  const { can, user } = useRole();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const pre = productById[params.get("add")];

  const [lines, setLines] = useState(() => (pre ? [lineFor(pre)] : []));
  const [supplierId, setSupplierId] = useState(params.get("proveedor") || pre?.suppliers?.[0] || "");
  const [newSupplier, setNewSupplier] = useState("");
  const [urgent, setUrgent] = useState("normal");
  const [reason, setReason] = useState("");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);

  const matches = useMemo(() => {
    const k = norm(q);
    if (k.length < 2) return [];
    return state.products.filter((p) => norm([p.name, p.brand, ...searchCodes(p)].join(" ")).includes(k)).slice(0, 6);
  }, [q, state.products]);

  const add = (p) => {
    setLines((ls) => (ls.some((l) => l.productId === p.id) ? ls : [...ls, lineFor(p)]));
    setSupplierId((s) => s || p.suppliers?.[0] || "");
    setQ("");
  };
  const update = (i, patch) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const total = lines.reduce((a, l) => a + totalOf(l), 0);
  const units = lines.reduce((a, l) => a + unitsOf(l), 0);
  const isNew = supplierId === NEW_SUPPLIER;
  const ready = lines.length > 0 && lines.every((l) => unitsOf(l) > 0 && l.cost > 0) && (isNew ? newSupplier.trim().length >= 3 : !!supplierId) && reason.trim().length >= 3;

  const inTransit = (pid) =>
    state.purchases.filter((po) => OPEN_PO.includes(po.status)).reduce((a, po) => a + po.lines.filter((l) => l.productId === pid).reduce((x, l) => x + l.qty - (po.received?.[pid] || 0), 0), 0);

  const save = () => {
    let sid = supplierId;
    if (isNew) {
      sid = `s${Date.now()}`;
      dispatch({ type: "addSupplier", supplier: { id: sid, name: newSupplier.trim(), contact: "Sin contacto", phone: "—", email: "—", city: "—", leadDays: 1, terms: "Contado" } });
    }
    const id = nextPurchaseId(state);
    dispatch({
      type: "addPurchase",
      purchase: {
        id,
        supplierId: sid,
        reason: reason.trim(),
        requestedBy: user,
        manual: true,
        ...(urgent === "urgente" ? { urgent: true } : {}),
        lines: lines.map((l) => ({
          productId: l.productId,
          qty: unitsOf(l),
          price: l.mode === "paquete" ? +(l.cost / l.size).toFixed(4) : l.cost,
          ...(l.mode === "paquete" ? { pack: { count: l.count, size: l.size, cost: l.cost } } : {}),
        })),
      },
    });
    navigate(`/app/compras?orden=${id}`);
  };

  if (!can.page("compras")) return <EmptyState title="Tu rol no crea órdenes de compra" text="Las crea y las aprueba un Administrador." />;

  return (
    <div className="space-y-6">
      <Link to="/app/compras" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-brand">
        <ArrowLeft size={15} /> Compras
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5 sm:p-6">
            <SectionTitle title="Proveedor y motivo" subtitle="A quién se compra y por qué" />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Combobox
                label="Proveedor"
                placeholder="Escribe el proveedor…"
                items={state.suppliers.map((s) => ({ value: s.id, label: s.name, sub: (s.categories || []).join(", "), keywords: s.categories || [] }))}
                value={supplierId}
                onChange={setSupplierId}
                onCreate={(name) => {
                  setSupplierId(NEW_SUPPLIER);
                  setNewSupplier(name);
                }}
                createLabel={(t) => `Proveedor nuevo o de paso: «${t}»`}
                createOnBlur={false}
              />
              {isNew && (
                <ModalField label="Nombre del proveedor">
                  <input className={modalStyles.input} value={newSupplier} onChange={(e) => setNewSupplier(e.target.value)} placeholder="Ej.: Repuestos La Doña" />
                </ModalField>
              )}
              <ModalField label="Motivo" className={isNew ? "sm:col-span-2" : ""}>
                <input className={modalStyles.input} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: Reposición de stock" />
              </ModalField>
            </div>
            <div className="mt-4 space-y-3">
              <Segmented
                value={urgent}
                onChange={setUrgent}
                options={[
                  { value: "normal", label: "Compra normal" },
                  { value: "urgente", label: "Urgente" },
                ]}
              />
              {urgent === "urgente" && (
                <RuleNote tone="amber">
                  Compra de emergencia, por ejemplo una pieza suelta a un proveedor de paso. También pasa por aprobación; al aprobarse se recibe directo, sin marcarla como enviada.
                </RuleNote>
              )}
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <SectionTitle title="Lo que se compra" subtitle="Lo que entra a la bodega siempre se cuenta en unidades" />
              <button type="button" className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setCreating(true)}>
                <PackagePlus size={15} /> Pieza nueva
              </button>
            </div>
            <div className="relative mt-4">
              <SearchInput value={q} onChange={setQ} placeholder="Busca la pieza por nombre o código" />
              {matches.length > 0 && (
                <ul className="animate-pop absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-border bg-popover shadow-xl" style={{ transformOrigin: "top center" }}>
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => add(p)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{p.name} · {p.brand}</span>
                          <span className="code text-xs text-muted-foreground">{codeOf(p)}</span>
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">{physical(p)} en bodega</span>
                        <Plus size={16} className="text-brand" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {lines.length === 0 ? (
              <p className="mt-6 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">Aún no hay piezas en la orden.</p>
            ) : (
              <ul className="mt-5 divide-y divide-border rounded-xl border border-border">
                {lines.map((l, i) => {
                  const p = productById[l.productId];
                  const pack = l.mode === "paquete";
                  const coming = inTransit(l.productId);
                  const unit = pack && l.size ? l.cost / l.size : l.cost;
                  return (
                    <li key={l.productId} className="space-y-3 px-4 py-3.5">
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium">{p?.name}</div>
                          <div className="text-xs text-muted-foreground">
                            <span className="code">{codeOf(p)}</span> · {p?.brand} · llave <span className="code">{p?.sku}</span>
                            {supplierCodeOf(p, supplierId) && <> · <span title="Códigos alternos que manda este proveedor (no confiables; manda la llave)">alterno del proveedor <span className="code font-semibold text-foreground">{supplierCodeOf(p, supplierId)}</span></span></>}
                            {" · "}{physical(p)} en bodega{coming > 0 && ` · ${coming} ya en camino`}{p?.cost > 0 && ` · último costo ${money(p.cost)}`}
                          </div>
                        </div>
                        <button type="button" className="-mr-2 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label={`Quitar ${p?.name}`}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
                        <ModalField label="Presentación" className="w-32">
                          <select className={`${modalStyles.input} h-10`} value={l.mode} onChange={(e) => update(i, { mode: e.target.value })}>
                            <option value="unidad">Unidad</option>
                            <option value="paquete">Paquete</option>
                          </select>
                        </ModalField>
                        {pack && (
                          <ModalField label="Trae" className="w-20">
                            <input type="number" min={2} className={`${modalStyles.input} h-10 text-center`} value={l.size} onChange={(e) => update(i, { size: Math.max(1, +e.target.value || 1) })} />
                          </ModalField>
                        )}
                        <ModalField label={pack ? "Paquetes" : "Cantidad"} className="w-20">
                          <input type="number" min={1} className={`${modalStyles.input} h-10 text-center`} value={l.count} onChange={(e) => update(i, { count: Math.max(0, +e.target.value || 0) })} />
                        </ModalField>
                        <ModalField label={pack ? "Costo del paquete" : "Costo unitario"} className="w-32">
                          <DecimalInput className={`${modalStyles.input} h-10 text-right`} value={l.cost} onChange={(n) => update(i, { cost: n })} />
                        </ModalField>
                        <span className="ml-auto flex flex-col items-end gap-1">
                          <span className="text-xs font-medium text-muted-foreground">Subtotal</span>
                          <span className="flex h-10 items-center font-semibold tabular-nums">{money(totalOf(l))}</span>
                        </span>
                      </div>
                      <p className="text-sm">
                        Entran a la bodega <strong className="tabular-nums">{unitsOf(l)} {unitsOf(l) === 1 ? "unidad" : "unidades"}</strong>
                        {pack && ` · cada una cuesta ${money(unit)}`}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="h-fit space-y-4 lg:sticky lg:top-24">
          <Card className="p-5 sm:p-6">
            <SectionTitle title="Resumen" subtitle="Lo que se envía a aprobar" />
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Piezas distintas</dt><dd className="tabular-nums">{lines.length}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Unidades que entran</dt><dd className="tabular-nums">{units}</dd></div>
              <div className="flex items-baseline justify-between border-t border-border pt-3">
                <dt className="font-semibold">Total</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">{money(total)}</dd>
              </div>
            </dl>
            <button type="button" className={`${modalStyles.primary} mt-5 h-11 w-full`} disabled={!ready} onClick={save}>
              <Send size={16} /> Enviar a aprobación
            </button>
            <p className="mt-3 text-xs text-muted-foreground">
              Toda compra se aprueba, sin importar el monto.{" "}
              {can.approve ? "Puedes aprobarla tú mismo desde Aprobaciones; queda en el historial." : "La decide un Administrador."}
            </p>
          </Card>
        </div>
      </div>

      <NewPartGateway open={creating} startAt="form" onClose={() => setCreating(false)} onCreated={(p) => add(p)} />
    </div>
  );
}
