// Grupos de stock: de qué compra viene cada unidad y dónde está. Aquí viven las
// vistas de la ficha y de la bodega, y el selector al entregar una pieza.
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapPin, ChevronRight } from "lucide-react";
import { useDemo, LOT_ORIGIN, locationsOf, lotQty, lotRows, lotsOf, physical, suggestPicks, unitsAt, packOf } from "@/store/DemoStore";
import { UnitChips } from "./Units";
import { money, fmtDate } from "@/lib/format";
import { Segmented, ZonePill, RuleNote, ZONES } from "@/components/ui/kit";
import Modal from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { useRole } from "@/lib/role";

import { codeOf } from "@/lib/catalog";
const DAY = 864e5;
const ageOf = (date) => {
  const days = Math.max(0, Math.floor((Date.now() - new Date(date)) / DAY));
  if (days === 0) return "hoy";
  if (days < 30) return `hace ${days} ${days === 1 ? "día" : "días"}`;
  const months = Math.floor(days / 30);
  return `hace ${months} ${months === 1 ? "mes" : "meses"}`;
};

// El grupo más antiguo de lo que se puede usar (la Cuarentena no cuenta)
const oldestUsable = (p, zones = ["A", "B"]) => lotsOf(p).find((lot) => lot.places.some((x) => zones.includes(x.zone)))?.id;

function FirstBadge() {
  return <span className="rounded-full bg-signal/25 px-2 py-0.5 text-[11px] font-semibold text-signal-foreground">Usar primero</span>;
}

// Orden · proveedor · cuándo entró · costo (solo para quien puede ver costos)
export function LotMeta({ lot, link = true }) {
  const { supplierById } = useDemo();
  const { can } = useRole();
  const supplier = supplierById[lot.supplierId]?.name;
  return (
    <span className="text-xs text-muted-foreground">
      {lot.poId ? (
        link ? (
          <Link to={`/app/compras?orden=${lot.poId}`} className="code font-semibold text-foreground underline decoration-border underline-offset-2 hover:text-brand hover:decoration-brand">
            {lot.poId}
          </Link>
        ) : (
          <span className="code font-semibold text-foreground">{lot.poId}</span>
        )
      ) : (
        <span className="font-semibold text-foreground">{LOT_ORIGIN[lot.origin]}{lot.ref ? ` ${lot.ref}` : ""}</span>
      )}
      {supplier && ` · ${supplier}`} · entró {fmtDate(lot.date)} ({ageOf(lot.date)})
      {lot.pack && ` · venía en paquete de ${lot.pack.size}`}
      {can.costs && ` · costo ${money(lot.unitCost)} c/u`}
    </span>
  );
}

// Resumen de empaque de unas unidades: "4 cajas cerradas · 1 abierta"
export function packSummary(units) {
  const n = { cerrada: 0, abierta: 0, sin_caja: 0 };
  for (const u of units) n[packOf(u)]++;
  return [
    n.cerrada && `${n.cerrada} ${n.cerrada === 1 ? "caja cerrada" : "cajas cerradas"}`,
    n.abierta && `${n.abierta} ${n.abierta === 1 ? "abierta" : "abiertas"}`,
    n.sin_caja && `${n.sin_caja} sin caja`,
  ]
    .filter(Boolean)
    .join(" · ");
}

// Nombre del grupo que lleva a la página con sus piezas
export function GroupLink({ lotId, className = "" }) {
  return (
    <Link to={`/app/grupo/${lotId}`} className={`group/g inline-flex items-center gap-1 font-medium text-foreground hover:text-brand ${className}`} title="Ver las piezas de este grupo">
      Grupo <span className="code underline decoration-border underline-offset-4 group-hover/g:decoration-brand">{lotId}</span>
      <ChevronRight size={14} className="text-muted-foreground group-hover/g:text-brand" aria-hidden="true" />
    </Link>
  );
}

// Las unidades de un grupo en una ubicación
function LotLine({ row, first }) {
  return (
    <li className="flex items-start gap-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 text-sm">
          <GroupLink lotId={row.lotId} />
          {first && <FirstBadge />}
        </span>
        <LotMeta lot={row.lot} />
        <span className="block text-xs text-muted-foreground">{packSummary(unitsAt(row.lot, row.code))}</span>
      </span>
      <span className="shrink-0 pt-0.5 text-sm font-semibold tabular-nums">{row.qty} u.</span>
    </li>
  );
}

// Ventana de una pieza en Bodega: su stock separado por grupo de compra, con el
// tiempo que lleva cada uno. Respeta la zona o estante que se está filtrando.
export function PieceStockModal({ p, scope = {}, onClose }) {
  const inScope = (r) => (scope.code ? r.code === scope.code : scope.shelf ? r.code.startsWith(`${scope.shelf}-`) : scope.zone ? r.zone === scope.zone : true);
  const rows = lotRows(p).filter(inScope);
  const lots = [...new Set(rows.map((r) => r.lotId))].map((id) => rows.find((r) => r.lotId === id).lot);
  const here = rows.reduce((a, r) => a + r.qty, 0);
  const where = scope.code || scope.shelf || (scope.zone && `zona ${ZONES[scope.zone].name}`);
  const first = oldestUsable(p);
  const daysIn = (date) => Math.max(0, Math.floor((Date.now() - new Date(date)) / DAY));
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={p.name}
      description={`${p.brand} · ${codeOf(p)} · ${p.sku}`}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cerrar</button>
          <Link to={`/app/catalogo/${p.id}`} className={modalStyles.primary}>Ver ficha completa</Link>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground">Toca un grupo para ver sus piezas una por una: de qué compra vienen, quién las entregó y si la caja está cerrada.</p>
        <p className="text-sm">
          <strong className="font-display text-2xl font-bold tabular-nums">{here}</strong>{" "}
          {here === 1 ? "unidad" : "unidades"} {where ? `en ${where}` : "en toda la bodega"}
          {where && <span className="text-muted-foreground"> · {physical(p)} en total</span>}
          {lots.length > 0 && <span className="text-muted-foreground"> · {lots.length} {lots.length === 1 ? "grupo" : "grupos"}</span>}
        </p>
        {lots.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Aún no ha entrado ninguna unidad.</p>
        ) : (
          <ul className="space-y-3">
            {lots.map((lot) => {
              const mine = rows.filter((r) => r.lotId === lot.id);
              const days = daysIn(lot.date);
              return (
                <li key={lot.id} className="rounded-xl border border-border p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <GroupLink lotId={lot.id} className="text-sm font-semibold" />
                    {lots.length > 1 && lot.id === first && <FirstBadge />}
                    <span className="ml-auto font-display text-xl font-bold tabular-nums">{mine.reduce((a, r) => a + r.qty, 0)} <span className="font-sans text-xs font-normal text-muted-foreground">u.</span></span>
                  </div>
                  <p className="mt-0.5 text-sm font-medium">
                    Lleva {days === 0 ? "menos de un día" : `${days} ${days === 1 ? "día" : "días"}`} en el local
                  </p>
                  <LotMeta lot={lot} />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {mine.map((r) => (
                      <span key={r.code} className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground/80">
                        <span className="code">{r.code}</span> · {r.qty} u.
                      </span>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">{packSummary(mine.flatMap((r) => unitsAt(lot, r.code)))}</p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}

// Lo que hay de una pieza en una ubicación, grupo por grupo (bodega)
export function PlaceLots({ p, code }) {
  const first = oldestUsable(p);
  const rows = lotRows(p).filter((r) => r.code === code);
  return (
    <ul className="divide-y divide-border">
      {rows.map((r) => (
        <LotLine key={r.lotId} row={r} first={r.zone !== "C" && r.lotId === first} />
      ))}
    </ul>
  );
}

function GroupsList({ p }) {
  const first = oldestUsable(p);
  const lots = lotsOf(p);
  return (
    <ul className="mt-3 divide-y divide-border">
      {lots.map((lot) => {
        const left = lotQty(lot);
        const pct = lot.qtyIn ? Math.min(100, (left / lot.qtyIn) * 100) : 0;
        return (
          <li key={lot.id} className={`py-3 ${left ? "" : "opacity-60"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <GroupLink lotId={lot.id} className="text-sm font-semibold" />
              {lot.id === first && <FirstBadge />}
              <span className="ml-auto text-sm tabular-nums">
                {left ? (
                  <>
                    <strong className="font-display text-lg font-bold">{left}</strong> <span className="text-muted-foreground">de {lot.qtyIn} que entraron</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Agotado · entraron {lot.qtyIn}</span>
                )}
              </span>
            </div>
            <LotMeta lot={lot} />
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
            </div>
            {left > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {lot.places.map((x) => (
                  <Link key={x.code} to={`/app/inventario?ubicacion=${x.code}`} className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground/80 hover:text-brand">
                    <span className="code">{x.code}</span> · {x.qty} u.
                  </Link>
                ))}
              </div>
            )}
            {left > 0 && <p className="mt-1.5 text-xs text-muted-foreground">{packSummary((lot.units || []).filter((u) => u.place))}</p>}
          </li>
        );
      })}
    </ul>
  );
}

// Ficha de la pieza: dónde está y de qué compra viene cada unidad
export function StockBreakdown({ p }) {
  // La vista queda en la dirección: al volver desde un grupo se ve igual que antes
  const [params, setParams] = useSearchParams();
  const view = params.get("vista") === "grupo" ? "grupo" : "ubicacion";
  const setView = (v) => {
    const next = new URLSearchParams(params);
    v === "grupo" ? next.set("vista", "grupo") : next.delete("vista");
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const first = oldestUsable(p);
  const rows = lotRows(p);
  const locations = locationsOf(p);
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="text-sm font-semibold">Dónde está y de qué compra viene</h3><p className="text-xs text-muted-foreground">Toca un grupo para ver sus piezas una por una.</p></div>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "ubicacion", label: "Por ubicación", count: locations.length },
            { value: "grupo", label: "Por grupo", count: lotsOf(p).length },
          ]}
        />
      </div>

      {locations.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Aún no ha entrado ninguna unidad de esta pieza.</p>
      ) : view === "grupo" ? (
        <GroupsList p={p} />
      ) : (
        <ul className="mt-3 space-y-3">
          {locations.map((l) => (
            <li key={l.code} className="rounded-xl border border-border">
              <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/40 px-3.5 py-2">
                <MapPin size={14} className="text-muted-foreground" aria-hidden="true" />
                <Link to={`/app/inventario?ubicacion=${l.code}`} title="Ver esta ubicación en Bodega" className="code font-semibold text-foreground underline decoration-border underline-offset-4 hover:text-brand hover:decoration-brand">
                  {l.code}
                </Link>
                <span className="text-xs text-muted-foreground">{l.label}</span>
                <ZonePill zone={l.zone} />
                <span className="ml-auto font-display text-lg font-bold tabular-nums">{l.qty}</span>
              </div>
              <ul className="divide-y divide-border px-3.5">
                {rows
                  .filter((r) => r.code === l.code)
                  .map((r) => (
                    <LotLine key={r.lotId} row={r} first={r.zone !== "C" && r.lotId === first} />
                  ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex items-baseline justify-between border-t-2 border-border pt-2.5">
        <span className="font-semibold">Total físico</span>
        <span className="font-display text-lg font-bold tabular-nums">{physical(p)}</span>
      </div>
    </div>
  );
}

// Al entregar se escoge qué unidades salen. Vienen marcadas las que llegaron
// primero; se puede escoger cualquier otra (queda registrado que se salió del
// orden de llegada). Cada unidad tiene su código, así que se sabe exactamente
// cuál se vendió o se entregó.
// items: [{ key, product, qty, zones }]; onConfirm({ [key]: [{ lotId, code, qty, units }] })
export function LotPickModal({ title, description, items, confirmLabel, onClose, onConfirm }) {
  const [values, setValues] = useState(() => Object.fromEntries(items.map((it) => [it.key, suggestPicks(it.product, it.qty, it.zones).flatMap((k) => k.units)])));
  const ready = items.every((it) => values[it.key].length === it.qty);
  const toggle = (key, uid) => setValues((v) => ({ ...v, [key]: v[key].includes(uid) ? v[key].filter((x) => x !== uid) : [...v[key], uid] }));

  const outOfOrder = (it) => {
    const suggested = new Set(suggestPicks(it.product, it.qty, it.zones).flatMap((k) => k.units));
    return values[it.key].some((u) => !suggested.has(u));
  };

  const picksOf = (it) =>
    lotRows(it.product, it.zones)
      .map((r) => {
        const units = unitsAt(r.lot, r.code).filter((u) => values[it.key].includes(u.id)).map((u) => u.id);
        return { lotId: r.lotId, code: r.code, qty: units.length, units };
      })
      .filter((k) => k.qty > 0);

  return (
    <Modal
      open
      onClose={onClose}
      closeOnBackdrop={false}
      size="lg"
      title={title}
      description={description}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button className={modalStyles.primary} disabled={!ready} onClick={() => onConfirm(Object.fromEntries(items.map((it) => [it.key, picksOf(it)])))}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <p className="text-sm text-muted-foreground">Toca las unidades que salen. Cada una lleva su código: así se sabe exactamente cuál se entregó.</p>
        {items.map((it) => {
          const rows = lotRows(it.product, it.zones);
          const total = values[it.key].length;
          const stock = rows.reduce((a, r) => a + r.qty, 0);
          const first = rows[0]?.lotId;
          return (
            <section key={it.key} aria-label={it.product.name}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-sans text-sm font-semibold">{it.product.name} · {it.product.brand}</h3>
                <p role="status" className={`text-sm font-semibold tabular-nums ${total === it.qty ? "text-emerald-700" : "text-amber-700"}`}>
                  {total} de {it.qty}
                </p>
              </div>
              <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
                {rows.map((r) => (
                  <li key={`${r.lotId}|${r.code}`} className="space-y-2 px-3.5 py-2.5">
                    <span className="block">
                      <span className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium">Grupo <span className="code">{r.lotId}</span></span>
                        <span className="code text-xs text-muted-foreground">{r.code}</span>
                        <span className="text-xs text-muted-foreground">· hay {r.qty}</span>
                        {r.lotId === first && <FirstBadge />}
                      </span>
                      <LotMeta lot={r.lot} link={false} />
                    </span>
                    <UnitChips units={unitsAt(r.lot, r.code)} selected={values[it.key]} onToggle={(uid) => toggle(it.key, uid)} max={it.qty} />
                  </li>
                ))}
              </ul>
              {stock < it.qty && (
                <RuleNote tone="amber" className="mt-2">
                  Solo hay {stock} en {it.zones.length > 1 ? "las zonas permitidas" : "la zona Principal"}. Traslada o recibe piezas antes de entregar.
                </RuleNote>
              )}
              {stock >= it.qty && total === it.qty && outOfOrder(it) && (
                <p className="mt-2 text-xs font-medium text-amber-700">Fuera del orden de llegada: hay unidades más antiguas. Queda registrado en el movimiento.</p>
              )}
            </section>
          );
        })}
      </div>
    </Modal>
  );
}
