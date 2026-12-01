// Clientes del autorepuesto. Son nuestros aunque algunos se hayan copiado de
// AutoClient (Taller): los datos que pesan aquí son los de facturación y venta.
//
// Obligatorio: nombre y al menos un celular (hasta 3). Lo demás es opcional y se
// pide según el tipo: persona natural o comercial (empresa).
import { lineTotals } from "@/store/DemoStore";

export const MAX_PHONES = 3;

export const KINDS = {
  natural: { label: "Persona natural", short: "Natural" },
  comercial: { label: "Comercial (empresa)", short: "Comercial" },
};
export const kindLabel = (c) => (c?.generic ? "Consumidor final" : KINDS[c?.kind]?.short ?? "Natural");

// Documento de identidad: cédula panameña, pasaporte (extranjeros) o RUC + DV
export const DOC_TYPES = {
  cedula: "Cédula",
  pasaporte: "Pasaporte",
  ruc: "RUC",
};

// Tipo de receptor de la factura electrónica (DGI Panamá)
export const RECEIVERS = {
  consumidor_final: { label: "Consumidor final", hint: "Persona que compra para su uso. Basta el nombre; la cédula es opcional." },
  contribuyente: { label: "Contribuyente", hint: "Empresa o persona con RUC. La factura necesita RUC, DV, razón social y dirección." },
  gobierno: { label: "Gobierno", hint: "Entidad del Estado: RUC, DV y dirección. Puede requerir orden de compra o exención." },
  extranjero: { label: "Extranjero", hint: "Sin RUC panameño: pasaporte o identificación de su país." },
};

export const CHANNELS = { whatsapp: "WhatsApp", llamada: "Llamada", correo: "Correo" };

export const PROVINCES = [
  "Bocas del Toro", "Chiriquí", "Coclé", "Colón", "Darién", "Herrera", "Los Santos", "Panamá", "Panamá Oeste", "Veraguas",
  "Comarca Emberá-Wounaan", "Comarca Guna Yala", "Comarca Naso Tjër Di", "Comarca Ngäbe-Buglé",
];

export const phoneOf = (c) => c?.phones?.[0] || "";
export const digits = (s) => String(s || "").replace(/\D/g, "");
// Celular de Panamá: 8 dígitos que empiezan con 6 (se acepta con o sin guion)
export const isCell = (s) => /^6\d{7}$/.test(digits(s));
export const fmtCell = (s) => {
  const d = digits(s);
  return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4)}` : String(s || "").trim();
};
export const waLink = (s) => `https://wa.me/507${digits(s)}`;

// Documento para mostrar: "155612-1-2019 DV 45"
export const docOf = (c) => {
  if (!c?.doc) return "";
  if (c.docType === "ruc") return `RUC ${c.doc}${c.dv ? ` DV ${c.dv}` : ""}`;
  if (c.docType === "pasaporte") return `Pasaporte ${c.doc}`;
  return c.doc;
};

export const addressOf = (c) => {
  const a = c?.address || {};
  return [a.line, a.corregimiento, a.district, a.province].filter(Boolean).join(", ");
};

// Lo que falta para facturar o contactar. Nunca bloquea la venta.
export function missingOf(c) {
  if (!c || c.generic) return [];
  const out = [];
  if (!c.phones?.length) out.push("celular");
  if (c.kind === "comercial") {
    if (!c.doc) out.push("RUC");
    else if (!c.dv) out.push("DV");
    if (!c.address?.province) out.push("dirección");
  }
  if (c.receiver === "contribuyente" && c.kind !== "comercial" && !c.doc) out.push("RUC o cédula");
  return out;
}

// Duplicados: mismo celular o mismo documento que otro cliente
export function duplicatesOf(clients, draft, selfId) {
  const phones = (draft.phones || []).map(digits).filter((d) => d.length >= 7);
  const doc = digits(draft.doc);
  return clients.filter(
    (c) => c.id !== selfId && ((doc.length >= 5 && digits(c.doc) === doc) || (c.phones || []).some((p) => phones.includes(digits(p)))),
  );
}

const SOLD = ["facturada"];

// Balance del cliente: qué tan rentable ha sido. Solo lo ven los Administradores.
// Suma el historial del sistema anterior y los documentos de
// Auto Stock (ventas cobradas, cotizaciones, devoluciones y pedidos especiales).
export function balanceOf(state, c, productById) {
  const docs = state.sales.filter((s) => s.clientId === c.id);
  const sold = docs.filter((s) => SOLD.includes(s.status));
  const cost = (s) => s.lines.reduce((a, l) => a + l.qty * (l.cost ?? productById[l.productId]?.cost ?? 0), 0);
  const nowSales = sold.reduce((a, s) => a + lineTotals(s.lines, s.discount).subtotal, 0);
  const nowCost = sold.reduce((a, s) => a + cost(s), 0);
  const discounts = docs.reduce((a, s) => a + lineTotals(s.lines, s.discount).discount, 0);
  const legacy = c.legacy || { purchases: 0, spent: 0, cost: 0 };

  const sales = legacy.spent + nowSales;
  const totalCost = legacy.cost + nowCost;
  const profit = sales - totalCost;
  const purchases = legacy.purchases + sold.length;

  const lost = docs.filter((s) => ["vencida", "rechazada"].includes(s.status));
  const open = docs.filter((s) => ["borrador", "enviada", "aprobada"].includes(s.status));
  const returns = (state.returns || []).filter((r) => r.clientId === c.id);
  const returned = returns.reduce((a, r) => a + r.qty * r.price, 0);
  const orders = (state.specialOrders || []).filter((o) => o.clientId === c.id && !["entregado", "cancelado"].includes(o.status));
  const pendingBalance = orders.reduce((a, o) => a + (o.price - (o.deposit || 0)), 0);
  const last = sold.map((s) => s.date).sort().pop();
  // Cada cuántos días compra, desde que es cliente
  const days = c.since ? Math.max(1, (Date.now() - new Date(c.since).getTime()) / 864e5) : 0;
  const every = purchases > 1 && days ? Math.round(days / purchases) : null;

  return {
    sales,
    cost: totalCost,
    profit,
    margin: sales ? profit / sales : 0,
    purchases,
    ticket: purchases ? sales / purchases : 0,
    discounts,
    returned,
    returnsCount: returns.length,
    openQuotes: open.length,
    openQuoted: open.reduce((a, s) => a + lineTotals(s.lines, s.discount).subtotal, 0),
    every,
    lostQuotes: lost.length,
    pendingBalance,
    pendingOrders: orders.length,
    last,
    legacy,
    nowSales,
    nowCount: sold.length,
  };
}
