import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronRight, FileText, Lock, ArrowLeftRight, Plus, History, Star, Unlink, Globe, ShoppingCart, Truck, FilePen, ClipboardList, KeyRound } from "lucide-react";
import { useDemo, available, availableTaller, physical, locationsOf, lastCountOf, OPEN_PO } from "@/store/DemoStore";
import { money, fmtDate } from "@/lib/format";
import { Card, SectionTitle, CompatPill, EmptyState, Pill, RuleNote, RefStatus, Thumb } from "@/components/ui/kit";
import { StockBreakdown } from "@/components/inventory/Lots";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { MovementRow } from "./Dashboard";
import { useRole } from "@/lib/role";
import { fieldsFor, fmtMeasure, hasValue, missingOf, pendingOf, codeOf, brandOf, PRODUCT_STATUS, altCodesOf, supplierCodeOf, sharedAltCode } from "@/lib/catalog";
import PartEditModal from "@/components/catalog/PartEditModal";
import { BrandsCard, AltCodesEdit } from "@/components/catalog/Brands";
import { API_MODE } from "@/lib/api";
import CompatFields, { emptyCompat, compatMissing, toCompat, compatDetail } from "@/components/catalog/CompatFields";

export default function ProductDetail() {
  const { id } = useParams();
  const { state, productById, supplierById } = useDemo();
  const { can } = useRole();
  const p = productById[id];
  const [modal, setModal] = useState(null); // reserve | transfer | compat | edit

  if (!p) return <EmptyState title="Repuesto no encontrado" action={<Link className={modalStyles.secondary} to="/app/catalogo">Volver al catálogo</Link>} />;

  const margin = p.price ? (p.price - p.cost) / p.price : 0;
  const techFields = fieldsFor(state.catalog, p.catId, p.subId);
  const missing = missingOf(state.catalog, p);
  const pending = pendingOf(p);
  const status = PRODUCT_STATUS[p.status] ?? PRODUCT_STATUS.activo;
  const moves = state.movements.filter((m) => m.productId === p.id).slice(0, 6);
  const coming = state.purchases.flatMap((po) => {
    const l = OPEN_PO.includes(po.status) && po.lines.find((x) => x.productId === p.id);
    return l ? [{ po, qty: l.qty - (po.received?.[p.id] || 0) }] : [];
  });

  return (
    <div className="space-y-6">
      {/* Ruta + encabezado */}
      <nav aria-label="Ruta" className="flex items-center gap-1 text-sm text-muted-foreground">
        <Link to="/app/catalogo" className="hover:text-brand">Catálogo</Link>
        <ChevronRight size={14} />
        <span className="text-foreground">Llave <span className="code">{p.sku}</span></span>
      </nav>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-4">
          <Thumb product={p} className="hidden h-16 w-16 rounded-2xl sm:grid" />
          <div className="min-w-0">
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground">{p.name}</h2>
            <p className="mt-0.5 text-muted-foreground">
              {brandOf(p)} · {p.category} › {p.subcategory}{p.oem[0] && <> · <span className="code">{p.oem[0]}</span></>}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <span title="Código del sistema para este producto en esta marca. Es el que sale en cotizaciones y facturas." className="code inline-flex items-center gap-1 rounded-full bg-brand-muted px-2.5 py-0.5 text-xs font-semibold text-brand">
                <KeyRound size={12} aria-hidden="true" /> Llave {p.sku}
              </span>
              <Pill tone={status.tone}>{status.label}</Pill>
              {(missing.length > 0 || pending.length > 0) && <Pill tone="amber">Datos por completar</Pill>}
              {p.special && <Pill tone="amber">Pieza especial · requiere aprobación para el Taller</Pill>}
              {available(p) < p.min && <Pill tone="red">Bajo mínimo</Pill>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {can.parts && (
            <button className={modalStyles.secondary} onClick={() => setModal("edit")}>
              <FilePen size={16} /> {p.status === "borrador" ? "Completar ficha" : "Editar ficha"}
            </button>
          )}
          <button className={modalStyles.secondary} onClick={() => setModal("transfer")}>
            <ArrowLeftRight size={16} /> Trasladar
          </button>
          {/* Con servidor las reservas salen de las cotizaciones aprobadas y del Taller */}
          {!API_MODE && (
            <button className={modalStyles.secondary} onClick={() => setModal("reserve")}>
              <Lock size={16} /> Reservar
            </button>
          )}
          {can.page("compras") && (
            <Link to={`/app/compras/nueva?add=${p.id}`} className={modalStyles.secondary}>
              <ShoppingCart size={16} /> Comprar
            </Link>
          )}
          {can.page("busqueda") && (
            <Link to={`/app/busqueda/x-${p.id}`} className={modalStyles.secondary} title="Catálogo externo: costo y entrega en otras fuentes">
              <Globe size={16} /> Consultar afuera
            </Link>
          )}
          <Link to={`/app/ventas/nueva?add=${p.id}`} className={modalStyles.primary}>
            <FileText size={16} /> Cotizar
          </Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Columna principal */}
        <div className="space-y-6 lg:col-span-2">
          {(missing.length > 0 || pending.length > 0) && (
            <Card className="border-amber-500/30 bg-amber-50/40 p-5 sm:p-6">
              <SectionTitle
                title={p.status === "borrador" ? "Borrador: datos por completar" : "Datos por completar"}
                subtitle={missing.length ? "Mientras falten datos obligatorios la ficha no se activa" : "En seguimiento hasta identificarlos"}
                action={
                  can.parts && (
                    <button className={`${modalStyles.primary} h-9 px-3`} onClick={() => setModal("edit")}>
                      <ClipboardList size={15} /> Completar
                    </button>
                  )
                }
              />
              <ul className="mt-4 flex flex-wrap gap-2">
                {missing.map((m) => (
                  <li key={m}><Pill tone="amber">Falta: {m}</Pill></li>
                ))}
                {pending.map((m) => (
                  <li key={m}><Pill tone="neutral">{m} por identificar</Pill></li>
                ))}
              </ul>
            </Card>
          )}

          <BrandsCard p={p} />

          {/* Existencias */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              title="Existencias"
              subtitle={!physical(p) && !p.lots?.length ? `Aún no ha entrado ninguna unidad${p.slots?.length ? ` · ${p.slots.length > 1 ? "ubicaciones asignadas" : "ubicación asignada"}: ${p.slots.join(", ")}` : ""}` : `${locationsOf(p).length} ubicaciones · principal ${p.location} · último conteo ${fmtDate(lastCountOf(p))}`}
            />
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Metric label="Físico" value={physical(p)} hint="Todo lo que hay en el local" />
              <Metric label="Reservado" value={p.reserved + (p.reservedTaller || 0)} hint="Apartado para ventas u órdenes" />
              <Metric label="Disp. mostrador" value={available(p)} hint="Zona Principal" strong />
              <Metric label="Disp. Taller" value={availableTaller(p)} hint={`Principal + Taller · mínimo ${p.min}`} danger={availableTaller(p) < p.min} />
            </div>
            {coming.length > 0 && (
              <RuleNote className="mt-4">
                <Truck size={14} className="-mt-0.5 mr-1.5 inline" aria-hidden="true" />
                En camino:{" "}
                {coming.map((c, i) => (
                  <span key={c.po.id}>
                    {i > 0 && ", "}
                    {c.qty} u. en{" "}
                    {can.page("compras") ? <Link to={`/app/compras?orden=${c.po.id}`} className="code font-semibold underline underline-offset-2">{c.po.id}</Link> : <span className="code font-semibold">{c.po.id}</span>}
                  </span>
                ))}
                . No cuentan como existencia hasta recibirlas.
              </RuleNote>
            )}
            <StockBreakdown p={p} />
            <p className="mt-3 text-xs text-muted-foreground">
              La Cuarentena nunca cuenta como disponible ni vendible. Reservar no descuenta el físico: solo la entrega lo hace.
            </p>
          </Card>

          {/* Compatibilidades */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              title="Compatibilidades"
              subtitle="Solo se confirma lo que Administración aprobó con evidencia"
              action={
                <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setModal("compat")}>
                  <Plus size={15} /> Proponer
                </button>
              }
            />
            {p.compat.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">Pieza de uso general: no depende de un vehículo específico.</p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {p.compat.map((c, i) => (
                  <li key={i} className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="font-medium text-foreground">
                        {c.make} {c.model} <span className="text-muted-foreground font-normal">· {c.years}</span>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {compatDetail(c)} · {c.source ? `Fuente: ${c.source}` : <span className="text-amber-700">Sin evidencia: no se puede confirmar</span>}
                      </div>
                    </div>
                    <CompatPill status={c.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <CrossRefs refs={p.refs ?? []} />

          {/* Movimientos */}
          <Card className="p-5 sm:p-6">
            <SectionTitle title="Movimientos recientes" />
            {moves.length ? (
              <ul className="mt-4 space-y-3">
                {moves.map((m) => (
                  <MovementRow key={m.id} mv={m} product={p} />
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">Sin movimientos recientes.</p>
            )}
          </Card>
        </div>

        {/* Ficha técnica lateral */}
        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <SectionTitle title="Precio" />
            <dl className="mt-4 space-y-2.5 text-sm">
              <Row label="Precio de venta" value={p.price > 0 ? <span className="font-display text-xl font-bold">{money(p.price)}</span> : <span className="text-amber-700">Por definir</span>} />
              {can.costs && <Row label="Costo" value={money(p.cost)} />}
              {can.costs && <Row label="Margen" value={`${(margin * 100).toFixed(0)} %`} />}
              <Row label="Vendidos (30 días)" value={`${p.sold30} u.`} />
            </dl>
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionTitle title="Fotos y documentos" />
            <Thumb product={p} size="lg" className="mt-4" />
            <p className="mt-3 text-xs text-muted-foreground">
              Aquí van las fotos reales de la pieza (varias vistas) y documentos como fichas técnicas o garantías. En la
              demo se muestra un marcador por categoría.
            </p>
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionTitle title="Códigos" subtitle="La llave identifica este ítem; los demás sirven para encontrarlo" action={<AltCodesEdit p={p} />} />
            <dl className="mt-4 space-y-2.5 text-sm">
              <Row label="Llave" value={<span className="code font-semibold">{p.sku}</span>} />
              <Row
                label="OEM principal"
                value={p.oem[0] ? <span className="code">{p.oem[0]}</span> : <span className="text-muted-foreground">{p.oemNA ? "No aplica" : "Pendiente de identificar"}</span>}
              />
              {p.barcode && <Row label="Barras" value={<span className="code">{p.barcode}</span>} />}
            </dl>
            <div className="mt-4 border-t border-border pt-3">
              <p className="text-sm font-medium text-foreground">Códigos alternos de proveedores</p>
              <p className="text-xs text-muted-foreground">Pueden ser varios por proveedor y repetirse en otros ítems. No son confiables: se guardan solo para buscar.</p>
              {altCodesOf(p).length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">Sin códigos alternos.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-sm">
                  {altCodesOf(p).map((a) => {
                    const others = sharedAltCode(state.products, p, a.code);
                    return (
                      <li key={`${a.supplierId}|${a.code}`} className="flex flex-wrap items-baseline gap-x-2">
                        <span className="code font-medium text-foreground">{a.code}</span>
                        <span className="text-xs text-muted-foreground">{a.supplierId ? supplierById[a.supplierId]?.name.split(",")[0] : "Sin proveedor"}</span>
                        {others.length > 0 && (
                          <span className="text-xs text-amber-700">
                            también en{" "}
                            {others.map((x, i) => (
                              <span key={x.id}>
                                {i > 0 && ", "}
                                <Link to={`/app/catalogo/${x.id}`} className="code underline-offset-2 hover:underline">{x.sku}</Link>
                              </span>
                            ))}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Los OEM adicionales y los números de otros fabricantes, con su evidencia, están en Referencias cruzadas.</p>
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionTitle title="Datos técnicos" subtitle={p.subcategory} />
            <dl className="mt-4 space-y-2.5 text-sm">
              <Row label="Unidad de venta" value={p.unit} />
              {p.unitSystem && <Row label="Sistema de medida" value={state.catalog.systems[p.unitSystem]} />}
              {techFields
                .filter((f) => f.req || hasValue(p.specs[f.key]))
                .map((f) => (
                  <Row key={f.key} label={f.label} value={hasValue(p.specs[f.key]) ? fmtMeasure(p.specs[f.key]) : <span className="text-amber-700">Falta</span>} />
                ))}
            </dl>
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionTitle title="Proveedores" subtitle="Con los códigos alternos que manda cada uno" />
            {p.suppliers.length === 0 && <p className="mt-4 text-sm text-muted-foreground">Proveedor por identificar.</p>}
            <ul className="mt-4 space-y-3 empty:hidden">
              {p.suppliers.map((sid, i) => {
                const s = supplierById[sid];
                return (
                  <li key={sid} className="flex items-start justify-between gap-3 text-sm">
                    <span>
                      <Link to={`/app/proveedores?id=${sid}`} className="block font-medium text-foreground hover:text-brand">{s?.name}</Link>
                      <span className="block text-muted-foreground">
                        Códigos: {supplierCodeOf(p, sid) ? <span className="code font-medium text-foreground">{supplierCodeOf(p, sid)}</span> : <span className="text-amber-700">sin registrar</span>}
                      </span>
                      <span className="text-muted-foreground">Entrega en {s?.leadDays} día{s?.leadDays !== 1 ? "s" : ""} · {s?.terms}</span>
                    </span>
                    {i === 0 && <Star size={15} className="mt-0.5 shrink-0 fill-signal text-signal" aria-label="Proveedor principal" />}
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionTitle title="Historial de cambios" />
            <ul className="mt-4 space-y-3 text-sm">
              <li className="flex gap-2.5">
                <History size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                <span>
                  Precio {money(p.price - 0.5)} → {money(p.price)}
                  <span className="block text-xs text-muted-foreground">Diógenes Ríos · {fmtDate(new Date(Date.now() - 12 * 864e5))}</span>
                </span>
              </li>
              <li className="flex gap-2.5">
                <History size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                <span>
                  Ficha creada
                  <span className="block text-xs text-muted-foreground">Ernesto Ríos · {fmtDate(new Date(Date.now() - 140 * 864e5))}</span>
                </span>
              </li>
            </ul>
          </Card>
        </div>
      </div>

      <ReserveModal open={modal === "reserve"} onClose={() => setModal(null)} p={p} />
      <TransferModal open={modal === "transfer"} onClose={() => setModal(null)} p={p} />
      <CompatModal open={modal === "compat"} onClose={() => setModal(null)} p={p} />
      <PartEditModal open={modal === "edit"} onClose={() => setModal(null)} p={p} />
    </div>
  );
}

// Referencias cruzadas: cada relación con su propia evidencia y aprobación
function CrossRefs({ refs }) {
  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle title="Referencias cruzadas" subtitle="OEM, sustituciones y números alternos con su evidencia" />
      <ul className="mt-4 divide-y divide-border">
        {refs.map((r) => (
          <li key={r.code} className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="code font-semibold text-foreground">{r.code}</span>
                <span className="text-sm text-muted-foreground">
                  {r.kind}
                  {r.maker && ` · ${r.maker}`} · {r.relation}
                </span>
              </div>
              <div className="text-xs text-muted-foreground">
                Fuente: {r.source} · {r.by} · {fmtDate(r.date)}
              </div>
              {r.note && <div className="mt-0.5 text-xs text-foreground/80">{r.note}</div>}
            </div>
            <RefStatus status={r.status} />
          </li>
        ))}
      </ul>
      <p className="mt-3 flex gap-2 rounded-xl bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
        <Unlink size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
        Cada equivalencia necesita su propia evidencia. Si A equivale a B y B a C, el sistema no asume que A equivale a C.
      </p>
    </Card>
  );
}

function Metric({ label, value, hint, strong, danger }) {
  return (
    <div className={`rounded-xl px-3.5 py-3 ${strong ? "bg-brand-muted" : "bg-muted/60"}`}>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className={`font-display text-3xl font-bold tabular-nums ${danger ? "text-destructive" : strong ? "text-brand" : "text-foreground"}`}>{value}</div>
      <div className="text-xs text-muted-foreground">{hint}</div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right text-foreground">{value}</dd>
    </div>
  );
}

function ReserveModal({ open, onClose, p }) {
  const { dispatch } = useDemo();
  const [qty, setQty] = useState(1);
  const [ref, setRef] = useState("OT-2482");
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Reservar"
      description={`${p.name} · ${available(p)} disponibles`}
      size="sm"
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={qty < 1 || qty > available(p)}
            onClick={() => {
              dispatch({ type: "reserve", productId: p.id, qty: +qty, ref });
              onClose();
            }}
          >
            Reservar {qty}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <ModalField label="Cantidad">
          <input type="number" min={1} className={modalStyles.input} value={qty} onChange={(e) => setQty(+e.target.value)} />
        </ModalField>
        <ModalField label="Para (orden, cliente o pedido)">
          <input className={modalStyles.input} value={ref} onChange={(e) => setRef(e.target.value)} />
        </ModalField>
        <RuleNote>
          Físico se queda en {physical(p)}; disponible baja a {Math.max(0, available(p) - qty)}.
        </RuleNote>
      </div>
    </Modal>
  );
}

function TransferModal({ open, onClose, p }) {
  const { dispatch } = useDemo();
  const [from, setFrom] = useState("A");
  const [to, setTo] = useState("B");
  const [qty, setQty] = useState(1);
  const [ref, setRef] = useState("");
  const valid = from !== to && qty >= 1 && qty <= p.stock[from];
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Trasladar entre zonas"
      description="El total del local no cambia: solo la ubicación."
      size="sm"
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={!valid}
            onClick={() => {
              dispatch({ type: "transfer", productId: p.id, qty: +qty, from, to, ref: ref || (to === "C" ? "Revisión de calidad" : "Traslado interno") });
              onClose();
            }}
          >
            Trasladar
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <ModalField label={`Desde (hay ${p.stock[from]})`}>
          <select className={modalStyles.input} value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="A">A · Compartida</option>
            <option value="B">B · Taller</option>
            <option value="C">C · Cuarentena</option>
          </select>
        </ModalField>
        <ModalField label="Hacia">
          <select className={modalStyles.input} value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="A">A · Compartida</option>
            <option value="B">B · Taller</option>
            <option value="C">C · Cuarentena</option>
          </select>
        </ModalField>
        <ModalField label="Cantidad">
          <input type="number" min={1} className={modalStyles.input} value={qty} onChange={(e) => setQty(+e.target.value)} />
        </ModalField>
        <ModalField label="Motivo">
          <input className={modalStyles.input} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Opcional" />
        </ModalField>
      </div>
    </Modal>
  );
}

function CompatModal({ open, onClose, p }) {
  const { dispatch } = useDemo();
  const { user } = useRole();
  const [f, setF] = useState(emptyCompat);
  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      title="Proponer compatibilidad"
      description="Queda pendiente hasta que Administración revise la evidencia. Quien propone no puede aprobar."
      size="xl"
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={compatMissing(f).length > 0 || !f.source.trim()}
            onClick={() => {
              dispatch({ type: "proposeCompat", productId: p.id, compat: toCompat(f, user) });
              setF(emptyCompat());
              onClose();
            }}
          >
            Enviar a revisión
          </button>
        </>
      }
    >
      <CompatFields value={f} onChange={setF} />
    </Modal>
  );
}
