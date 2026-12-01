// Ciclo de una cotización hasta la factura.
//
// Borrador → Enviada → Aprobada → Facturada (o Rechazada / Vencida).
// - Borrador: se arma; cada línea es una llave enlazada a su producto. Stock intacto.
// - Enviada: al enviarla se genera el enlace público (ver o descargar) y el
//   precio queda fijo hasta `validUntil`. Stock intacto.
// - Aprobada: el cliente aceptó. Se RESERVA el stock (baja el disponible, no el
//   físico) hasta `reservedUntil`. Aquí se cobra; sin pago confirmado no se entrega.
// - Facturada: se entrega, sale del inventario, se libera la reserva y se emite la factura.
// - Rechazada: con motivo (demanda perdida). Vencida: pasó la vigencia o la reserva.

export const QUOTE_RULES = {
  validDays: 7, // vigencia de una cotización enviada
  reserveDays: 5, // días que se aparta el stock de una aprobada sin cobrar
};

export const QUOTE_STEPS = [
  { key: "borrador", label: "Borrador" },
  { key: "enviada", label: "Enviada" },
  { key: "aprobada", label: "Aprobada" },
  { key: "facturada", label: "Facturada" },
];

export const REJECT_REASONS = {
  precio: "Le pareció caro",
  no_necesita: "Ya no lo necesita",
  otro_lugar: "Lo compró en otro lado",
  tiempo: "No podía esperar la pieza",
  otro: "Otro motivo",
};

export const isQuote = (s) => s.status !== "facturada";
export const isOpenQuote = (s) => ["precio_por_autorizar", "borrador", "enviada"].includes(s.status);
export const isLost = (s) => ["rechazada", "vencida"].includes(s.status);
export const paidOf = (s) => +(s.payments || []).reduce((a, p) => a + p.amount, 0).toFixed(2);
export const verifiedOf = (s) => +(s.payments || []).filter((p) => p.verified).reduce((a, p) => a + p.amount, 0).toFixed(2);
export const hasUnverified = (s) => (s.payments || []).some((p) => !p.verified);
export const addDays = (iso, n) => new Date(new Date(iso).getTime() + n * 864e5).toISOString();
export const quoteUrl = (token) => `${window.location.origin}/cotizacion/${token}`;

// En qué paga está una aprobada: por cobrar, pago por verificar o lista para entregar
export function payStage(s, total) {
  if (hasUnverified(s)) return "por_verificar";
  return verifiedOf(s) + 0.005 >= total ? "pagada" : "por_cobrar";
}

// Piezas del inventario que no alcanzan para aprobar (lo disponible ya descuenta otras reservas)
export function shortages(sale, productById, availableFn) {
  const need = {};
  for (const l of sale.lines) if (l.productId) need[l.productId] = (need[l.productId] || 0) + l.qty;
  return Object.entries(need)
    .map(([id, qty]) => ({ p: productById[id], qty, have: productById[id] ? availableFn(productById[id]) : 0 }))
    .filter((x) => x.p && x.have < x.qty);
}
