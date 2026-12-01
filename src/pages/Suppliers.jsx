import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Phone, Mail, MapPin, Clock, Star, Package, ChevronRight, ShoppingCart } from "lucide-react";
import { useDemo, allLots, lotQty, BOUGHT_PO, OPEN_PO } from "@/store/DemoStore";
import { money, fmtDate } from "@/lib/format";
import { Card, SearchInput, Segmented, StatusPill, EmptyState } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";

const poTotal = (po) => po.lines.reduce((a, l) => a + l.qty * l.price, 0);

export default function Suppliers() {
  const { state } = useDemo();
  const [params, setParams] = useSearchParams();
  const detail = params.get("id");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);

  const list = state.suppliers.filter((s) => !q || `${s.name} ${s.contact} ${s.categories.join(" ")}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="Proveedor, contacto o categoría" className="sm:w-80" />
        <button className={`${modalStyles.primary} sm:ml-auto`} onClick={() => setCreating(true)}>
          <Plus size={16} /> Nuevo proveedor
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {list.map((s, i) => {
          const products = state.products.filter((p) => p.suppliers.includes(s.id));
          const open = state.purchases.filter((p) => p.supplierId === s.id && OPEN_PO.includes(p.status));
          const bought = state.purchases.filter((p) => p.supplierId === s.id && BOUGHT_PO.includes(p.status)).reduce((a, p) => a + poTotal(p), 0);
          return (
            <Card key={s.id} className="animate-enter p-5 sm:p-6" style={{ "--i": i }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-sans text-base font-semibold text-foreground">
                    <button type="button" className="text-left hover:text-brand" onClick={() => setParams({ id: s.id })}>{s.name}</button>
                  </h2>
                  <p className="text-sm text-muted-foreground">{s.contact}</p>
                </div>
                {s.rating > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-signal/15 px-2 py-0.5 text-sm font-semibold text-signal-foreground">
                    <Star size={13} className="fill-signal text-signal" /> {s.rating.toFixed(1)}
                  </span>
                )}
              </div>

              <ul className="mt-4 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                <li><Phone size={14} className="mr-1.5 inline -mt-0.5" />{s.phone}</li>
                <li className="truncate"><Mail size={14} className="mr-1.5 inline -mt-0.5" />{s.email}</li>
                <li><MapPin size={14} className="mr-1.5 inline -mt-0.5" />{s.city}</li>
                <li><Clock size={14} className="mr-1.5 inline -mt-0.5" />Entrega en {s.leadDays} día{s.leadDays !== 1 ? "s" : ""} · {s.terms}</li>
              </ul>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {s.categories.map((c) => (
                  <span key={c} className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground/70">{c}</span>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4">
                <div>
                  <div className="text-xs text-muted-foreground"><Package size={12} className="mr-1 inline -mt-0.5" />Repuestos</div>
                  <div className="font-display text-xl font-bold tabular-nums">{products.length}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Órdenes abiertas</div>
                  <div className="font-display text-xl font-bold tabular-nums">{open.length}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Comprado</div>
                  <div className="font-display text-xl font-bold tabular-nums">{money(bought)}</div>
                </div>
              </div>

              {open.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {open.map((o) => (
                    <span key={o.id} className="inline-flex items-center gap-1.5 text-xs">
                      <span className="code font-semibold">{o.id}</span>
                      <StatusPill status={o.status} />
                    </span>
                  ))}
                </div>
              )}

              <button type="button" className={`${modalStyles.secondary} mt-4 h-9 w-full`} onClick={() => setParams({ id: s.id })}>
                Ver compras y órdenes <ChevronRight size={15} aria-hidden="true" />
              </button>
            </Card>
          );
        })}
      </div>

      <SupplierModal key={detail} id={detail} onClose={() => setParams({})} />
      <NewSupplierModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

// Todo lo que se le ha comprado a un proveedor: órdenes abiertas y compradas,
// cuántas piezas y qué queda en bodega de cada una
function SupplierModal({ id, onClose }) {
  const { state, supplierById, productById } = useDemo();
  const s = supplierById[id];
  const [tab, setTab] = useState("abiertas");
  if (!s) return <Modal open={false} onClose={onClose} />;

  const orders = state.purchases.filter((p) => p.supplierId === id);
  const open = orders.filter((p) => OPEN_PO.includes(p.status));
  const done = orders.filter((p) => p.status === "recibida");
  const bought = orders.filter((p) => BOUGHT_PO.includes(p.status));
  const list = tab === "abiertas" ? open : tab === "compradas" ? done : orders;
  const lots = allLots(state).filter((lot) => lot.supplierId === id);

  // Por pieza: cuántas se le pidieron y cuántas de las suyas siguen en bodega
  const pieces = {};
  for (const po of bought) for (const l of po.lines) (pieces[l.productId] ??= { id: l.productId, units: 0, last: l.price, left: 0 }).units += l.qty;
  for (const lot of lots) if (pieces[lot.product.id]) pieces[lot.product.id].left += lotQty(lot);
  const rows = Object.values(pieces).sort((a, b) => b.units - a.units);

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={s.name}
      description={`${s.contact} · ${s.phone} · ${s.terms}`}
      footer={
        <Link to={`/app/compras/nueva?proveedor=${s.id}`} className={modalStyles.primary}>
          <Plus size={16} /> Nueva orden a este proveedor
        </Link>
      }
    >
      <div className="space-y-5">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Comprado", money(bought.reduce((a, p) => a + poTotal(p), 0))],
            ["Piezas compradas", rows.reduce((a, r) => a + r.units, 0)],
            ["Órdenes abiertas", open.length],
            ["Órdenes recibidas", done.length],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-muted/60 px-4 py-3">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="font-display text-2xl font-bold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="ordenes-proveedor" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="ordenes-proveedor" className="font-sans text-sm font-semibold">Órdenes de compra</h3>
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: "abiertas", label: "Abiertas", count: open.length },
                { value: "compradas", label: "Compradas", count: done.length },
                { value: "todas", label: "Todas", count: orders.length },
              ]}
            />
          </div>
          {list.length === 0 ? (
            <EmptyState icon={ShoppingCart} title={tab === "abiertas" ? "Sin órdenes abiertas" : "Sin órdenes"} />
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {list.map((po) => (
                <li key={po.id}>
                  <Link to={`/app/compras?orden=${po.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm hover:bg-muted/50">
                    <span className="code w-20 font-semibold">{po.id}</span>
                    <span className="min-w-32 flex-1 text-muted-foreground">
                      {fmtDate(po.date)} · {po.lines.reduce((a, l) => a + l.qty, 0)} piezas
                    </span>
                    <StatusPill status={po.status} />
                    <span className="w-24 text-right font-semibold tabular-nums">{money(poTotal(po))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="piezas-proveedor" className="space-y-3">
          <h3 id="piezas-proveedor" className="font-sans text-sm font-semibold">Lo que le hemos comprado</h3>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Todavía no hay compras aprobadas a este proveedor.</p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {rows.map((r) => {
                const p = productById[r.id];
                return (
                  <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0 flex-1">
                      <Link to={`/app/catalogo/${r.id}`} className="block truncate font-medium hover:text-brand">{p?.name}</Link>
                      <span className="text-xs text-muted-foreground">{p?.brand} · última compra a {money(r.last)}</span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      <span className="font-semibold">{r.units}</span> <span className="text-xs text-muted-foreground">compradas</span>
                      <span className="block text-xs text-muted-foreground">{r.left} en bodega</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}

function NewSupplierModal({ open, onClose }) {
  const { dispatch } = useDemo();
  const [f, setF] = useState({ name: "", contact: "", phone: "", email: "", city: "", leadDays: "2", terms: "Contado" });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      title="Nuevo proveedor"
      description="Los datos de pago y sus cambios se validan antes de usarse."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={!f.name}
            onClick={() => {
              dispatch({ type: "addSupplier", supplier: { ...f, leadDays: +f.leadDays || 1 } });
              onClose();
            }}
          >
            Guardar proveedor
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ModalField label="Nombre comercial" className="sm:col-span-2">
          <input className={modalStyles.input} value={f.name} onChange={set("name")} />
        </ModalField>
        <ModalField label="Contacto">
          <input className={modalStyles.input} value={f.contact} onChange={set("contact")} />
        </ModalField>
        <ModalField label="Teléfono">
          <input className={modalStyles.input} value={f.phone} onChange={set("phone")} />
        </ModalField>
        <ModalField label="Correo">
          <input className={modalStyles.input} value={f.email} onChange={set("email")} />
        </ModalField>
        <ModalField label="Ubicación">
          <input className={modalStyles.input} value={f.city} onChange={set("city")} />
        </ModalField>
        <ModalField label="Días de entrega">
          <input className={modalStyles.input} inputMode="numeric" value={f.leadDays} onChange={set("leadDays")} />
        </ModalField>
        <ModalField label="Condiciones">
          <input className={modalStyles.input} value={f.terms} onChange={set("terms")} />
        </ModalField>
      </div>
    </Modal>
  );
}
