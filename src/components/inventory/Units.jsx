// Unidades individuales: cada pieza física de un grupo con su propio código.
// Sirven para escoger exactamente cuál sale, saber de qué compra vino y
// separar solo la que vino mal (cuarentena, devolución, garantía).
import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ShieldAlert, Undo2, ExternalLink, MapPin, Receipt, Wrench, History } from "lucide-react";
import { useDemo, findUnit, UNIT_STATUS, PACK, packOf } from "@/store/DemoStore";
import { Pill, ZonePill, RuleNote } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { fmtDate, fmtDateTime, money } from "@/lib/format";
import { codeOf, brandOf } from "@/lib/catalog";
import { useRole } from "@/lib/role";

const DAY = 864e5;
const daysSince = (d) => Math.max(0, Math.floor((Date.now() - new Date(d)) / DAY));
const daysLabel = (n) => (n === 0 ? "hoy" : n === 1 ? "hace 1 día" : `hace ${n} días`);

export function UnitStatus({ unit }) {
  const s = UNIT_STATUS[unit.status] ?? UNIT_STATUS.bodega;
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Pill tone={s.tone}>{s.label}</Pill>
      {unit.claim && <Pill tone="amber">Reclamo al proveedor</Pill>}
    </span>
  );
}

// Número corto dentro del grupo: "#07"
export const unitShort = (u) => `#${String(u.n).padStart(2, "0")}`;

// Fichas seleccionables de unidades (para escoger cuáles salen)
export function UnitChips({ units, selected, onToggle, max }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {units.map((u) => {
        const on = selected.includes(u.id);
        const full = !on && max != null && selected.length >= max;
        return (
          <button
            key={u.id}
            type="button"
            aria-pressed={on}
            disabled={full}
            onClick={() => onToggle(u.id)}
            title={`${u.id}${u.serial ? ` · serie ${u.serial}` : ""}`}
            className={`pressable code inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-semibold disabled:opacity-40 ${
              on ? "border-brand bg-brand text-brand-foreground" : "border-border bg-card text-foreground hover:bg-muted"
            }`}
          >
            {on && <Check size={12} aria-hidden="true" />}
            {unitShort(u)}
            {u.serial && <span className="font-normal opacity-80">· {u.serial}</span>}
          </button>
        );
      })}
    </div>
  );
}

// Unidades de un grupo, una por fila, con enlace a la ficha de cada una
export function LotUnits({ lot }) {
  const [all, setAll] = useState(false);
  const units = (lot.units || []).slice().sort((a, b) => a.n - b.n);
  const here = units.filter((u) => u.place);
  const list = all ? units : here;
  const out = units.length - here.length;
  return (
    <div className="mt-2 rounded-xl border border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-xs">
        <span className="text-muted-foreground">
          {here.length} en el local{out > 0 && ` · ${out} ya salieron`}
        </span>
        {out > 0 && (
          <button type="button" className="font-semibold text-brand hover:underline" onClick={() => setAll((v) => !v)}>
            {all ? "Solo las que están en el local" : "Ver también las que salieron"}
          </button>
        )}
      </div>
      {list.length === 0 ? (
        <p className="px-3 py-3 text-sm text-muted-foreground">Ninguna unidad de este grupo sigue en el local.</p>
      ) : (
        <ul className="max-h-72 divide-y divide-border overflow-y-auto">
          {list.map((u) => {
            const last = u.events[u.events.length - 1];
            return (
              <li key={u.id}>
                <UnitButton uid={u.id} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left text-sm hover:bg-muted/40">
                  <span className="code w-24 shrink-0 font-semibold text-foreground">{u.id}</span>
                  <span className="code w-16 shrink-0 text-xs text-muted-foreground">{u.place ?? "—"}</span>
                  <UnitStatus unit={u} />
                  {u.serial && <span className="text-xs text-muted-foreground">Serie <span className="code">{u.serial}</span></span>}
                  <span className="ml-auto text-xs text-muted-foreground">{last.type} · {fmtDate(last.at)}</span>
                </UnitButton>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// Botón que abre el perfil de una unidad. El modal se monta aquí mismo para que
// funcione también dentro de otra ventana (p. ej. la pieza en Bodega).
export function UnitButton({ uid, className = "", title, children }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} title={title ?? `Ver la unidad ${uid}`} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && <UnitModal uid={uid} onClose={() => setOpen(false)} />}
    </>
  );
}

// Unidades como fichas pequeñas (#03 #04…); cada una abre su perfil
export function UnitLinks({ units, label }) {
  if (!units.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label={label ?? "Unidades"}>
      {units.map((u) => (
        <UnitButton
          key={u.id}
          uid={u.id}
          title={`${u.id}${u.serial ? ` · serie ${u.serial}` : ""} · ${UNIT_STATUS[u.status]?.label ?? ""}`}
          className={`pressable code inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-semibold hover:border-brand hover:text-brand ${
            u.status === "cuarentena" ? "border-destructive/40 bg-destructive/5 text-destructive" : u.place ? "border-border bg-card text-foreground" : "border-dashed border-border bg-muted/40 text-muted-foreground"
          }`}
        >
          {unitShort(u)}
          {u.claim && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-label="con reclamo" />}
        </UnitButton>
      ))}
    </div>
  );
}

// Perfil de una unidad: de qué grupo es, quién la entregó, cuándo llegó,
// dónde está o a quién se entregó, y lo último que le pasó.
export function UnitModal({ uid, onClose }) {
  const { state, dispatch, supplierById, clientById } = useDemo();
  const { can, user } = useRole();
  const [quarantine, setQuarantine] = useState(false);
  const [reason, setReason] = useState("");
  const found = findUnit(state, uid);
  if (!found) return null;
  const { p, lot, unit } = found;
  const canAct = can.page("inventario");
  const arrived = unit.events[0];
  const sale = unit.outRef && state.sales.find((x) => x.id === unit.outRef);
  const tallerId = unit.status === "taller" && unit.outRef?.split(" · ")[0];
  const request = tallerId && state.tallerRequests.find((r) => r.id === tallerId);
  const outAt = !unit.place && unit.events.findLast((e) => e.from)?.at;
  const siblings = lot.units || [];
  const here = siblings.filter((u) => u.place).length;
  const supplier = supplierById[lot.supplierId]?.name;

  const rows = [
    ["Grupo", <span key="g"><Link to={`/app/grupo/${lot.id}`} onClick={onClose} className="code font-semibold underline decoration-border underline-offset-2 hover:text-brand">{lot.id}</Link> <span className="text-muted-foreground">· unidad {unit.n} de {siblings.length}</span></span>],
    ["Llegó", <span key="l">{fmtDateTime(arrived.at)} <span className="text-muted-foreground">({daysLabel(daysSince(arrived.at))})</span></span>],
    lot.poId && ["Orden de compra", <Link key="o" to={`/app/compras?orden=${lot.poId}`} className="code font-semibold underline decoration-border underline-offset-2 hover:text-brand">{lot.poId}</Link>],
    ["Proveedor", supplier ?? (lot.poId ? "—" : "No vino de una compra")],
    ["Quién lo entregó", lot.deliveredBy || <span key="d" className="text-muted-foreground">No se anotó</span>],
    lot.invoice && ["Factura del proveedor", <span key="f" className="code">{lot.invoice}</span>],
    ["Quién lo recibió", lot.by || "—"],
    can.costs && ["Costo", `${money(lot.unitCost)} c/u`],
    unit.place && [
      "Empaque",
      <span key="e" className="inline-flex flex-wrap justify-end gap-1">
        {Object.entries(PACK).map(([k, v]) => (
          <button
            key={k}
            type="button"
            disabled={!canAct}
            aria-pressed={packOf(unit) === k}
            onClick={() => packOf(unit) !== k && dispatch({ type: "unitPack", unitId: unit.id, pack: k, by: user })}
            className={`rounded-md border px-2 py-0.5 text-xs font-semibold disabled:cursor-default ${packOf(unit) === k ? "border-brand bg-brand text-brand-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}
          >
            {v.label}
          </button>
        ))}
      </span>,
    ],
    ["Serie del fabricante", unit.serial ? <span key="s" className="code">{unit.serial}</span> : <span key="s" className="text-muted-foreground">Sin registrar</span>],
  ].filter(Boolean);

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={<span className="font-mono">{unit.id}</span>}
      description={`${p.name} · ${brandOf(p)} · ${codeOf(p)}`}
      headerExtra={<UnitStatus unit={unit} />}
      footer={
        quarantine ? (
          <>
            <button className={modalStyles.secondary} onClick={() => setQuarantine(false)}>Cancelar</button>
            <button
              className={modalStyles.danger}
              disabled={reason.trim().length < 4}
              onClick={() => {
                dispatch({ type: "unitQuarantine", unitId: unit.id, reason: reason.trim(), by: user });
                setQuarantine(false);
                setReason("");
              }}
            >
              <ShieldAlert size={16} /> Enviar a cuarentena
            </button>
          </>
        ) : (
          <>
            <Link to={`/app/unidad/${unit.id}`} className={modalStyles.secondary} onClick={onClose}>
              <ExternalLink size={16} /> Historia completa
            </Link>
            {canAct && unit.place && unit.zone !== "C" && (
              <button className={modalStyles.secondary} onClick={() => setQuarantine(true)}>
                <ShieldAlert size={16} /> Enviar a cuarentena
              </button>
            )}
            {canAct && unit.zone === "C" && (
              <button className={modalStyles.secondary} onClick={() => dispatch({ type: "unitRelease", unitId: unit.id, by: user })}>
                <Undo2 size={16} /> Apta: devolver a la venta
              </button>
            )}
            <button className={modalStyles.primary} onClick={onClose}>Cerrar</button>
          </>
        )
      }
    >
      <div className="space-y-5">
        {/* Dónde está ahora */}
        <div className="rounded-xl bg-muted/50 p-3.5">
          {unit.place ? (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <MapPin size={16} className="text-muted-foreground" aria-hidden="true" />
              Está en <span className="font-mono text-base font-bold">{unit.place}</span>
              <ZonePill zone={unit.zone} />
              <span className="text-muted-foreground">· lleva {daysSince(arrived.at)} días en el local</span>
            </p>
          ) : sale ? (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <Receipt size={16} className="text-muted-foreground" aria-hidden="true" />
              Vendida en <span className="code font-semibold">{sale.id}</span> a <strong>{clientById[sale.clientId]?.name ?? "cliente de mostrador"}</strong> el {fmtDate(outAt)}
            </p>
          ) : request ? (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <Wrench size={16} className="text-muted-foreground" aria-hidden="true" />
              Entregada al Taller: orden <strong>{request.order}</strong> ({request.mechanic}) el {fmtDate(outAt)}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">{UNIT_STATUS[unit.status]?.label}{outAt ? ` el ${fmtDate(outAt)}` : ""}.</p>
          )}
          {unit.claim && <p className="mt-2 text-sm font-medium text-amber-700">Reclamo al proveedor: {unit.claim.reason}</p>}
        </div>

        {quarantine && (
          <div className="space-y-2">
            <RuleNote tone="amber">Solo esta unidad se separa. El resto del grupo {lot.id} sigue a la venta.</RuleNote>
            <ModalField label="¿Qué tiene?">
              <textarea autoFocus rows={2} className={modalStyles.textarea} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: caja golpeada, rosca dañada, llegó abierta" />
            </ModalField>
          </div>
        )}

        {/* De dónde viene */}
        <section aria-label="De dónde viene">
          <h3 className="mb-2 font-sans text-sm font-semibold">De dónde viene</h3>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-border/60 pb-1.5">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            Del grupo {lot.id}: {here} siguen en el local de {siblings.length} que entraron.
          </p>
        </section>

        {/* Lo último que le pasó */}
        <section aria-label="Lo último que le pasó">
          <h3 className="mb-2 font-sans text-sm font-semibold">Lo último que le pasó</h3>
          <ol className="space-y-2">
            {unit.events
              .slice(-4)
              .reverse()
              .map((e, i) => (
                <li key={i} className="flex gap-2.5 text-sm">
                  <History size={14} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="font-medium">{e.type}</span>
                    {(e.from || e.to) && (
                      <span className="text-muted-foreground">
                        {" "}· <span className="code">{e.from ?? "—"}</span> → <span className="code">{e.to ?? "fuera"}</span>
                      </span>
                    )}
                    {e.note && <span className="text-muted-foreground"> · {e.note}</span>}
                    <span className="block text-xs text-muted-foreground">
                      {fmtDateTime(e.at)}
                      {e.by && ` · ${e.by}`}
                    </span>
                  </span>
                </li>
              ))}
          </ol>
        </section>
      </div>
    </Modal>
  );
}
