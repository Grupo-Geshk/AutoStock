// Acceso a la base de datos emulada (db.json). En producción esto será la API
// de Auto Stock; para la demo se lee el JSON y se desplazan sus fechas para que
// `_meta.referenceDate` caiga en el día de hoy (así el panel siempre tiene un
// "hoy" y un "mes en curso" con actividad).
import raw from "./db.json";

const DATE_KEYS = new Set(["date", "since", "created", "eta", "paidAt", "closedAt", "sentAt", "validUntil", "approvedAt", "reservedUntil", "at", "rejectedAt"]);
const DAY = 864e5;

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const [ry, rm, rd] = raw._meta.referenceDate.split("-").map(Number);
const shiftMs = Math.round((startOfDay(new Date()) - new Date(ry, rm - 1, rd)) / DAY) * DAY;

// Fechas sueltas en listas (veces que el cliente abrió un documento)
const move = (v) => new Date(new Date(v).getTime() + shiftMs).toISOString();

function shift(value) {
  if (Array.isArray(value)) return value.map(shift);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        (DATE_KEYS.has(k) && typeof v === "string") ? move(v) : k === "views" && Array.isArray(v) ? v.map(move) : shift(v),
      ]),
    );
  }
  return value;
}

const db = shift(raw);

export const META = db._meta;
export const CATALOG = db.catalog;
export const VEHICLES = db.vehicles;
export const SUPPLIERS = db.suppliers;
export const PRODUCTS = db.products.map(withRefs);
export const CLIENTS = db.clients;
export const AUTOCLIENT_CLIENTS = db.autoclientClients ?? [];
export const SALES = db.sales;
export const SPECIAL_ORDERS = db.specialOrders;
export const PURCHASES = db.purchases;
export const EXPENSES = db.expenses;
export const TALLER_REQUESTS = db.tallerRequests;
export const MOVEMENTS = db.movements;
export const ADJUSTMENTS = db.adjustments;
export const CASH_SESSIONS = db.cashSessions ?? [];
export const CASH_MOVES = db.cashMoves ?? [];
export const RETURNS = db.returns;
export const LOST_DEMAND = db.lostDemand;

// Referencias cruzadas con evidencia. Si el producto no las trae en el JSON se
// derivan de sus códigos: el primer alterno con ficha del fabricante y el resto
// pendientes de evidencia (un alterno nunca se da por equivalente sin prueba).
function withRefs(p) {
  const ago = (days) => new Date(startOfDay(new Date()) - days * DAY).toISOString();
  const refs =
    p.refs ??
    [
      ...p.oem.map((code, i) => ({
        code,
        kind: i ? "OEM adicional" : "OEM principal",
        maker: null,
        relation: i ? "Sustitución" : "Original",
        source: "Catálogo OEM",
        by: "Ernesto Ríos",
        days: 120,
        status: "verificada",
      })),
      ...p.alt.map((code, i) => ({
        code,
        kind: "Alterno",
        maker: null,
        relation: "Equivalencia",
        source: i ? "Sin evidencia todavía" : "Ficha técnica del fabricante",
        by: "Ernesto Ríos",
        days: i ? 6 : 75,
        status: i ? "pendiente" : "verificada",
      })),
    ];
  return { ...p, refs: refs.map(({ days, ...r }) => ({ ...r, date: ago(days) })) };
}

// Días del mes en curso anteriores a hoy, para el gráfico de ventas diarias
export function buildMonthSeries(today = new Date()) {
  return db.dailySales
    .map((d) => ({ ...d, day: new Date(d.date).getDate(), at: new Date(d.date) }))
    .filter((d) => d.at.getMonth() === today.getMonth() && d.at.getFullYear() === today.getFullYear() && d.at < startOfDay(today))
    .map(({ at: _at, ...d }) => d);
}
