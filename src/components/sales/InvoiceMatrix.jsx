// Factura en formato matriz: cuadrícula de código, descripción, cantidad,
// precio y total, con filas vacías hasta completar la hoja y la línea de
// totales abajo (ST + ITBMS = TOTAL). Es el formato que el negocio ya usa.
import { useEffect, useState } from "react";
import { TriangleAlert, Truck, Trash2 } from "lucide-react";
import { lineTotals } from "@/store/DemoStore";
import { Segmented } from "@/components/ui/kit";
import { marginOf, marginTone, MARGIN_LABEL } from "@/lib/margin";

import { Link } from "react-router-dom";
import { keyOf } from "@/lib/catalog";
// Celda de margen pintada completa según la ganancia
const MARGIN_CELL = {
  green: "bg-emerald-700 text-white",
  amber: "bg-amber-300 text-amber-950",
  red: "bg-red-700 text-white",
};

const n2 = (v) =>
  (v ?? 0).toLocaleString("es-PA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

// Preferencia de formato (carta o matriz), compartida entre pantallas
const KEY = "autostock-formato-doc";
const EVT = "autostock-formato-doc";
export function useDocFormat() {
  const read = () => {
    try {
      return localStorage.getItem(KEY) || "carta";
    } catch {
      return "carta";
    }
  };
  const [format, setFormat] = useState(read);
  useEffect(() => {
    const on = () => setFormat(read());
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  const set = (v) => {
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* sin almacenamiento: solo esta pantalla */
    }
    setFormat(v);
    window.dispatchEvent(new Event(EVT));
  };
  return [format, set];
}

export function DocFormatSwitch({ value, onChange, className = "" }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span className="text-xs font-medium text-muted-foreground">Formato</span>
      <Segmented
        value={value}
        onChange={onChange}
        options={[
          { value: "carta", label: "Carta" },
          { value: "matriz", label: "Matriz" },
        ]}
      />
    </div>
  );
}

/**
 * lines: líneas de venta { productId?, name?, ref?, qty, price, cost? }
 * internal: agrega costo y margen (solo personal del local)
 * edit: { qty(l, i), price(l, i), remove(i) } para editar en la misma cuadrícula
 */
// Factura en violeta tinta; cotización en azul oscuro
const TONES = {
  factura: { frame: "bg-ink", row: "bg-brand-muted" },
  cotizacion: { frame: "bg-navy", row: "bg-navy-muted" },
};

export default function InvoiceMatrix({
  title,
  lines,
  productById,
  discount,
  internal = false,
  minRows = 8,
  edit,
  warn,
  caption = "Detalle de la factura",
  tone = "factura",
  // La llave lleva a la ficha del ítem (solo dentro del local, nunca en lo que recibe el cliente)
  linkKeys = false,
  // Precio de hoy distinto del cotizado: se marca para identificarlo por la llave
  priceNow = false,
}) {
  const C = TONES[tone];
  const t = lineTotals(lines, discount);
  const compact = !edit && !internal;
  const blanks = Math.max(0, minRows - lines.length);

  const th =
    "border-b-2 border-r border-white/15 px-3 py-2.5 font-display text-sm font-bold tracking-wide uppercase last:border-r-0";
  const td = "border-b border-r border-ink/15 px-3 py-2 last:border-r-0";

  const wide = (cls) => (compact ? `hidden sm:table-cell ${cls}` : cls);

  return (
    <div className={`invoice-matrix overflow-hidden rounded-xl p-1.5 shadow-sm ${C.frame}`}>
      <p className="px-3 pt-1 pb-2 text-center font-display text-lg font-bold tracking-wide text-signal">
        {title}
      </p>
      <div
        className="overflow-x-auto rounded-md"
        tabIndex={0}
        role="region"
        aria-label={caption}
      >
        <table
          className={`w-full border-separate border-spacing-0 text-sm ${internal ? "min-w-[50rem]" : edit ? "min-w-[38rem]" : "sm:min-w-[38rem]"}`}
        >
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className={`text-white ${C.frame}`}>
              <th scope="col" className={wide(`${th} w-36 text-left`)}>
                Llave
              </th>
              <th scope="col" className={`${th} text-center`}>
                Descripción
              </th>
              <th scope="col" className={wide(`${th} w-9 px-1`)}>
                <span className="sr-only">Aviso</span>
              </th>
              <th scope="col" className={`${th} w-16 text-right`}>
                Cant
              </th>
              <th scope="col" className={wide(`${th} w-24 text-right`)}>
                Precio
              </th>
              {internal && (
                <th scope="col" className={`${th} w-24 text-right`}>
                  Costo
                </th>
              )}
              {internal && (
                <th scope="col" className={`${th} w-20 text-right`}>
                  Marg.
                </th>
              )}
              <th scope="col" className={`${th} w-28 text-right`}>
                Total
              </th>
              {edit && (
                <th scope="col" className={`${th} w-10 px-1`}>
                  <span className="sr-only">Quitar</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const p = productById[l.productId];
              // El cliente solo ve la llave del sistema: nunca OEM, código alterno ni
              // proveedor, para que no use la cotización para comprar en otro lado.
              // La pieza externa no dice de dónde viene: se ve "por pedido".
              const forClient = !internal && !edit;
              const code = p ? keyOf(p) : internal && l.ref ? l.ref : forClient ? "POR PEDIDO" : "EXTERNA";
              const changed = priceNow && p && p.price > 0 && Math.abs(p.price - l.price) >= 0.005;
              const desc = p ? `${p.name} ${p.brand}` : l.name;
              const cost = l.cost ?? p?.cost ?? 0;
              const m = marginOf(l.price, cost) * 100;
              const flag =
                warn?.(l) ||
                (!p && (forClient ? "Pieza por pedido" : "Pieza externa: se compra para este cliente"));
              return (
                <tr key={i} className={C.row}>
                  <td
                    className={wide(`${td} code text-xs font-bold uppercase whitespace-nowrap`)}
                  >
                    {linkKeys && p ? (
                      <Link to={`/app/catalogo/${p.id}`} className="underline decoration-ink/30 underline-offset-2 hover:text-brand" title={`Abrir la ficha de ${p.name} · ${p.brand}`}>
                        {code}
                      </Link>
                    ) : (
                      code
                    )}
                  </td>
                  <td className={`${td} code uppercase tracking-tight`}>
                    {desc}
                    {changed && (
                      <span className="mt-1 block text-xs font-semibold normal-case tracking-normal text-amber-800">
                        Precio de hoy {n2(p.price)} ({p.price > l.price ? "subió" : "bajó"})
                      </span>
                    )}
                    {compact && (
                      <span className="mt-1 block text-xs normal-case text-muted-foreground sm:hidden">
                        {code} · {n2(l.price)} c/u
                      </span>
                    )}
                  </td>
                  <td className={wide(`${td} px-1 text-center`)}>
                    {flag && (
                      <span
                        title={flag}
                        className="inline-grid h-6 w-6 place-items-center rounded text-amber-800"
                      >
                        {p ? (
                          <TriangleAlert size={15} aria-label={flag} />
                        ) : (
                          <Truck size={15} aria-label={flag} />
                        )}
                      </span>
                    )}
                  </td>
                  <td className={`${td} text-right font-bold tabular-nums`}>
                    {edit ? edit.qty(l, i) : l.qty}
                  </td>
                  <td className={wide(`${td} text-right font-bold tabular-nums`)}>
                    {edit ? edit.price(l, i) : n2(l.price)}
                  </td>
                  {internal && (
                    <td className={`${td} text-right tabular-nums text-ink/70`}>
                      {n2(cost)}
                    </td>
                  )}
                  {internal && (
                    <td
                      title={MARGIN_LABEL[marginTone(m / 100)]}
                      className={`${td} text-right font-bold tabular-nums ${MARGIN_CELL[marginTone(m / 100)]}`}
                    >
                      {Math.round(m)} %
                      <span className="sr-only"> · {MARGIN_LABEL[marginTone(m / 100)]}</span>
                    </td>
                  )}
                  <td className={`${td} text-right font-bold tabular-nums`}>
                    {n2(l.qty * l.price)}
                  </td>
                  {edit && (
                    <td className={`${td} px-1 text-center`}>
                      <button
                        type="button"
                        onClick={() => edit.remove(i)}
                        className="grid h-7 w-7 place-items-center rounded text-ink/50 hover:bg-white hover:text-destructive"
                        aria-label={`Quitar ${desc}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            {Array.from({ length: blanks }, (_, i) => (
              <tr
                key={`v${i}`}
                className={`text-muted-foreground ${C.row}`}
                aria-hidden="true"
              >
                <td className={wide(`${td} h-9`)} />
                <td className={`${td} h-9`} />
                <td className={wide(td)} />
                <td className={`${td} text-right tabular-nums`}>0</td>
                <td className={wide(`${td} text-right tabular-nums`)}>0.00</td>
                {internal && <td className={td} />}
                {internal && <td className={td} />}
                <td className={`${td} text-right tabular-nums`}>0.00</td>
                {edit && <td className={td} />}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-end justify-end gap-x-6 gap-y-1 px-3 pt-3 pb-1.5 font-display font-bold tabular-nums text-signal">
        <span className="text-base">
          {t.discount > 0 && (
            <span className="mr-4">DESC: −{n2(t.discount)}</span>
          )}
          ST: {n2(t.subtotal)} <span className="text-white/60">+</span> ITBMS:{" "}
          {n2(t.tax)} <span className="text-white/60">=</span>
        </span>
        <span className="flex items-baseline gap-3">
          <span className="text-base">TOTAL:</span>
          <span className="text-3xl leading-none tracking-tight">
            {n2(t.total)}
          </span>
        </span>
      </div>
    </div>
  );
}
