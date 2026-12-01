// Detalle de un indicador del panel: lista los documentos que forman la cifra
// (RF-ADM-02: "abrir detalle y evidencia"). En la demo se arma con los datos de db.json.
import { Link } from "react-router-dom";
import { ChevronRight, FileSearch } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { available, lineTotals } from "@/store/DemoStore";
import { money, num, fmtDate, fmtDateTime } from "@/lib/format";
import { closedSessions, diffTotal } from "@/lib/cash";
import { MarginPill } from "@/lib/margin";

const sameMonth = (d, ref = new Date()) => {
  const x = new Date(d);
  return x.getMonth() === ref.getMonth() && x.getFullYear() === ref.getFullYear();
};
const sameDay = (d) => new Date(d).toDateString() === new Date().toDateString();
const saleTotal = (s) => lineTotals(s.lines, s.discount).subtotal;

// Cada indicador devuelve: título, nota de cálculo, columnas y filas { cells, to }
export function buildDetail(key, { state, m, fin, productById, clientById, supplierById }) {
  const sold = state.sales.filter((s) => ["facturada"].includes(s.status));
  const days = state.monthSeries.map((d) => ({
    cells: [`Día ${d.day}`, "Resumen diario", money(d.counter), money(d.taller), money(d.counter + d.taller)],
  }));
  const saleRow = (s) => ({
    cells: [s.id, clientById[s.clientId]?.name || "—", fmtDateTime(s.date), s.origin, money(saleTotal(s))],
    to: `/app/ventas?doc=${s.id}`,
  });
  const productRow = (p, value) => ({
    cells: [p.sku, p.name, p.category, value],
    to: `/app/catalogo/${p.id}`,
  });

  switch (key) {
    case "ventas":
    case "ventas_netas":
      return {
        title: "Ventas netas",
        note: `${fin.label}. Ventas cobradas sin ITBMS. Los días anteriores aparecen resumidos; los de hoy, documento por documento. Las piezas entregadas al Taller se cuentan una sola vez.`,
        columns: ["Documento", "Cliente / detalle", "Fecha", "Origen", "Monto"],
        rows: [
          ...sold.filter((s) => sameDay(s.date)).map(saleRow),
          ...[...state.monthSeries].reverse().map((d) => ({
            cells: [`Día ${d.day}`, `Mostrador ${money(d.counter)} · Taller ${money(d.taller)}`, fmtDate(d.date), "Resumen", money(d.counter + d.taller)],
          })),
        ],
        total: money(fin.sales),
      };
    case "costo":
      return {
        title: "Costo de ventas",
        note: "Costo de las piezas vendidas, al costo registrado en cada línea. Los días anteriores se estiman con el costo promedio de la tienda.",
        columns: ["Documento", "Cliente", "Fecha", "Venta", "Costo"],
        rows: sold
          .filter((s) => sameDay(s.date))
          .map((s) => ({
            cells: [s.id, clientById[s.clientId]?.name || "—", fmtDateTime(s.date), money(saleTotal(s)), money(s.lines.reduce((a, l) => a + l.qty * (l.cost ?? productById[l.productId]?.cost ?? 0), 0))],
            to: `/app/ventas?doc=${s.id}`,
          })),
        total: money(fin.cost),
      };
    case "utilidad":
    case "bruta":
    case "operativo":
      return {
        title: key === "bruta" ? "Utilidad bruta" : "Resultado operativo",
        note: "La utilidad no equivale a efectivo: hay ventas por cobrar, anticipos y compras de inventario que no son gasto.",
        columns: ["Concepto", "Cálculo", "Monto"],
        rows: [
          { cells: ["Ventas netas", "Ventas cobradas sin ITBMS", money(fin.sales)] },
          { cells: ["− Costo de ventas", "Costo de las piezas vendidas", money(fin.cost)] },
          { cells: ["= Utilidad bruta", `Margen ${fin.sales ? ((fin.gross / fin.sales) * 100).toFixed(1) : 0} %`, money(fin.gross)] },
          { cells: ["− Gastos", "Gastos aprobados o pagados del área", money(fin.expenses)] },
          { cells: ["= Resultado operativo", `Margen ${(fin.margin * 100).toFixed(1)} %`, money(fin.operating)] },
        ],
      };
    case "compras": {
      const list = state.purchases.filter((p) => ["aprobada", "enviada", "parcial", "recibida"].includes(p.status) && sameMonth(p.date));
      return {
        title: "Compras",
        note: "Órdenes de compra aprobadas, enviadas, parciales o recibidas. Son inventario, no gasto.",
        columns: ["Orden", "Proveedor", "Fecha", "Estado", "Monto"],
        rows: list.map((p) => ({
          cells: [p.id, supplierById[p.supplierId]?.name, fmtDate(p.date), p.status, money(p.lines.reduce((a, l) => a + l.qty * l.price, 0))],
          to: "/app/compras",
        })),
        total: money(fin.purchases),
      };
    }
    case "gastos": {
      const list = state.expenses.filter((e) => ["aprobado", "pagado"].includes(e.status) && sameMonth(e.date));
      return {
        title: "Gastos",
        note: "Gastos aprobados o pagados. Los compartidos se reparten entre Repuestos y Taller según su porcentaje.",
        columns: ["Gasto", "Concepto", "Fecha", "Repuestos %", "Monto"],
        rows: list.map((e) => ({ cells: [e.id, e.concept, fmtDate(e.date), `${e.share} %`, money(e.amount)], to: "/app/caja" })),
        total: money(fin.expenses),
      };
    }
    case "cobros": {
      const rows = state.sales
        .filter((s) => sameDay(s.date))
        .flatMap((s) => s.payments.filter((p) => p.verified).map((p) => ({ s, p })))
        .map(({ s, p }) => ({ cells: [s.id, clientById[s.clientId]?.name || "—", fmtDateTime(s.date), p.method, money(p.amount)], to: `/app/ventas?doc=${s.id}` }));
      return {
        title: "Cobros confirmados hoy",
        note: "Solo pagos verificados. Transferencias y Yappy sin confirmar no se cuentan.",
        columns: ["Documento", "Cliente", "Hora", "Medio", "Monto"],
        rows,
      };
    }
    case "anticipos":
      return {
        title: "Anticipos de pedidos especiales",
        note: "Dinero recibido por adelantado. Se convierte en venta al entregar la pieza.",
        columns: ["Pedido", "Cliente", "Pieza", "Precio", "Anticipo"],
        rows: state.specialOrders
          .filter((o) => o.status !== "entregado")
          .map((o) => ({ cells: [o.id, clientById[o.clientId]?.name, o.description, money(o.price), money(o.deposit)], to: "/app/ventas?tab=pedidos" })),
      };
    case "cierre":
      return {
        title: "Cierres de Caja",
        note: "Diferencia = lo contado − lo esperado según el sistema, en todos los medios de pago.",
        columns: ["Cierre", "Cerró", "Esperado", "Contado", "Diferencia"],
        rows: closedSessions(state).map((c) => {
          const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
          return { cells: [`${c.id} · ${fmtDateTime(c.closedAt)}`, c.closedBy, money(sum(c.expected)), money(sum(c.counted)), money(diffTotal(c))], to: `/app/caja?tab=cierres&cierre=${c.id}` };
        }),
      };
    case "valor":
      return {
        title: "Valor del inventario",
        note: "Existencias de las zonas Principal y Taller por su costo. La Cuarentena no se valora para la venta.",
        columns: ["Código", "Pieza", "Categoría", "Valor"],
        rows: [...state.products]
          .sort((a, b) => (b.stock.A + b.stock.B) * b.cost - (a.stock.A + a.stock.B) * a.cost)
          .map((p) => productRow(p, `${num(p.stock.A + p.stock.B)} × ${money(p.cost)} = ${money((p.stock.A + p.stock.B) * p.cost)}`)),
        total: money(m.stockValue),
      };
    case "faltantes":
      return {
        title: "Faltantes",
        note: "Piezas sin disponible para vender (físico menos reservado).",
        columns: ["Código", "Pieza", "Categoría", "Disponible / mínimo"],
        rows: state.products.filter((p) => available(p) <= 0).map((p) => productRow(p, `${available(p)} / ${p.min}`)),
      };
    case "rotacion":
      return {
        title: "Baja rotación",
        note: "Piezas con 2 ventas o menos en los últimos 30 días.",
        columns: ["Código", "Pieza", "Categoría", "Vendidas 30 días"],
        rows: state.products.filter((p) => p.sold30 <= 2).map((p) => productRow(p, num(p.sold30))),
      };
    case "recibir":
      return {
        title: "Compras por recibir",
        note: "Órdenes enviadas al proveedor o recibidas en parte.",
        columns: ["Orden", "Proveedor", "Fecha", "Estado", "Monto"],
        rows: state.purchases
          .filter((p) => ["enviada", "parcial"].includes(p.status))
          .map((p) => ({ cells: [p.id, supplierById[p.supplierId]?.name, fmtDate(p.date), p.status, money(p.lines.reduce((a, l) => a + l.qty * l.price, 0))], to: "/app/compras" })),
      };
    case "taller_abiertas":
    case "taller_atrasadas": {
      const late = key === "taller_atrasadas";
      const list = state.tallerRequests.filter((t) =>
        late ? t.status === "pendiente_aprobacion" && Date.now() - new Date(t.date) > 2 * 36e5 : ["pendiente_aprobacion", "solicitada", "reservada", "entregada"].includes(t.status),
      );
      return {
        title: late ? "Solicitudes del Taller atrasadas" : "Solicitudes del Taller abiertas",
        note: late ? "Más de 2 horas esperando aprobación de Administración." : "Por aprobar, listas para entregar o entregadas sin instalar.",
        columns: ["Solicitud", "Orden · mecánico", "Pieza", "Estado", "Costo"],
        rows: list.map((t) => ({
          cells: [t.id, `${t.order} · ${t.mechanic}`, productById[t.productId]?.name, t.status.replace("_", " "), money(t.qty * t.unitCost)],
          to: "/app/taller",
        })),
      };
    }
    case "consumo":
      return {
        title: "Consumo de repuestos del Taller",
        note: "Piezas entregadas al Taller en el mes, por día.",
        columns: ["Día", "Detalle", "Mostrador", "Taller", "Total"],
        rows: days,
      };
    default:
      return null;
  }
}

// Detalle de una categoría en el margen por categoría
export function buildCategoryDetail(category, products) {
  return {
    title: `Margen · ${category}`,
    note: "Últimos 30 días: unidades vendidas por su precio y costo actuales.",
    columns: ["Código", "Pieza", "Vendidas", "Venta", "Margen"],
    rows: products
      .filter((p) => p.category === category)
      .map((p) => ({
        cells: [p.sku, p.name, num(p.sold30), money(p.sold30 * p.price), <MarginPill key="m" price={p.price} cost={p.cost} qty={p.sold30} />],
        to: `/app/catalogo/${p.id}`,
      })),
  };
}

export default function IndicatorDetail({ detail, onClose }) {
  return (
    <Modal
      open={!!detail}
      onClose={onClose}
      size="lg"
      title={detail?.title}
      description={detail?.note}
      footer={<button className={modalStyles.secondary} onClick={onClose}>Cerrar</button>}
    >
      {detail &&
        (detail.rows.length === 0 ? (
          <p className="flex items-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-sm text-muted-foreground">
            <FileSearch size={16} /> No hay documentos para este indicador.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  {detail.columns.map((c, i) => (
                    <th key={c} className={`px-3 py-2 font-semibold ${i === detail.columns.length - 1 ? "text-right" : ""}`}>{c}</th>
                  ))}
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detail.rows.map((r, i) => (
                  <tr key={i} className="hover:bg-muted/40">
                    {r.cells.map((c, j) => (
                      <td key={j} className={`px-3 py-2 ${j === 0 ? "code whitespace-nowrap text-xs" : ""} ${j === r.cells.length - 1 ? "text-right font-medium tabular-nums whitespace-nowrap" : ""}`}>
                        {c}
                      </td>
                    ))}
                    <td className="pr-2">
                      {r.to && (
                        <Link to={r.to} onClick={onClose} aria-label="Abrir documento" className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-brand-muted hover:text-brand">
                          <ChevronRight size={15} />
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              {detail.total && (
                <tfoot>
                  <tr className="border-t-2 border-border font-bold">
                    <td className="px-3 py-2" colSpan={detail.columns.length - 1}>Total</td>
                    <td className="px-3 py-2 text-right tabular-nums">{detail.total}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        ))}
    </Modal>
  );
}
