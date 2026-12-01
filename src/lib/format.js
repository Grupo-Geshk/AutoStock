// Formatos compartidos. La moneda se muestra como Balboa (B/.), igual que en
// el levantamiento; internamente son números con dos decimales.

export const money = (n) =>
  `B/. ${(n ?? 0).toLocaleString("es-PA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Montos grandes en tarjetas: sin decimales cuando pasan de 10 000
export const moneyShort = (n) =>
  Math.abs(n ?? 0) >= 10000
    ? `B/. ${(n ?? 0).toLocaleString("es-PA", { maximumFractionDigits: 0 })}`
    : money(n);

export const num = (n) => (n ?? 0).toLocaleString("es-PA");

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// "2026-10-24T10:30" → "24 oct 2026"
export const fmtDate = (iso) => {
  if (!iso) return "Sin registrar";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Sin registrar";
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

export const fmtDateTime = (iso) => {
  if (!iso) return "Sin registrar";
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getDate()} ${MONTHS[d.getMonth()]} · ${hh}:${mm}`;
};

export const monthName = (d = new Date()) =>
  d.toLocaleDateString("es-PA", { month: "long", year: "numeric" });

export const ITBMS = 0.07;
