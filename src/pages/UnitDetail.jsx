// Ficha de una unidad: una pieza física concreta. Dice de qué grupo y compra
// viene, cuándo llegó, dónde está o a quién se entregó, y todo lo que le pasó.
// Desde aquí se separa solo esa unidad (cuarentena, reclamo) sin tocar el resto.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronRight, ShieldAlert, Undo2, Tag, Printer, History, PackageCheck, Truck, MapPin, Receipt, Wrench, Barcode } from "lucide-react";
import { useDemo, findUnit, physical, UNIT_STATUS } from "@/store/DemoStore";
import { Card, SectionTitle, EmptyState, RuleNote, ZonePill, Thumb } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { LotMeta } from "@/components/inventory/Lots";
import { UnitStatus, unitShort } from "@/components/inventory/Units";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { codeOf, brandOf } from "@/lib/catalog";
import { useRole } from "@/lib/role";
import { API_MODE, api } from "@/lib/api";

const DAY = 864e5;
const days = (from, to = Date.now()) => Math.max(0, Math.floor((new Date(to) - new Date(from)) / DAY));

export default function UnitDetail() {
  const { uid } = useParams();
  const { state, dispatch, clientById } = useDemo();
  const { can, user } = useRole();
  const [modal, setModal] = useState(null); // cuarentena | reclamo | serie | etiqueta
  const local = findUnit(state, uid);
  // Con servidor, la historia completa de la unidad se pide al abrirla
  const [history, setHistory] = useState(null);
  useEffect(() => {
    if (!API_MODE) return;
    let alive = true;
    api.get(`/inventory/units/${encodeURIComponent(uid)}/history`).then((h) => alive && setHistory(h)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [uid, state]);
  const found =
    local && history?.length
      ? { ...local, unit: { ...local.unit, events: history.map((e) => ({ at: e.at, type: e.type, ref: e.ref, from: e.from, to: e.to, by: e.by, note: e.note })) } }
      : local;
  if (!found)
    return <EmptyState title="Unidad no encontrada" text={`No hay ninguna unidad con el código ${uid}.`} action={<Link className={modalStyles.secondary} to="/app/catalogo">Volver al catálogo</Link>} />;

  const { p, lot, unit } = found;
  const canAct = can.page("inventario");
  const arrived = unit.events[0];
  const siblings = lot.units || [];
  const count = (st) => siblings.filter((u) => u.status === st).length;
  const groupSummary = Object.keys(UNIT_STATUS)
    .map((st) => [st, count(st)])
    .filter(([, n]) => n)
    .map(([st, n]) => `${n} ${UNIT_STATUS[st].label.toLowerCase()}`)
    .join(" · ");

  // A quién salió: la venta (cliente, fecha) o la solicitud del Taller
  const sale = unit.outRef && state.sales.find((s) => s.id === unit.outRef);
  const tallerId = unit.status === "taller" && unit.outRef?.split(" · ")[0];
  const request = tallerId && state.tallerRequests.find((r) => r.id === tallerId);
  const outAt = !unit.place && unit.events.findLast((e) => e.from)?.at;
  const ret = state.returns.find((r) => r.unitIds?.includes(unit.id));
  const inStore = !!unit.place;

  return (
    <div className="space-y-6">
      <nav aria-label="Ruta" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <Link to="/app/catalogo" className="hover:text-brand">Catálogo</Link>
        <ChevronRight size={14} />
        <Link to={`/app/catalogo/${p.id}`} className="code hover:text-brand">{p.sku}</Link>
        <ChevronRight size={14} />
        <span className="code text-foreground">{unit.id}</span>
      </nav>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-4">
          <Thumb product={p} className="hidden h-16 w-16 rounded-2xl sm:grid" />
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Unidad {unitShort(unit)} del grupo <span className="code">{lot.id}</span></p>
            <h2 className="font-mono text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{unit.id}</h2>
            <p className="mt-0.5">
              <Link to={`/app/catalogo/${p.id}`} className="font-semibold text-foreground hover:text-brand">{p.name}</Link>
              <span className="text-muted-foreground"> · {brandOf(p)} · <span className="code">{codeOf(p)}</span></span>
            </p>
            <div className="mt-2">
              <UnitStatus unit={unit} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={modalStyles.secondary} onClick={() => setModal("etiqueta")}>
            <Printer size={16} /> Etiqueta
          </button>
          {canAct && (
            <button className={modalStyles.secondary} onClick={() => setModal("serie")}>
              <Barcode size={16} /> {unit.serial ? "Cambiar serie" : "Registrar serie"}
            </button>
          )}
          {canAct && inStore && unit.zone !== "C" && (
            <button className={modalStyles.danger} onClick={() => setModal("cuarentena")}>
              <ShieldAlert size={16} /> Enviar a cuarentena
            </button>
          )}
          {canAct && unit.zone === "C" && (
            <>
              {lot.supplierId && !unit.claim && (
                <button className={modalStyles.secondary} onClick={() => setModal("reclamo")}>
                  <Truck size={16} /> Reclamar al proveedor
                </button>
              )}
              <button className={modalStyles.primary} onClick={() => dispatch({ type: "unitRelease", unitId: unit.id, by: user })}>
                <Undo2 size={16} /> Apta: devolver a la venta
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Dónde está ahora */}
          <Card className="p-5 sm:p-6">
            <SectionTitle title={inStore ? "Dónde está" : "A dónde fue"} />
            {inStore ? (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <MapPin size={18} className="text-muted-foreground" aria-hidden="true" />
                <Link to={`/app/inventario?ubicacion=${unit.place}`} className="font-mono text-lg font-bold text-foreground hover:text-brand">{unit.place}</Link>
                <ZonePill zone={unit.zone} />
                <span className="text-sm text-muted-foreground">Lleva {days(arrived.at)} días en el local</span>
              </div>
            ) : (
              <div className="mt-4 space-y-2 text-sm">
                {sale ? (
                  <p className="flex flex-wrap items-center gap-2">
                    <Receipt size={16} className="text-muted-foreground" aria-hidden="true" />
                    Vendida en{" "}
                    <Link to={`/app/ventas?doc=${sale.id}`} className="code font-semibold underline underline-offset-2 hover:text-brand">{sale.id}</Link>
                    a <strong>{clientById[sale.clientId]?.name ?? "cliente de mostrador"}</strong> el {fmtDate(outAt)}
                  </p>
                ) : request ? (
                  <p className="flex flex-wrap items-center gap-2">
                    <Wrench size={16} className="text-muted-foreground" aria-hidden="true" />
                    Entregada al Taller para la orden <strong>{request.order}</strong> ({request.mechanic}) el {fmtDate(outAt)}
                  </p>
                ) : (
                  <p className="text-muted-foreground">{UNIT_STATUS[unit.status]?.label}{outAt ? ` el ${fmtDate(outAt)}` : ""}.</p>
                )}
                {sale && (
                  <RuleNote>
                    Si el cliente la devuelve o reclama garantía, se registra esta misma unidad: vuelve a su grupo {lot.id} en Cuarentena y
                    se sabe de qué compra y proveedor vino. Han pasado {days(outAt)} días desde la venta.
                  </RuleNote>
                )}
              </div>
            )}
            {ret && (
              <p className="mt-3 text-sm">
                Devolución <Link to="/app/devoluciones" className="code font-semibold underline underline-offset-2">{ret.id}</Link>: {ret.reason}
              </p>
            )}
            {unit.claim && (
              <RuleNote tone="amber" className="mt-3">
                Reclamo al proveedor desde el {fmtDate(unit.claim.at)}: {unit.claim.reason}
              </RuleNote>
            )}
          </Card>

          {/* Historia */}
          <Card className="p-5 sm:p-6">
            <SectionTitle title="Historia de esta unidad" subtitle="Cada entrada, traslado y salida con fecha y quién lo hizo" />
            <ol className="mt-4 space-y-3">
              {unit.events
                .slice()
                .reverse()
                .map((e, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <History size={15} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="font-medium text-foreground">{e.type}</span>
                      {(e.from || e.to) && (
                        <span className="text-muted-foreground">
                          {" "}
                          · <span className="code">{e.from ?? "—"}</span> → <span className="code">{e.to ?? "fuera del local"}</span>
                        </span>
                      )}
                      {e.ref && <span className="text-muted-foreground"> · <span className="code">{e.ref}</span></span>}
                      {e.note && <span className="block text-muted-foreground">{e.note}</span>}
                      <span className="block text-xs text-muted-foreground">
                        {fmtDateTime(e.at)}
                        {e.by && ` · ${e.by}`}
                      </span>
                    </span>
                  </li>
                ))}
            </ol>
          </Card>
        </div>

        {/* Lateral: grupo de origen */}
        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <SectionTitle title="Grupo de origen" subtitle={`Grupo ${lot.id}`} />
            <div className="mt-3 space-y-3 text-sm">
              <p className="flex items-start gap-2">
                <PackageCheck size={16} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <LotMeta lot={lot} />
              </p>
              <p>
                Llegó el <strong>{fmtDate(arrived.at)}</strong> junto con {siblings.length - 1} {siblings.length - 1 === 1 ? "unidad más" : "unidades más"}.
              </p>
              {(lot.deliveredBy || lot.invoice) && (
                <p>
                  {lot.deliveredBy && <>Lo entregó <strong>{lot.deliveredBy}</strong></>}
                  {lot.invoice && <> · factura <span className="code">{lot.invoice}</span></>}
                  {lot.by && <> · lo recibió {lot.by}</>}
                </p>
              )}
              <p className="text-muted-foreground">{groupSummary}</p>
              <Link to={`/app/catalogo/${p.id}`} className="inline-block font-semibold text-brand hover:underline">
                Ver todo el grupo en la ficha →
              </Link>
            </div>
          </Card>
          <Card className="p-5 sm:p-6">
            <SectionTitle title="Identificación" />
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Código de unidad</dt>
                <dd className="code font-semibold">{unit.id}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Serie del fabricante</dt>
                <dd className={unit.serial ? "code font-semibold" : "text-muted-foreground"}>{unit.serial || "Sin registrar"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Repuesto</dt>
                <dd className="code">{p.sku}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Existencia total del repuesto</dt>
                <dd className="tabular-nums">{physical(p)}</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>

      <ReasonModal
        open={modal === "cuarentena"}
        onClose={() => setModal(null)}
        title={`Enviar ${unit.id} a cuarentena`}
        description="Solo esta unidad se separa: el resto del grupo sigue a la venta. No cambia el total, sí lo vendible."
        label="¿Qué tiene?"
        placeholder="Ej.: caja golpeada, rosca dañada, llegó abierta"
        confirm="Enviar a cuarentena"
        onConfirm={(reason) => dispatch({ type: "unitQuarantine", unitId: unit.id, reason, by: user })}
      />
      <ReasonModal
        open={modal === "reclamo"}
        onClose={() => setModal(null)}
        title={`Reclamar ${unit.id} al proveedor`}
        description={`Se reclama con la compra ${lot.poId ?? lot.ref ?? ""}: el proveedor sabe exactamente qué unidad y de qué entrega.`}
        label="Motivo del reclamo"
        placeholder="Ej.: defecto de fábrica, no coincide con la ficha"
        confirm="Registrar reclamo"
        onConfirm={(reason) => dispatch({ type: "unitClaim", unitId: unit.id, reason, by: user })}
      />
      <SerialModal open={modal === "serie"} onClose={() => setModal(null)} unit={unit} onSave={(serial) => dispatch({ type: "unitSerial", unitId: unit.id, serial, by: user })} />
      <LabelModal open={modal === "etiqueta"} onClose={() => setModal(null)} p={p} lot={lot} unit={unit} />
    </div>
  );
}

function ReasonModal({ open, onClose, title, description, label, placeholder, confirm, onConfirm }) {
  const [text, setText] = useState("");
  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      title={title}
      description={description}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={text.trim().length < 4}
            onClick={() => {
              onConfirm(text.trim());
              setText("");
              onClose();
            }}
          >
            {confirm}
          </button>
        </>
      }
    >
      <ModalField label={label}>
        <textarea rows={2} className={modalStyles.textarea} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
      </ModalField>
    </Modal>
  );
}

function SerialModal({ open, onClose, unit, onSave }) {
  const [text, setText] = useState(unit.serial ?? "");
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Serie o código del fabricante"
      description="El número que trae la pieza o su caja (si lo tiene). Se puede buscar desde el catálogo."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            onClick={() => {
              onSave(text);
              onClose();
            }}
          >
            Guardar
          </button>
        </>
      }
    >
      <ModalField label="Serie">
        <input className={`${modalStyles.input} code`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ej.: 4BX2210K" />
      </ModalField>
    </Modal>
  );
}

// Etiqueta para pegar en la pieza: al escanearla se abre esta unidad
function LabelModal({ open, onClose, p, lot, unit }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Etiqueta de la unidad"
      description="Se imprime al recibir la compra y se pega en cada pieza o en su caja. Al escanearla se abre esta ficha."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cerrar</button>
          <button className={modalStyles.primary} onClick={() => window.print()}>
            <Printer size={16} /> Imprimir
          </button>
        </>
      }
    >
      <div className="mx-auto w-full max-w-xs rounded-xl border-2 border-dashed border-border bg-white p-4 text-black">
        <p className="truncate text-xs font-semibold">{p.name}</p>
        <p className="text-[11px]">{brandOf(p)} · {codeOf(p)}</p>
        <Bars text={unit.id} />
        <p className="text-center font-mono text-lg font-bold tracking-wide">{unit.id}</p>
        <div className="mt-1 flex justify-between text-[11px]">
          <span>Grupo {lot.id}</span>
          <span>Entró {fmtDate(unit.events[0].at)}</span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span><Tag size={10} className="mr-0.5 inline" aria-hidden="true" />{p.sku}</span>
          {lot.poId && <span>{lot.poId}</span>}
        </div>
      </div>
    </Modal>
  );
}

// Barras ilustrativas (en producción, Code 128 o QR con el código de la unidad)
function Bars({ text }) {
  const bits = [...text].flatMap((c) => c.charCodeAt(0).toString(2).padStart(7, "0").split("").map(Number));
  return (
    <svg viewBox={`0 0 ${bits.length * 2} 40`} className="my-2 h-12 w-full" preserveAspectRatio="none" aria-hidden="true">
      {bits.map((b, i) => (b ? <rect key={i} x={i * 2} y={0} width={1.4} height={40} fill="black" /> : null))}
    </svg>
  );
}
