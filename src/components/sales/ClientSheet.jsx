// Hoja que recibe el cliente: factura o cotización con el mismo formato que
// AutoClient (encabezado en tres partes: logo · datos del negocio · título con
// número y fecha; raya gruesa; cliente con forma de pago o vigencia; tabla con
// encabezado azul; totales; "Recibido por" y pie al fondo).
// Lo que pide la guía del cliente y AutoClient no tenía va dentro del mismo
// formato: columna Código (solo la llave, nunca OEM), fila Descuento y Atendió.
// Es papel: siempre blanco, también en modo oscuro.
import { lineTotals, useShop } from "@/store/DemoStore";
import { keyOf } from "@/lib/catalog";

const n2 = (v) => (Number(v) || 0).toLocaleString("es-PA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v) => `B/. ${n2(v)}`;

const dmy = (iso) => {
  const d = iso ? new Date(iso) : new Date();
  return [String(d.getDate()).padStart(2, "0"), String(d.getMonth() + 1).padStart(2, "0"), String(d.getFullYear())];
};
const longDate = (iso) => (iso ? new Date(iso).toLocaleDateString("es-PA", { day: "numeric", month: "long", year: "numeric" }) : "—");

const addressOf = (c) => (!c?.address ? "" : typeof c.address === "string" ? c.address : [c.address.line, c.address.corregimiento, c.address.district].filter(Boolean).join(", "));

export default function ClientSheet({ kind = "factura", number, date, validUntil, client, vehicle, lines, productById, discount, seller, credit = false }) {
  const { shop, billing } = useShop();
  const isQuote = kind === "cotizacion";
  const t = lineTotals(lines, discount);
  const [dd, mm, yyyy] = dmy(date);
  const ruc = billing.ruc ? `R.U.C. ${billing.ruc}${billing.dv ? ` D.V. ${billing.dv}` : ""}` : "R.U.C. por confirmar con el contador";
  const contact = [[shop.address, shop.district].filter(Boolean).join(", "), shop.phone && `Tel. ${shop.phone}`].filter(Boolean).join(" • ");
  const clientDoc = client?.doc ? `${client.doc}${client.dv ? ` DV ${client.dv}` : ""}` : "";

  return (
    <div className="client-sheet relative mx-auto w-full max-w-[210mm] bg-white px-4 pb-24 pt-6 font-[Arial,Helvetica,sans-serif] text-[#0c1632] sm:px-[12mm] sm:pt-[12mm] print:max-w-none print:px-[12mm]">
      {/* Encabezado: logo · negocio · título, número y fecha */}
      <header className="flex flex-wrap items-start gap-3.5">
        <img src="/favicon.svg" alt="" className="h-[60px] w-[60px] shrink-0 object-contain sm:h-[72px] sm:w-[72px]" />
        <div className="min-w-[12rem] flex-1 leading-snug">
          <p className="text-xl font-extrabold tracking-wide sm:text-2xl">{(shop.tradeName || "").toUpperCase()}</p>
          <p className="mt-0.5 text-[13px] font-semibold text-[#4a5568]">{ruc}</p>
          {shop.activity && <p className="mt-0.5 text-xs text-[#4a5568]">{shop.activity}</p>}
          {contact && <p className="mt-0.5 text-xs text-[#4a5568]">{contact}</p>}
        </div>
        <div className="w-full text-left sm:w-auto sm:text-right">
          <h2 className="text-2xl font-extrabold tracking-wider sm:text-[28px]">{isQuote ? "COTIZACIÓN" : "FACTURA"}</h2>
          <p className="mt-0.5 text-sm font-bold">N.º {number}</p>
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-[3px] border border-[#0c1632] px-2 py-1.5">
            <span className="text-xs font-extrabold">FECHA:</span>
            {[dd, mm, yyyy].map((v, i) => (
              <span key={i} className="min-w-[34px] rounded-[2px] border border-[#0c1632] px-1.5 py-0.5 text-center text-[13px] font-bold tabular-nums">
                {v}
              </span>
            ))}
          </div>
        </div>
      </header>

      <div className="mt-3 border-t-[3px] border-[#0c1632]" />

      {/* Cliente + forma de pago (factura) o vigencia (cotización) */}
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1 space-y-3 sm:max-w-[64%]">
          <Field label="Cliente" value={[client?.name || "Cliente de mostrador", clientDoc && `· ${clientDoc}`].filter(Boolean).join(" ")} />
          {isQuote ? <Field label="Vehículo" value={vehicle} /> : <Field label="Dirección" value={addressOf(client)} />}
          {!isQuote && vehicle && <Field label="Vehículo" value={vehicle} />}
        </div>
        {isQuote ? (
          <div className="sm:min-w-[170px] sm:text-right">
            <p className="text-sm font-extrabold">Válida hasta:</p>
            <p className="mt-1 text-sm font-bold">{longDate(validUntil)}</p>
            <p className="mt-1 text-xs text-[#4a5568]">Sujeta a existencia</p>
          </div>
        ) : (
          <div className="sm:min-w-[170px]">
            <p className="mb-2 text-sm font-extrabold">Forma de Pago:</p>
            <Check on={credit} label="CRÉDITO" />
            <Check on={!credit} label="CONTADO" />
          </div>
        )}
      </div>

      {/* Detalle */}
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-[13px]">
          <thead>
            <tr className="bg-[#182a45] text-left text-white">
              <th className="w-[15%] p-2.5 font-extrabold">CÓDIGO</th>
              <th className="w-[9%] p-2.5 text-center font-extrabold">CANT.</th>
              <th className="p-2.5 font-extrabold">DESCRIPCIÓN</th>
              <th className="w-[15%] p-2.5 text-right font-extrabold">P. UNIT.</th>
              <th className="w-[15%] p-2.5 text-right font-extrabold">TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const p = l.productId ? productById[l.productId] : null;
              return (
                <tr key={i} className="border-b border-[#d7dbe4] align-middle">
                  {/* Solo la llave del sistema: el cliente nunca ve OEM, alternos ni proveedor */}
                  <td className="p-2.5 font-mono text-xs font-semibold">{p ? keyOf(p) : "POR PEDIDO"}</td>
                  <td className="p-2.5 text-center tabular-nums">{l.qty}</td>
                  <td className="p-2.5">
                    {p ? `${p.name}${p.brand ? ` · ${p.brand}` : ""}` : l.name}
                  </td>
                  <td className="p-2.5 text-right tabular-nums">{n2(l.price)}</td>
                  <td className="p-2.5 text-right tabular-nums">{n2(l.qty * l.price)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Recibido por + totales */}
      <div className="mt-5 grid items-end gap-5 sm:grid-cols-[1fr_250px]">
        <div className="space-y-3 text-sm">
          <Field label="Atendió" value={seller} narrow />
          {!isQuote && <Field label="Recibido por" value="" narrow />}
        </div>
        <div className="overflow-hidden rounded-[3px] border border-[#0c1632] text-sm font-bold">
          <Total label="SUB-TOTAL" value={t.gross} />
          {t.discount > 0 && <Total label="DESCUENTO" value={-t.discount} />}
          <Total label={`I.T.B.M.S ${billing.itbms ?? 7}%`} value={t.tax} />
          <div className="grid grid-cols-[1fr_120px] bg-[#182a45] font-black text-white">
            <span className="px-3 py-2.5">TOTAL</span>
            <span className="px-3 py-2.5 text-right tabular-nums">{money(t.total)}</span>
          </div>
        </div>
      </div>

      {/* Condiciones */}
      <div className="mt-6 text-xs">
        <p className="mb-1 text-[13px] font-extrabold">{isQuote ? "CONDICIONES" : "NOTAS"}</p>
        <p className="leading-relaxed text-[#4a5568]">
          {isQuote
            ? `Precio válido hasta el ${longDate(validUntil)}, sujeto a existencia. Esta cotización no es una factura. Las piezas por pedido se confirman al aprobarla.`
            : billing.footer || "Gracias por su compra."}
        </p>
      </div>

      {/* Pie al fondo de la hoja */}
      <footer className="absolute inset-x-4 bottom-5 flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-[#0c1632] pt-2 text-[10px] text-[#4a5568] sm:inset-x-[12mm]">
        <span>
          Documento generado electrónicamente — {(shop.tradeName || "").toUpperCase()} · {ruc}
        </span>
        <span className="whitespace-nowrap">Generado con Auto Stock</span>
      </footer>
    </div>
  );
}

function Field({ label, value, narrow }) {
  return (
    <div className={narrow ? "max-w-[260px]" : ""}>
      <p className="text-sm font-extrabold">{label}:</p>
      <p className="mt-0.5 min-h-[24px] border-b border-[#0c1632] px-0.5 pb-1 pt-0.5 text-sm">{value || " "}</p>
    </div>
  );
}

function Check({ on, label }) {
  return (
    <p className="mb-2 flex items-center gap-2 text-[13px] font-bold">
      <span className={`h-4 w-4 shrink-0 rounded-[2px] border-2 border-[#0c1632] ${on ? "bg-[#0c1632]" : "bg-white"}`} aria-hidden="true" />
      <span>
        {label}
        <span className="sr-only">{on ? " (marcado)" : " (sin marcar)"}</span>
      </span>
    </p>
  );
}

function Total({ label, value }) {
  return (
    <div className="grid grid-cols-[1fr_120px] border-b border-[#0c1632]">
      <span className="px-3 py-2">{label}</span>
      <span className="px-3 py-2 text-right tabular-nums">{value < 0 ? `− ${money(-value)}` : money(value)}</span>
    </div>
  );
}
