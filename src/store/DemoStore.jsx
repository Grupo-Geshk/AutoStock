// Estado de la demo: todo vive en el navegador (localStorage) y se puede
// reiniciar. Las acciones aplican las reglas del levantamiento que se quieren
// mostrar al cliente: reserva ≠ salida, entrega solo con pago verificado,
// compras/gastos/ajustes con aprobación y umbral B/.100 por orden del Taller.
import { createContext, useContext, useEffect, useMemo, useReducer } from "react";
import * as seed from "@/data/db";
import { ITBMS, money } from "@/lib/format";

import { codeOf } from "@/lib/catalog";
import { openSession } from "@/lib/cash";
import { QUOTE_RULES, addDays, shortages, hasUnverified, verifiedOf, payStage } from "@/lib/quotes";
import { DEFAULT_SETTINGS, SHELF_NAMES, applySettings, withDefaults } from "@/lib/settings";
const KEY = "autostock-demo-v28";

// ---------------------------------------------------------------------------
// Cálculos puros
// ---------------------------------------------------------------------------
export const physical = (p) => p.stock.A + p.stock.B + p.stock.C;
// Disponible para mostrador: solo zona A menos lo reservado. La zona B es
// exclusiva del Taller y la C (cuarentena) nunca cuenta. Lo que el Taller
// reserva sale primero de B; si B no alcanza, toma de A.
const takenFromA = (p) => Math.max(0, (p.reservedTaller || 0) - p.stock.B);
export const available = (p) => Math.max(0, p.stock.A - p.reserved - takenFromA(p));
// Disponible para el Taller: zonas A y B menos todo lo reservado
export const availableTaller = (p) => Math.max(0, p.stock.A + p.stock.B - p.reserved - (p.reservedTaller || 0));
// El mínimo de reposición se mide contra todo lo disponible (A + B)
export const isLow = (p) => availableTaller(p) < p.min;

// Cambio de precio sin aprobación: hasta 15 % y B/.5.00 a la vez, por unidad.
// Superar cualquiera de los dos, o vender bajo costo, requiere Administración.
export const PRICE_LIMIT = { pct: 0.15, amount: 5 };
export function priceCheck(line, product) {
  const below = line.price < line.cost;
  if (!product) return { kind: below ? "bajo_costo" : null, diff: 0, pct: 0 };
  const diff = +(line.price - product.price).toFixed(2);
  const pct = product.price ? Math.abs(diff) / product.price : 0;
  const over = Math.abs(diff) > PRICE_LIMIT.amount + 1e-9 || pct > PRICE_LIMIT.pct + 1e-9;
  return { kind: below ? "bajo_costo" : over ? "limite" : diff ? "ajuste" : null, diff, pct, base: product.price };
}
export const needsPriceApproval = (lines, productById) =>
  lines.filter((l) => ["limite", "bajo_costo"].includes(priceCheck(l, productById[l.productId]).kind));

// Grupos de stock (lotes): cada entrada al inventario es un grupo que recuerda de
// qué documento viene, a qué costo entró y en qué ubicaciones quedan sus unidades.
// p.lots[] = { id, origin, poId, supplierId, ref, date, by, unitCost, qtyIn, places: [{ code, zone, qty }] }
// Las existencias por zona (p.stock) siempre son la suma de sus grupos.
export const LOT_ORIGIN = { compra: "Compra", devolucion: "Devolución", ajuste: "Ajuste aprobado", inicial: "Inventario inicial", garantia: "Reposición de garantía" };
const byArrival = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1);
export const lotsOf = (p) => (p.lots || []).slice().sort(byArrival);
export const lotQty = (lot) => lot.places.reduce((a, x) => a + x.qty, 0);
export const allLots = (state) => state.products.flatMap((p) => lotsOf(p).map((lot) => ({ ...lot, product: p })));
export const OPEN_PO = ["pendiente", "aprobada", "enviada", "parcial"];
export const BOUGHT_PO = ["aprobada", "enviada", "parcial", "recibida"];
export const nextPurchaseId = (state) => nextId(state.purchases, "OC");
// "2 paquetes de 8": la orden recuerda cómo se compró; a la bodega entran unidades
export const packLabel = (pack) => `${pack.count} ${pack.count === 1 ? "paquete" : "paquetes"} de ${pack.size}`;

// Nombre del lugar físico según su estante
export const locationLabel = (code) => SHELF_NAMES[shelfOf(code)] || defaultLocationLabel(code);
export const defaultLocationLabel = (code) => {
  if (code.startsWith("C")) return "Cuarentena";
  if (code.startsWith("B")) return "Estante del Taller";
  return parseInt(code.split("-")[1], 10) >= 10 ? "Bodega alta" : "Estante de venta";
};

// Ubicaciones de la pieza: suma de sus grupos, con la ubicación principal primero
export function locationsOf(p) {
  const map = {};
  for (const lot of p.lots || []) for (const x of lot.places) (map[x.code] ??= { code: x.code, zone: x.zone, qty: 0, label: locationLabel(x.code) }).qty += x.qty;
  const rank = (l) => (l.zone === "A" ? (l.code === p.location ? 0 : 1) : l.zone === "B" ? 2 : 3);
  return Object.values(map).sort((a, b) => rank(a) - rank(b) || a.code.localeCompare(b.code));
}

// Una fila por grupo y ubicación, del que llegó primero al último
export function lotRows(p, zones) {
  const rows = lotsOf(p).flatMap((lot) => lot.places.map((x) => ({ lot, lotId: lot.id, code: x.code, zone: x.zone, qty: x.qty })));
  return zones ? rows.filter((r) => zones.includes(r.zone)).sort((a, b) => zones.indexOf(a.zone) - zones.indexOf(b.zone)) : rows;
}

// Lo primero que llegó es lo primero que sale, respetando el orden de las zonas.
// Cada toma dice también qué unidades exactas salen (las de número más bajo).
export function suggestPicks(p, qty, zones = ["A"]) {
  const picks = [];
  let need = qty;
  for (const r of lotRows(p, zones)) {
    if (need <= 0) break;
    const take = Math.min(need, r.qty);
    const units = unitsAt(r.lot, r.code).slice(0, take).map((u) => u.id);
    picks.push({ lotId: r.lotId, code: r.code, qty: take, units });
    need -= take;
  }
  return picks;
}

// ---------------------------------------------------------------------------
// Unidades: cada pieza física de un grupo tiene su propio identificador
// (grupo + número: L-0076-07), su ubicación, su estado y su historia. Las
// cantidades por ubicación (lot.places) siguen mandando; las unidades se
// cuadran con ellas después de cada acción (syncUnits), así que cualquier
// operación existente las mueve sin tener que saber de ellas.
// lot.units[] = { id, n, place, zone, status, serial?, note?, claim?, outRef?, events: [{ at, type, ref, from, to, by, note }] }
// ---------------------------------------------------------------------------
// Empaque de cada unidad. Si no se ha marcado, se asume la caja cerrada
// (en la demo, una de cada cinco viene abierta para que se vea la diferencia).
export const PACK = {
  cerrada: { label: "Caja cerrada", tone: "green", event: "Caja marcada como cerrada" },
  abierta: { label: "Caja abierta", tone: "amber", event: "Se abrió la caja" },
  sin_caja: { label: "Sin caja", tone: "neutral", event: "Marcada sin caja" },
};
export const packOf = (u) => u.pack ?? (u.status === "cuarentena" || u.n % 5 === 0 ? "abierta" : "cerrada");

export const UNIT_STATUS = {
  bodega: { label: "En bodega", tone: "green" },
  cuarentena: { label: "En cuarentena", tone: "red" },
  vendida: { label: "Vendida", tone: "neutral" },
  taller: { label: "Entregada al Taller", tone: "brand" },
  baja: { label: "Dada de baja", tone: "neutral" },
  salida: { label: "Salió (antes del sistema)", tone: "neutral" },
  proveedor: { label: "En garantía con el proveedor", tone: "amber" },
};
const OUT_STATUS = { Salida: "vendida", "Entrega a Taller": "taller", Ajuste: "baja", "Envío a proveedor": "proveedor", "Regresa al cliente": "vendida", "Cambio al cliente": "vendida" };
export const unitLotId = (uid) => String(uid).split("-").slice(0, 2).join("-");
const unitId = (lotId, n) => `${lotId}-${String(n).padStart(2, "0")}`;
export const unitsAt = (lot, code) => (lot.units || []).filter((u) => u.place === code).sort((a, b) => a.n - b.n);
export const unitsOf = (p) => lotsOf(p).flatMap((lot) => (lot.units || []).map((u) => ({ ...u, lot })));
export function findUnit(state, uid) {
  const lid = unitLotId(uid);
  for (const p of state.products)
    for (const lot of p.lots || []) if (lot.id === lid) {
      const unit = (lot.units || []).find((u) => u.id === uid);
      return unit ? { p, lot, unit } : null;
    }
  return null;
}

// Unidades iniciales de un grupo: las que siguen en el local van a sus
// ubicaciones; las que ya salieron antes de usar el sistema quedan como "salida".
function initUnits(lot) {
  const inStock = lotQty(lot);
  const total = Math.max(lot.qtyIn || 0, inStock);
  const gone = total - inStock;
  const where = lot.places.flatMap((x) => Array.from({ length: x.qty }, () => x));
  const arrived = { at: lot.date, type: lot.origin === "compra" ? "Entrada" : LOT_ORIGIN[lot.origin] || "Entrada", ref: lot.poId || lot.ref || null, by: lot.by, to: null };
  return Array.from({ length: total }, (_, i) => {
    const n = i + 1;
    const x = i >= gone ? where[i - gone] : null;
    return x
      ? { id: unitId(lot.id, n), n, place: x.code, zone: x.zone, status: x.zone === "C" ? "cuarentena" : "bodega", events: [{ ...arrived, to: x.code }] }
      : { id: unitId(lot.id, n), n, place: null, zone: null, status: "salida", events: [arrived, { at: lot.date, type: "Salida", note: "Registrada antes de usar el sistema" }] };
  });
}

// Cuadra las unidades de cada grupo con sus cantidades por ubicación.
// prefer: unidades que la acción eligió (se mueven o salen esas y no otras).
// move: el movimiento registrado por la acción (da el tipo, la referencia y quién).
function syncUnits(p, { prefer = new Set(), move } = {}) {
  let changed = false;
  const at = move?.date || stamp();
  const ev = (extra) => ({ at, type: move?.type || "Ajuste", ref: move?.ref || null, by: move?.user || null, ...(move?.note ? { note: move.note } : {}), ...extra });
  const lots = (p.lots || []).map((lot) => {
    let units = lot.units;
    if (!units) {
      changed = true;
      return { ...lot, units: initUnits(lot) };
    }
    const want = Object.fromEntries(lot.places.map((x) => [x.code, x]));
    const have = {};
    for (const u of units) if (u.place) (have[u.place] ??= []).push(u);
    const same = Object.keys(want).every((c) => (have[c]?.length || 0) === want[c].qty) && Object.keys(have).every((c) => want[c]);
    if (same) return lot;
    changed = true;
    units = units.map((u) => ({ ...u }));
    const byId = Object.fromEntries(units.map((u) => [u.id, u]));
    const rank = (u) => (prefer.has(u.id) ? 0 : 1);

    // 1) Sobran unidades en una ubicación: se liberan las elegidas o las de número más bajo
    const freed = [];
    for (const [code, list] of Object.entries(have)) {
      const extra = list.length - (want[code]?.qty || 0);
      if (extra <= 0) continue;
      const out = list.map((u) => byId[u.id]).sort((a, b) => rank(a) - rank(b) || a.n - b.n).slice(0, extra);
      for (const u of out) {
        freed.push({ u, from: u.place });
        u.place = null;
      }
    }
    freed.sort((a, b) => rank(a.u) - rank(b.u) || a.u.n - b.u.n);

    // 2) Faltan en otra: primero lo que se movió, luego lo que vuelve (devolución), luego unidades nuevas
    let next = Math.max(0, ...units.map((u) => u.n)) + 1;
    for (const [code, x] of Object.entries(want)) {
      let need = x.qty - units.filter((u) => u.place === code).length;
      while (need > 0) {
        const moved = freed.shift();
        if (moved) {
          Object.assign(moved.u, { place: code, zone: x.zone, status: x.zone === "C" ? "cuarentena" : "bodega" });
          moved.u.events = [...moved.u.events, ev({ from: moved.from, to: code })];
        } else {
          const back =
            units.filter((u) => !u.place && !freed.some((f) => f.u === u) && prefer.has(u.id))[0] ||
            units.filter((u) => !u.place && !freed.some((f) => f.u === u) && u.outRef && move?.ref && String(move.ref).includes(u.outRef)).sort((a, b) => a.n - b.n)[0];
          if (back) {
            Object.assign(back, { place: code, zone: x.zone, status: x.zone === "C" ? "cuarentena" : "bodega", outRef: undefined });
            back.events = [...back.events, ev({ to: code })];
          } else {
            units.push({ id: unitId(lot.id, next), n: next, place: code, zone: x.zone, status: x.zone === "C" ? "cuarentena" : "bodega", events: [ev({ to: code })] });
            next += 1;
          }
        }
        need -= 1;
      }
    }

    // 3) Lo liberado que no se reubicó salió del local (venta, Taller, baja)
    for (const { u, from } of freed) {
      Object.assign(u, { zone: null, status: OUT_STATUS[move?.type] || "salida", outRef: move?.ref || null });
      u.events = [...u.events, ev({ from })];
    }
    return { ...lot, units };
  });
  return changed ? { ...p, lots } : p;
}

// Ids de unidades que la acción eligió, estén donde estén (picks, ret, unitId…)
function chosenUnits(action, out = new Set(), depth = 0) {
  if (!action || typeof action !== "object" || depth > 4) return out;
  if (typeof action.unitId === "string") out.add(action.unitId);
  for (const key of ["units", "unitIds"]) if (Array.isArray(action[key])) action[key].forEach((u) => typeof u === "string" && out.add(u));
  for (const v of Object.values(action)) if (v && typeof v === "object") chosenUnits(v, out, depth + 1);
  return out;
}

// Lugar por defecto de una pieza en una zona
export function defaultCodeFor(p, zone) {
  const here = (p.lots || []).flatMap((l) => l.places).find((x) => x.zone === zone);
  if (zone === "A" && p.location?.startsWith("A-")) return p.location;
  if (here) return here.code;
  const n = parseInt(p.id.slice(1), 10) || 0;
  return zone === "B" ? `B-0${(n % 3) + 1}-${(n % 4) + 1}` : zone === "C" ? "C-01-1" : "A-01-1";
}

// Estante de una ubicación: "A-01-3" → "A-01"
export const shelfOf = (code) => code.split("-").slice(0, 2).join("-");

// Plan de conteo parcial: cada día de la semana una parte de la bodega
export const PLAN = [
  { day: "Lunes", zone: "A", shelves: ["A-01", "A-02", "A-03", "A-04"], area: "Filtros, bujías y pastillas" },
  { day: "Martes", zone: "A", shelves: ["A-05", "A-06", "A-07", "A-08"], area: "Discos, correas, balineras y amortiguadores" },
  { day: "Miércoles", zone: "A", shelves: ["A-09", "A-10", "A-11", "A-12"], area: "Baterías, lubricantes, refrigeración e iluminación" },
  { day: "Jueves", zone: "B", shelves: ["B-01", "B-02", "B-03"], area: "Estantes del Taller" },
  { day: "Viernes", zone: "C", shelves: ["C-01"], area: "Devoluciones y garantías" },
];

// Fecha del último día del plan que le tocó al estante (8:30 a. m.). El de hoy
// todavía no se cuenta, así que su último conteo es el de la semana pasada.
const planDate = (shelf) => {
  const day = PLAN.findIndex((d) => d.shelves.includes(shelf)) + 1 || 1;
  const today = new Date().getDay() || 7;
  const d = new Date();
  d.setDate(d.getDate() - (day < today ? today - day : today - day + 7));
  d.setHours(8, 30, 0, 0);
  return d.toISOString();
};

// Último conteo físico: el que se registró en la demo o, si no, el del plan
export const lastCountOf = (p) => p.lastCount || planDate(shelfOf(p.location));

// Último conteo de un estante: el del plan o un conteo cerrado más reciente
export const shelfLastCount = (state, shelf) =>
  state.counts.reduce((last, c) => (c.status === "cerrado" && c.shelf === shelf && c.closedAt > last ? c.closedAt : last), planDate(shelf));

// Causas de una diferencia de conteo y qué hace cada una
export const COUNT_CAUSES = {
  otra_ubicacion: { label: "Está en otra ubicación", sign: 0, effect: "Se registra como reubicación. No cambia el total ni necesita aprobación." },
  danada: { label: "Está dañada", sign: -1, effect: "Se traslada a Cuarentena. No cambia el total." },
  compra: { label: "Llegó una compra sin registrar", sign: 1, effect: "Se registra la recepción de la orden de compra." },
  devolucion: { label: "Devolución sin registrar", sign: 1, effect: "Ajuste a Cuarentena, por aprobar. Luego se inspecciona." },
  venta: { label: "Venta o entrega sin registrar", sign: -1, effect: "Ajuste por aprobar." },
  perdida: { label: "Pérdida o robo", sign: -1, effect: "Ajuste por aprobar." },
  error_anterior: { label: "Error del conteo anterior", sign: 0, effect: "Ajuste por aprobar." },
  sin_identificar: { label: "Diferencia sin identificar", sign: 0, effect: "Ajuste por aprobar, marcado como sin motivo identificado." },
};

// Órdenes de compra que aún tienen saldo por recibir de un repuesto
export const openPurchasesFor = (state, productId) =>
  state.purchases
    .filter((po) => ["enviada", "parcial"].includes(po.status))
    .map((po) => {
      const l = po.lines.find((x) => x.productId === productId);
      return l ? { po, pending: l.qty - (po.received?.[productId] || 0) } : null;
    })
    .filter((x) => x && x.pending > 0);

// discount: descuento especial del propietario, en % o monto fijo, sobre el documento

// Monto de una nota de crédito: lo devuelto al precio cobrado, con ITBMS
export const creditAmount = (r) => +(r.qty * r.price * (1 + ITBMS)).toFixed(2);

export const lineTotals = (lines, discount) => {
  const gross = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const off = !discount?.value ? 0 : +Math.min(gross, discount.mode === "pct" ? (gross * discount.value) / 100 : discount.value).toFixed(2);
  const subtotal = +(gross - off).toFixed(2);
  const tax = +(subtotal * ITBMS).toFixed(2);
  return { gross, discount: off, subtotal, tax, total: +(subtotal + tax).toFixed(2) };
};

export const paidAmount = (sale) => sale.payments.reduce((s, p) => s + p.amount, 0);

const nextId = (list, prefix, pad = 4) => {
  const nums = list.map((x) => parseInt(String(x.id).split("-")[1], 10)).filter(Number.isFinite);
  return `${prefix}-${String(Math.max(0, ...nums) + 1).padStart(pad, "0")}`;
};

const stamp = () => new Date().toISOString();

// Los pagos del seed se ajustan para que sumen exactamente el total del documento
// Factura electrónica de una venta cobrada: número correlativo y un enlace
// público (token) para que el cliente la vea sin cuenta. Se guarda cada envío
// (canal, destino, quién, cuándo) y cada vez que el cliente la abre.
const INVOICE_STATUSES = ["facturada"];
const tokenFor = (seed) => {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36) + seed.length.toString(36) + ((h >>> 7) % 1296).toString(36);
};
const newToken = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
function ensureInvoices(state, fresh = true) {
  let n = state.sales.filter((x) => x.invoice).length;
  const sales = state.sales
    .slice()
    .reverse()
    .map((x) => {
      if (x.invoice || !INVOICE_STATUSES.includes(x.status)) return x;
      n++;
      return { ...x, invoice: { number: `FAC-${String(n).padStart(6, "0")}`, token: fresh ? newToken() : tokenFor(x.id), issuedAt: x.date, sends: [], views: [] } };
    })
    .reverse();
  return { ...state, sales };
}
export const invoiceUrl = (token) => `${window.location.origin}/factura/${token}`;

function normalizeSales(sales) {
  return sales.map((s) => {
    if (!s.payments.length) return s;
    const { total } = lineTotals(s.lines, s.discount);
    const payments = s.payments.map((p) => ({ ...p }));
    const others = payments.slice(0, -1).reduce((a, p) => a + p.amount, 0);
    payments[payments.length - 1].amount = +(total - others).toFixed(2);
    return { ...s, payments };
  });
}

// Líneas de un conteo de ejemplo: lo que había en el estante y las diferencias indicadas
function seedCountLines(shelf, diffs) {
  return seed.PRODUCTS.flatMap((p) =>
    locationsOf(p)
      .filter((l) => shelfOf(l.code) === shelf)
      .map((l) => {
        const d = diffs[p.id]?.diff || 0;
        return { productId: p.id, code: l.code, zone: l.zone, system: l.qty, counted: l.qty + d, recount: null, final: l.qty + d, diff: d, ...(d ? { cause: diffs[p.id].cause } : {}) };
      }),
  );
}

function initialState() {
  const s = seedQuotes(ensureInvoices(seedState(), false));
  return { ...s, products: s.products.map((p) => syncUnits(p)) };
}

// Cotizaciones de ejemplo: las aprobadas apartan su stock
function seedQuotes(state) {
  let s = state;
  for (const x of s.sales.filter((y) => y.status === "aprobada"))
    for (const l of x.lines.filter((y) => y.productId)) s = updateProduct(s, l.productId, (p) => ({ ...p, reserved: p.reserved + l.qty }));
  return s;
}

// Libera lo que una cotización aprobada tenía apartado
function releaseReserve(state, sale, why) {
  let s = state;
  for (const l of sale.lines.filter((y) => y.productId)) {
    s = updateProduct(s, l.productId, (p) => ({ ...p, reserved: Math.max(0, p.reserved - l.qty) }));
    if (why) s = addMovement(s, { type: "Libera reserva", productId: l.productId, qty: l.qty, from: "A", to: null, ref: sale.id, note: why });
  }
  return s;
}

// Devoluciones del cliente. Flujo: recibida (en Cuarentena) → resuelta con el cliente
// (nota de crédito, cambio o no procede) → verificación interna (¿garantía al proveedor?
// ¿la pieza sirve? → reintegro al stock o baja) → cerrada.
export const RETURN_STATUS = {
  recibida: ["amber", "Por resolver con el cliente"],
  por_verificar: ["amber", "Por verificar"],
  en_garantia: ["brand", "Garantía con el proveedor"],
  cerrada: ["green", "Cerrada"],
};
// Garantías y devoluciones del local al proveedor
export const CLAIM_STATUS = {
  por_enviar: ["amber", "Por enviar"],
  enviada: ["brand", "Enviada al proveedor"],
  repuesta: ["green", "Proveedor repuso la pieza"],
  credito: ["green", "Proveedor dio nota de crédito"],
  rechazada: ["red", "Proveedor la rechazó"],
};
function migrateReturn(r) {
  if (RETURN_STATUS[r.status]) return r;
  if (r.status === "por_inspeccionar") return { ...r, status: "recibida", direction: "cliente" };
  const client = r.credit ? { how: "nota", by: r.credit.requestedBy || r.by } : { how: "cambio", by: r.by };
  if (r.status === "reclamo_proveedor")
    return { ...r, status: "en_garantia", client, claimId: "GP-0004", verification: { cause: "fabrica", works: false, outcome: "garantia", by: r.inspectedBy, note: "Defecto de fábrica" } };
  return { ...r, status: "cerrada", client, verification: { cause: "cliente", works: r.result === "apta", outcome: r.result === "apta" ? "reintegrar" : "baja", by: r.inspectedBy } };
}

// Cliente vacío con todos los campos del modelo (ver lib/clients.js)
export const EMPTY_CLIENT = () => ({
  name: "",
  kind: "natural",
  phones: [],
  email: "",
  docType: "",
  doc: "",
  receiver: "consumidor_final",
  address: { province: "", district: "", corregimiento: "", line: "" },
  channel: "whatsapp",
  optIn: false,
  terms: { mode: "contado" },
  notes: "",
  vehicles: [],
  origin: "repuestos",
  legacy: { purchases: 0, spent: 0, cost: 0 },
});
const nextClientId = (state) => `c${Math.max(0, ...state.clients.map((c) => parseInt(c.id.slice(1), 10) || 0)) + 1}`;

function seedAccessLog() {
  const ago = (d, h) => new Date(Date.now() - d * 864e5 - h * 36e5).toISOString();
  return [
    { id: "AU-0006", at: ago(2, 3), by: "Soporte (desarrollador)", userId: "u5", userName: "Pedro Jaén", type: "clave", detail: "Le envió un enlace para crear una contraseña nueva (la olvidó)." },
    { id: "AU-0005", at: ago(12, 5), by: "Diógenes Ríos", userId: "u7", userName: "Ana Quintero", type: "inactivo", detail: "Desactivó la cuenta: ya no trabaja en el negocio." },
    { id: "AU-0004", at: ago(30, 2), by: "Diógenes Ríos", userId: "u6", userName: "Ramón Pitti", type: "alta", detail: "Creó la cuenta como Mecánico." },
    { id: "AU-0003", at: ago(58, 4), by: "Soporte (desarrollador)", userId: "u3", userName: "Daniela Cedeño", type: "alta", detail: "Creó la cuenta como Secretaria." },
    { id: "AU-0002", at: ago(60, 6), by: "Soporte (desarrollador)", userId: "u2", userName: "Ernesto Ríos", type: "alta", detail: "Creó la cuenta como Administrador." },
    { id: "AU-0001", at: ago(60, 7), by: "Soporte (desarrollador)", userId: "u1", userName: "Diógenes Ríos", type: "alta", detail: "Creó la cuenta como Administrador al instalar el sistema." },
  ];
}

const ROLE_LABEL = { admin: "Administrador", secretaria: "Secretaria", mecanico: "Mecánico" };

function seedState() {
  return {
    settings: withDefaults(DEFAULT_SETTINGS),
    catalog: seed.CATALOG,
    products: seed.PRODUCTS,
    suppliers: seed.SUPPLIERS,
    clients: seed.CLIENTS,
    // Clientes que existen en AutoClient (Taller) y todavía no se han traído aquí
    autoclientClients: seed.AUTOCLIENT_CLIENTS,
    sales: normalizeSales(seed.SALES),
    specialOrders: seed.SPECIAL_ORDERS,
    purchases: seed.PURCHASES,
    expenses: seed.EXPENSES,
    tallerRequests: seed.TALLER_REQUESTS,
    movements: seed.MOVEMENTS,
    adjustments: seed.ADJUSTMENTS.map((a) =>
      a.id === "AJ-0044"
        ? { ...a, date: planDate("A-07"), system: 6, counted: 4, countId: "CT-0012", cause: "perdida", code: "A-07-2", reason: "Pérdida o robo: faltan 2 unidades en A-07-2" }
        : a,
    ),
    decisions: [],
    // Registro de usuarios: altas, cambios de rol, activaciones y contraseñas
    // restablecidas, por un Administrador o por Soporte (el desarrollador)
    accessLog: seedAccessLog(),
    counts: [
      {
        id: "CT-0012",
        shelf: "A-07",
        zone: "A",
        blind: true,
        by: "Daniela Cedeño",
        startedAt: new Date(new Date(planDate("A-07")).getTime() - 36e5).toISOString(),
        closedAt: planDate("A-07"),
        status: "cerrado",
        lines: seedCountLines("A-07", { p23: { diff: -2, cause: "perdida" } }),
        summary: { pieces: 3, matched: 2, diffs: 1, results: ["1 ajuste por aprobar"] },
      },
    ],
    returns: seed.RETURNS.map(migrateReturn),
    supplierClaims: [
      { id: "GP-0004", returnId: "DV-0016", productId: "p10", qty: 1, unitIds: [], supplierId: null, reason: "Garantía DV-0016: falla a las dos semanas de uso.", status: "enviada", date: "2026-10-21T14:00:00.000Z", sentAt: "2026-10-21T16:00:00.000Z", by: "Ernesto Ríos" },
    ],
    lostDemand: seed.LOST_DEMAND,
    monthSeries: seed.buildMonthSeries(),
    ...seedCash(),
  };
}

// Caja de hoy: abierta a las 8:00 con el fondo que quedó en el último cierre, y
// dos cobros del Taller registrados en esta caja
function seedCash() {
  const at = (h, m) => {
    const d = new Date();
    d.setHours(h, m, 0, 0);
    // Si la demo se abre muy temprano, los movimientos quedan unos minutos atrás
    return new Date(Math.min(d.getTime(), Date.now() - 5 * 6e4)).toISOString();
  };
  const today = {
    id: "CJ-0144",
    date: at(8, 0),
    openedBy: "Daniela Cedeño",
    opening: { total: 150, count: { b20: 4, b10: 4, b5: 5, b1: 20, m1: 2, m050: 6, m025: 4, m010: 10 }, expectedFrom: 150 },
    status: "abierta",
  };
  return {
    cashSessions: [...seed.CASH_SESSIONS, today],
    cashMoves: [
      ...seed.CASH_MOVES,
    ],
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initialState();
    const parsed = JSON.parse(raw);
    // Si la demo se abrió otro día, se regenera para que "hoy" siga siendo hoy;
    // la configuración del taller (nombres, facturación, usuarios) se conserva
    if (parsed.__day !== new Date().toDateString()) return { ...initialState(), settings: withDefaults(parsed.settings) };
    return { ...parsed, settings: withDefaults(parsed.settings) };
  } catch {
    return initialState();
  }
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------
const updateProduct = (state, id, fn) => ({
  ...state,
  products: state.products.map((p) => (p.id === id ? fn(p) : p)),
});

const editUnit = (state, uid, fn) => {
  const f = findUnit(state, uid);
  if (!f) return state;
  return updateProduct(state, f.p.id, (p) => ({ ...p, lots: p.lots.map((lot) => (lot.id === f.lot.id ? { ...lot, units: lot.units.map((u) => (u.id === uid ? fn(u) : u)) } : lot)) }));
};

const addMovement = (state, m) => ({
  ...state,
  movements: [{ id: nextId(state.movements, "M"), date: stamp(), user: "Daniela Cedeño", ...m }, ...state.movements],
});

const nextLotId = (state) => nextId(state.products.flatMap((p) => p.lots || []), "L");

function addToPlace(lot, code, zone, qty) {
  const here = lot.places.find((x) => x.code === code);
  return { ...lot, places: here ? lot.places.map((x) => (x === here ? { ...x, qty: x.qty + qty } : x)) : [...lot.places, { code, zone, qty }] };
}

// Saca unidades de grupos y ubicaciones concretos
const takeFromLots = (lots, picks) =>
  lots.map((lot) => ({
    ...lot,
    places: lot.places
      .map((x) => {
        const taken = picks.filter((k) => k.lotId === lot.id && k.code === x.code).reduce((a, k) => a + k.qty, 0);
        return { ...x, qty: x.qty - taken };
      })
      .filter((x) => x.qty > 0),
  }));

const picksNote = (picks, outOfOrder) =>
  `${picks.map((k) => (k.units?.length ? `Unidad${k.units.length > 1 ? "es" : ""} ${k.units.join(", ")} en ${k.code}` : `Grupo ${k.lotId} en ${k.code} (${k.qty})`)).join(" · ")}${outOfOrder ? " · se eligió fuera del orden de llegada" : ""}`;
const pickKey = (picks) => picks.map((k) => `${k.lotId}|${k.code}|${k.qty}`).sort().join(",");

// Cuadra los grupos de una pieza con sus existencias por zona. Un traslado mueve
// unidades del grupo más antiguo; lo que entra sin grupo crea uno nuevo.
function syncIn(state, productId, hint = {}) {
  const p = state.products.find((x) => x.id === productId);
  if (!p) return state;
  let lots = lotsOf(p);
  const have = { A: 0, B: 0, C: 0 };
  for (const lot of lots) for (const x of lot.places) have[x.zone] += x.qty;
  const gap = Object.fromEntries(Object.keys(have).map((z) => [z, p.stock[z] - have[z]]));
  if (!Object.values(gap).some(Boolean)) return state;

  const moved = [];
  for (const z of Object.keys(gap)) {
    let need = -gap[z];
    if (need <= 0) continue;
    const places = lots
      .flatMap((lot) => lot.places.filter((x) => x.zone === z).map((x) => ({ lotId: lot.id, code: x.code, qty: x.qty })))
      .sort((a, b) => (b.code === hint.code) - (a.code === hint.code));
    const picks = [];
    for (const x of places) {
      if (need <= 0) break;
      const qty = Math.min(need, x.qty);
      picks.push({ ...x, qty });
      need -= qty;
    }
    lots = takeFromLots(lots, picks);
    moved.push(...picks);
  }

  let id = nextLotId(state);
  for (const z of Object.keys(gap)) {
    let need = gap[z];
    if (need <= 0) continue;
    const code = hint.code?.startsWith(z) ? hint.code : defaultCodeFor(p, z);
    for (const m of moved) {
      if (need <= 0) break;
      const qty = Math.min(need, m.qty);
      if (!qty) continue;
      lots = lots.map((lot) => (lot.id === m.lotId ? addToPlace(lot, code, z, qty) : lot));
      m.qty -= qty;
      need -= qty;
    }
    if (need > 0 && hint.lotId && lots.some((lot) => lot.id === hint.lotId)) {
      lots = lots.map((lot) => (lot.id === hint.lotId ? addToPlace(lot, code, z, need) : lot));
    } else if (need > 0) {
      lots = [...lots, { id, origin: hint.origin || "ajuste", poId: null, supplierId: null, ref: hint.ref || null, date: stamp(), by: hint.by || "Daniela Cedeño", unitCost: p.cost, qtyIn: need, places: [{ code, zone: z, qty: need }] }];
      id = `L-${String(parseInt(id.split("-")[1], 10) + 1).padStart(4, "0")}`;
    }
  }
  return updateProduct(state, productId, (x) => ({ ...x, lots }));
}

// Descuenta una salida física: primero de la zona indicada; nunca de C
function takeStock(state, productId, qty, zone = "A", ref, note) {
  let s = updateProduct(state, productId, (p) => ({
    ...p,
    stock: { ...p.stock, [zone]: Math.max(0, p.stock[zone] - qty) },
    sold30: p.sold30 + qty,
  }));
  s = addMovement(s, { type: "Salida", productId, qty, from: zone, to: null, ref, ...(note ? { note } : {}) });
  return s;
}

// Historial: cada cambio de estado y cada alta queda con su hora y quién lo hizo.
// En la demo, "quién" es el rol que se está viendo; en producción, el usuario de la sesión.
const TRACKED = ["purchases", "sales", "tallerRequests", "expenses", "returns", "specialOrders", "adjustments"];
const CREATED_ONLY = ["products", "suppliers", "clients"];
const actorOf = (action) => {
  try {
    return action.by || localStorage.getItem("autostock-actor") || "Diógenes Ríos";
  } catch {
    return action.by || "Diógenes Ríos";
  }
};
function logAccess(state, by, u, type, detail) {
  const log = state.accessLog || [];
  const id = `AU-${String(log.length + 1).padStart(4, "0")}`;
  return { ...state, accessLog: [{ id, at: stamp(), by, userId: u.id, userName: u.name, type, detail }, ...log] };
}

function logChanges(state, next, action) {
  if (action.type === "reset") return next;
  const log = [...(next.statusLog || [])];
  const add = (kind, id, status) => log.push({ kind, id, status, at: stamp(), by: actorOf(action) });
  for (const kind of TRACKED) {
    if (next[kind] === state[kind]) continue;
    for (const r of next[kind]) {
      const before = state[kind].find((x) => x.id === r.id);
      if (before?.status === r.status) continue;
      const last = log.findLast((l) => l.kind === kind && l.id === r.id);
      if (last?.status !== r.status) add(kind, r.id, r.status);
    }
  }
  for (const kind of CREATED_ONLY) {
    if (next[kind] === state[kind]) continue;
    for (const r of next[kind]) if (!state[kind].some((x) => x.id === r.id) && !log.some((l) => l.kind === kind && l.id === r.id)) add(kind, r.id, "creado");
  }
  return log.length === (next.statusLog || []).length ? next : { ...next, statusLog: log };
}

export function reducer(state, action) {
  return logChanges(state, reconcile(state, action), action);
}

// Cualquier cambio de existencias deja los grupos cuadrados
function reconcile(state, action) {
  const next = baseReducer(state, action);
  if (next.products === state.products) return next;
  const before = Object.fromEntries(state.products.map((p) => [p.id, p]));
  let s = next;
  for (const p of next.products) if (p !== before[p.id]) s = syncIn(s, p.id, { origin: action.type === "addProduct" ? "inicial" : "ajuste" });
  // Las unidades siguen a las cantidades: se mueven, salen o vuelven según el movimiento registrado
  const prefer = chosenUnits(action);
  const fresh = s.movements.slice(0, s.movements.length - state.movements.length);
  return {
    ...s,
    products: s.products.map((p) => (p === before[p.id] ? p : syncUnits(p, { prefer, move: fresh.find((m) => m.productId === p.id) }))),
  };
}

function baseReducer(state, action) {
  switch (action.type) {
    case "reset":
      // Reiniciar la demo no borra la configuración del taller (nombres, facturación, usuarios)
      return { ...initialState(), settings: state.settings ?? withDefaults(DEFAULT_SETTINGS) };
    case "settings/reset":
      return { ...state, settings: withDefaults(DEFAULT_SETTINGS) };

    // ---- Inventario -------------------------------------------------------
    case "reserve": {
      const { productId, qty, ref } = action;
      let s = updateProduct(state, productId, (p) => ({ ...p, reserved: p.reserved + qty }));
      return addMovement(s, { type: "Reserva", productId, qty, from: "A", to: null, ref });
    }
    case "transfer": {
      const { productId, qty, from, to, ref } = action;
      let s = updateProduct(state, productId, (p) => ({
        ...p,
        stock: { ...p.stock, [from]: p.stock[from] - qty, [to]: p.stock[to] + qty },
      }));
      return addMovement(s, { type: to === "C" ? "A cuarentena" : "Traslado", productId, qty, from, to, ref });
    }
    // ---- Unidades individuales ------------------------------------------
    case "unitQuarantine": {
      // Esa unidad (y solo esa) pasa a Cuarentena: no cambia el total, sí lo vendible
      const f = findUnit(state, action.unitId);
      if (!f || !f.unit.place || f.unit.zone === "C") return state;
      const { unit } = f;
      const code = defaultCodeFor(f.p, "C");
      let s = updateProduct(state, f.p.id, (p) => ({
        ...p,
        stock: { ...p.stock, [unit.zone]: p.stock[unit.zone] - 1, C: p.stock.C + 1 },
        lots: p.lots.map((lot) =>
          lot.id !== f.lot.id ? lot : addToPlace({ ...lot, places: lot.places.map((x) => (x.code === unit.place ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0) }, code, "C", 1),
        ),
      }));
      return addMovement(s, { type: "A cuarentena", productId: f.p.id, qty: 1, from: unit.zone, to: "C", ref: unit.id, note: action.reason, ...(action.by ? { user: action.by } : {}) });
    }
    case "unitRelease": {
      // Inspeccionada y apta: vuelve a la zona Principal (a la ubicación elegida, si se indicó)
      const f = findUnit(state, action.unitId);
      if (!f || f.unit.zone !== "C") return state;
      const code = action.code?.startsWith("A-") ? action.code : defaultCodeFor(f.p, "A");
      let s = updateProduct(state, f.p.id, (p) => ({
        ...p,
        stock: { ...p.stock, C: p.stock.C - 1, A: p.stock.A + 1 },
        lots: p.lots.map((lot) =>
          lot.id !== f.lot.id ? lot : addToPlace({ ...lot, places: lot.places.map((x) => (x.code === f.unit.place ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0) }, code, "A", 1),
        ),
      }));
      return addMovement(s, { type: "Traslado", productId: f.p.id, qty: 1, from: "C", to: "A", ref: f.unit.id, note: action.note || "Inspeccionada: apta para la venta", ...(action.by ? { user: action.by } : {}) });
    }
    case "unitClaim": {
      // Además de marcar la unidad, abre la garantía con el proveedor (si no viene de una devolución)
      let s0 = state;
      const f0 = findUnit(state, action.unitId);
      if (f0 && !action.fromReturn && !(state.supplierClaims || []).some((c) => c.unitIds?.includes(action.unitId) && ["por_enviar", "enviada"].includes(c.status)))
        s0 = baseReducer(state, { type: "addSupplierClaim", claim: { productId: f0.p.id, qty: 1, unitIds: [action.unitId], supplierId: f0.lot.supplierId ?? null, reason: action.reason, by: action.by } });
      return editUnit(s0, action.unitId, (u) => ({
        ...u,
        claim: { at: stamp(), by: action.by, reason: action.reason },
        events: [...u.events, { at: stamp(), type: "Reclamo al proveedor", by: action.by, note: action.reason }],
      }));
    }
    // Empaque de la unidad: caja cerrada, caja abierta o sin caja
    case "unitPack":
      return editUnit(state, action.unitId, (u) => ({
        ...u,
        pack: action.pack,
        events: [...u.events, { at: stamp(), type: PACK[action.pack]?.event ?? "Empaque", by: action.by }],
      }));

    // Configuración del taller (perfil)
    case "settings/set":
      return { ...state, settings: { ...state.settings, [action.section]: { ...state.settings[action.section], [action.key]: action.value } } };
    case "settings/zone":
      return { ...state, settings: { ...state.settings, zones: { ...state.settings.zones, [action.zone]: { ...state.settings.zones[action.zone], [action.key]: action.value } } } };
    case "settings/shelf": {
      const shelves = { ...state.settings.shelves };
      if (action.value.trim()) shelves[action.shelf] = action.value;
      else delete shelves[action.shelf];
      return { ...state, settings: { ...state.settings, shelves } };
    }
    case "settings/users":
      return { ...state, settings: { ...state.settings, users: action.users } };

    // ---- Usuarios (Administrador o Soporte): cada cambio queda registrado ----
    case "users/create": {
      const id = `u${Date.now()}`;
      const u = { id, ...action.user, active: true, lastSeen: null };
      return logAccess({ ...state, settings: { ...state.settings, users: [...state.settings.users, u] } }, action.by, u, "alta", `Creó la cuenta como ${ROLE_LABEL[u.role]}. Le llegó un enlace al correo para crear su contraseña.`);
    }
    case "users/update": {
      const u = state.settings.users.find((x) => x.id === action.id);
      if (!u) return state;
      const p = action.patch;
      const s = { ...state, settings: { ...state.settings, users: state.settings.users.map((x) => (x.id === u.id ? { ...x, ...p } : x)) } };
      if (p.role && p.role !== u.role) return logAccess(s, action.by, u, "rol", `Cambió el rol de ${ROLE_LABEL[u.role]} a ${ROLE_LABEL[p.role]}.`);
      if ("active" in p && p.active !== u.active) return logAccess(s, action.by, u, p.active ? "activo" : "inactivo", p.active ? "Activó la cuenta." : "Desactivó la cuenta: ya no puede entrar, su historial se conserva.");
      return s;
    }
    case "users/resetPassword": {
      const u = state.settings.users.find((x) => x.id === action.id);
      return u ? logAccess(state, action.by, u, "clave", `Le envió un enlace a ${u.email} para crear una contraseña nueva.`) : state;
    }
    case "users/login":
      return { ...state, settings: { ...state.settings, users: state.settings.users.map((x) => (x.id === action.id ? { ...x, lastSeen: 0 } : x)) } };

    case "unitSerial":
      return editUnit(state, action.unitId, (u) => ({
        ...u,
        serial: action.serial.trim() || undefined,
        events: [...u.events, { at: stamp(), type: action.serial.trim() ? "Serie registrada" : "Serie borrada", by: action.by, note: action.serial.trim() || undefined }],
      }));

    case "receive": {
      const { productId, qty, zone, ref } = action;
      // Lo que entra con una orden de compra forma (o completa) su propio grupo
      const po = state.purchases.find((x) => x.id === ref);
      const lotId = action.lotId || nextLotId(state);
      let s = updateProduct(state, productId, (p) => {
        const stock = { ...p.stock, [zone]: p.stock[zone] + qty };
        if (!po) return { ...p, stock };
        const code = action.code?.startsWith(zone) ? action.code : defaultCodeFor(p, zone);
        const lots = p.lots || [];
        const open = lots.find((lot) => lot.id === lotId);
        const line = po.lines.find((l) => l.productId === productId);
        return {
          ...p,
          stock,
          // El costo de la ficha pasa a ser el de la última compra recibida
          cost: line?.price ?? p.cost,
          // Una pieza recién creada toma su primera ubicación
          location: /^[AB]-/.test(p.location || "") || zone === "C" ? p.location : code,
          lots: open
            ? lots.map((lot) => (lot === open ? { ...addToPlace(lot, code, zone, qty), qtyIn: lot.qtyIn + qty } : lot))
            : [...lots, { id: lotId, origin: "compra", poId: po.id, supplierId: po.supplierId, ref: po.id, date: stamp(), by: action.by || "Daniela Cedeño", ...(action.delivery?.by ? { deliveredBy: action.delivery.by } : {}), ...(action.delivery?.invoice ? { invoice: action.delivery.invoice } : {}), unitCost: line?.price ?? p.cost, qtyIn: qty, ...(line?.pack ? { pack: { size: line.pack.size } } : {}), places: [{ code, zone, qty }] }],
        };
      });
      return addMovement(s, { type: "Entrada", productId, qty, from: null, to: zone, ref, ...(action.note ? { note: action.note } : {}), ...(action.by ? { user: action.by } : {}) });
    }
    case "requestAdjustment":
      return {
        ...state,
        adjustments: [
          { id: nextId(state.adjustments, "AJ"), date: stamp(), status: "pendiente", requestedBy: action.by || "Daniela Cedeño", ...action.adj },
          ...state.adjustments,
        ],
      };

    // Recepción de una orden de compra: lo bueno a la zona elegida, lo dañado a Cuarentena
    case "receivePO": {
      const po = state.purchases.find((x) => x.id === action.id);
      if (!po) return state;
      let s = state;
      const received = { ...(po.received || {}) };
      for (const l of action.lines) {
        const lotId = nextLotId(s);
        if (l.qty > 0) s = reducer(s, { type: "receive", productId: l.productId, qty: l.qty, zone: l.zone || action.zone || "A", code: l.code, lotId, ref: po.id, by: action.by, delivery: action.delivery, note: `Grupo ${lotId}` });
        if (l.damaged > 0) s = reducer(s, { type: "receive", productId: l.productId, qty: l.damaged, zone: "C", lotId, ref: po.id, by: action.by, delivery: action.delivery, note: `Grupo ${lotId} · llegó dañada: a Cuarentena para reclamo` });
        received[l.productId] = (received[l.productId] || 0) + l.qty + l.damaged;
      }
      const complete = po.lines.every((l) => (received[l.productId] || 0) >= l.qty);
      return { ...s, purchases: s.purchases.map((x) => (x.id === po.id ? { ...x, received, status: complete ? "recibida" : "parcial" } : x)) };
    }

    // ---- Conteos por estante ----------------------------------------------
    case "startCount": {
      const lines = [];
      for (const p of state.products)
        for (const l of locationsOf(p)) if (shelfOf(l.code) === action.shelf) lines.push({ productId: p.id, code: l.code, zone: l.zone, system: l.qty, counted: null, recount: null });
      const count = { id: nextId(state.counts, "CT"), shelf: action.shelf, zone: action.shelf[0], blind: action.blind, by: action.by, startedAt: stamp(), status: "en_curso", lines };
      return { ...state, counts: [count, ...state.counts] };
    }
    case "setCountLine":
      return {
        ...state,
        counts: state.counts.map((c) => (c.id === action.id ? { ...c, lines: c.lines.map((l, i) => (i === action.index ? { ...l, ...action.patch } : l)) } : c)),
      };
    case "addCountLine":
      return {
        ...state,
        counts: state.counts.map((c) =>
          c.id === action.id
            ? { ...c, lines: [...c.lines, { productId: action.productId, code: `${c.shelf} (fuera de lista)`, zone: c.zone, system: 0, counted: action.counted ?? null, recount: null, extra: true }] }
            : c,
        ),
      };
    case "cancelCount":
      return { ...state, counts: state.counts.filter((c) => c.id !== action.id) };
    case "closeCount": {
      const c = state.counts.find((x) => x.id === action.id);
      if (!c) return state;
      let s = state;
      const by = action.by;
      const results = { reubicacion: 0, cuarentena: 0, recepcion: 0, ajuste: 0, sinIdentificar: 0 };
      let matched = 0;
      const lines = c.lines.map((l, i) => {
        const final = l.recount ?? l.counted;
        const d = final - l.system;
        if (!d) {
          matched++;
          return { ...l, final, diff: 0 };
        }
        const r = action.resolutions[i] || {};
        const cause = r.cause || "sin_identificar";
        const note = `${COUNT_CAUSES[cause].label}${r.note ? `: ${r.note}` : ""}`;
        const p = s.products.find((x) => x.id === l.productId);
        if (cause === "otra_ubicacion") {
          s = addMovement(s, { type: "Reubicación", productId: l.productId, qty: d, from: l.zone, to: l.zone, ref: c.id, note: `${d < 0 ? "Faltaban" : "Sobraban"} en ${l.code}`, user: by });
          results.reubicacion++;
        } else if (cause === "danada" && d < 0) {
          const qty = Math.min(-d, p.stock[l.zone]);
          s = updateProduct(s, l.productId, (x) => ({ ...x, stock: { ...x.stock, [l.zone]: x.stock[l.zone] - qty, C: x.stock.C + qty } }));
          s = syncIn(s, l.productId, { code: l.code });
          s = addMovement(s, { type: "A cuarentena", productId: l.productId, qty, from: l.zone, to: "C", ref: c.id, note, user: by });
          results.cuarentena++;
        } else if (cause === "compra" && d > 0 && r.poId) {
          const po = s.purchases.find((x) => x.id === r.poId);
          s = reducer(s, { type: "receive", productId: l.productId, qty: d, zone: l.zone, ref: r.poId, by, note: `Encontrada en el conteo ${c.id}` });
          const received = { ...(po.received || {}), [l.productId]: (po.received?.[l.productId] || 0) + d };
          const complete = po.lines.every((x) => (received[x.productId] || 0) >= x.qty);
          s = { ...s, purchases: s.purchases.map((x) => (x.id === po.id ? { ...x, received, status: complete ? "recibida" : "parcial" } : x)) };
          results.recepcion++;
        } else {
          const zone = cause === "devolucion" ? "C" : l.zone;
          const system = s.products.find((x) => x.id === l.productId).stock[zone];
          s = reducer(s, {
            type: "requestAdjustment",
            by,
            adj: { productId: l.productId, zone, system, counted: Math.max(0, system + d), reason: note, countId: c.id, cause, code: l.code },
          });
          results.ajuste++;
          if (cause === "sin_identificar") results.sinIdentificar++;
        }
        return { ...l, final, diff: d, cause };
      });
      const now = stamp();
      const ids = new Set(c.lines.map((l) => l.productId));
      s = { ...s, products: s.products.map((p) => (ids.has(p.id) ? { ...p, lastCount: now } : p)) };
      const summary = {
        pieces: lines.length,
        matched,
        diffs: lines.length - matched,
        results: [
          results.reubicacion && `${results.reubicacion} reubicación${results.reubicacion > 1 ? "es" : ""}`,
          results.cuarentena && `${results.cuarentena} a Cuarentena`,
          results.recepcion && `${results.recepcion} recepción${results.recepcion > 1 ? "es" : ""} de compra`,
          results.ajuste && `${results.ajuste} ajuste${results.ajuste > 1 ? "s" : ""} por aprobar${results.sinIdentificar ? ` (${results.sinIdentificar} sin identificar)` : ""}`,
        ].filter(Boolean),
      };
      return { ...s, counts: s.counts.map((x) => (x.id === c.id ? { ...x, status: "cerrado", closedAt: now, lines, summary } : x)) };
    }

    // ---- Ventas -----------------------------------------------------------
    case "saveQuote": {
      // Si algún precio pasa el límite o queda bajo costo y quien cotiza no es
      // Administración, la cotización espera autorización antes de poder cobrarse.
      const { quote, needsApproval } = action;
      const id = nextId(state.sales.filter((x) => x.id.startsWith("C-")), "C");
      return {
        ...state,
        sales: [
          { id, date: stamp(), status: needsApproval ? "precio_por_autorizar" : "borrador", payments: [], origin: "Mostrador", ...quote },
          ...state.sales,
        ],
      };
    }
    case "sendQuote": {
      // Enviar al cliente: se genera el enlace (ver o descargar) y, si era
      // borrador, pasa a Enviada con el precio fijo durante la vigencia
      const now = stamp();
      return {
        ...state,
        sales: state.sales.map((s) => {
          if (s.id !== action.saleId || !["borrador", "enviada"].includes(s.status)) return s;
          const share = s.share || { token: newToken(), sends: [], views: [] };
          const first = s.status === "borrador";
          return {
            ...s,
            status: "enviada",
            ...(first ? { sentAt: now, validUntil: addDays(now, QUOTE_RULES.validDays) } : {}),
            share: { ...share, sends: [{ channel: action.channel, to: action.to, by: action.by, at: now, pdf: true, link: true }, ...share.sends] },
          };
        }),
      };
    }
    case "viewQuote":
      return { ...state, sales: state.sales.map((s) => (s.share?.token === action.token ? { ...s, share: { ...s.share, views: [stamp(), ...s.share.views] } } : s)) };
    case "approveQuote": {
      // El cliente aceptó: se aparta el stock (baja el disponible, no el físico)
      const sale = state.sales.find((s) => s.id === action.saleId);
      if (!sale || !["borrador", "enviada"].includes(sale.status)) return state;
      const byId = Object.fromEntries(state.products.map((p) => [p.id, p]));
      if (shortages(sale, byId, available).length) return state;
      let s = state;
      for (const l of sale.lines.filter((y) => y.productId)) {
        s = updateProduct(s, l.productId, (p) => ({ ...p, reserved: p.reserved + l.qty }));
        s = addMovement(s, { type: "Reserva", productId: l.productId, qty: l.qty, from: "A", to: null, ref: sale.id });
      }
      const now = stamp();
      return {
        ...s,
        sales: s.sales.map((x) => (x.id === sale.id ? { ...x, status: "aprobada", approvedAt: now, approvedBy: action.by, reservedUntil: addDays(now, QUOTE_RULES.reserveDays) } : x)),
      };
    }
    case "rejectQuote": {
      const sale = state.sales.find((s) => s.id === action.saleId);
      if (!sale || ["facturada", "rechazada"].includes(sale.status) || sale.payments.length) return state;
      let s = sale.status === "aprobada" ? releaseReserve(state, sale, "Cotización rechazada") : state;
      return {
        ...s,
        sales: s.sales.map((x) => (x.id === sale.id ? { ...x, status: "rechazada", rejected: { reason: action.reason, note: action.note || "", by: action.by, at: stamp() } } : x)),
      };
    }
    case "expireQuotes": {
      // Enviadas que pasaron su vigencia y aprobadas sin cobro que pasaron la reserva
      const now = Date.now();
      let s = state;
      let changed = false;
      const sales = state.sales.map((x) => {
        if (x.status === "enviada" && x.validUntil && new Date(x.validUntil) < now) {
          changed = true;
          return { ...x, status: "vencida", note: "Pasó la vigencia sin respuesta del cliente." };
        }
        if (x.status === "aprobada" && !x.payments.length && x.reservedUntil && new Date(x.reservedUntil) < now) {
          changed = true;
          s = releaseReserve(s, x, "Reserva vencida");
          return { ...x, status: "vencida", note: "El cliente no retiró a tiempo: la reserva se liberó." };
        }
        return x;
      });
      return changed ? { ...s, sales } : state;
    }
    case "charge": {
      // Cobro de una cotización aprobada, siempre con la caja abierta. Si algún
      // pago no está verificado (Yappy, transferencia) no se puede entregar.
      const { saleId, payments } = action;
      const sale = state.sales.find((s) => s.id === saleId);
      if (sale?.status !== "aprobada" || !openSession(state)) return state;
      const at = stamp();
      return {
        ...state,
        sales: state.sales.map((s) => (s.id === saleId ? { ...s, payments: [...s.payments, ...payments.map((p) => ({ ...p, at, by: action.by }))], note: undefined } : s)),
      };
    }
    case "verifyPayments":
      return {
        ...state,
        sales: state.sales.map((s) => (s.id === action.saleId ? { ...s, payments: s.payments.map((p) => ({ ...p, verified: true })) } : s)),
      };
    case "sendInvoice":
      return {
        ...state,
        sales: state.sales.map((s) =>
          s.id === action.saleId && s.invoice
            ? { ...s, invoice: { ...s.invoice, sends: [{ channel: action.channel, to: action.to, by: action.by, at: stamp(), pdf: true, link: true }, ...s.invoice.sends] } }
            : s,
        ),
      };
    case "viewInvoice":
      return {
        ...state,
        sales: state.sales.map((s) => (s.invoice?.token === action.token ? { ...s, invoice: { ...s.invoice, views: [stamp(), ...s.invoice.views] } } : s)),
      };
    case "deliver": {
      // Entregar y facturar: pago confirmado completo. Sale del inventario, se
      // libera la reserva y se emite la factura con su número de venta.
      const sale = state.sales.find((s) => s.id === action.saleId);
      if (!sale || sale.status !== "aprobada" || hasUnverified(sale) || verifiedOf(sale) + 0.005 < lineTotals(sale.lines, sale.discount).total) return state;
      let s = releaseReserve(state, sale);
      // Las piezas externas no salen del inventario. Mostrador solo toma de la
      // zona Principal; si nadie eligió grupo, sale lo que llegó primero.
      const lines = sale.lines.map((l, i) => {
        if (!l.productId) return l;
        const p = s.products.find((x) => x.id === l.productId);
        const suggested = suggestPicks(p, l.qty, ["A"]);
        const picks = action.picks?.[i] || suggested;
        s = updateProduct(s, l.productId, (x) => ({ ...x, lots: takeFromLots(lotsOf(x), picks) }));
        s = takeStock(s, l.productId, l.qty, "A", sale.id, picksNote(picks, pickKey(picks) !== pickKey(suggested)));
        return { ...l, picks };
      });
      const newId = nextId(s.sales.filter((x) => x.id.startsWith("V-")), "V", 5);
      return ensureInvoices({
        ...s,
        sales: s.sales.map((x) => (x.id === sale.id ? { ...x, id: newId, quoteId: sale.id, lines, date: stamp(), deliveredBy: action.by, status: "facturada" } : x)),
        __lastSaleId: newId,
      });
    }

    // ---- Pedidos especiales ----------------------------------------------
    case "addSpecialOrder": {
      const o = action.order;
      const below = o.deposit < o.price * 0.5;
      return {
        ...state,
        specialOrders: [
          {
            id: nextId(state.specialOrders, "PE"),
            created: stamp(),
            status: below ? "por_autorizar" : "abonado",
            notes: below ? "Anticipo menor al 50 %: requiere autorización." : "",
            ...o,
          },
          ...state.specialOrders,
        ],
      };
    }
    case "notifySpecialOrder":
      // En producción: WhatsApp por integración autorizada, con registro de estado
      return {
        ...state,
        specialOrders: state.specialOrders.map((o) => (o.id === action.id ? { ...o, notifiedAt: stamp(), notifiedBy: action.by } : o)),
      };
    case "advanceSpecialOrder": {
      const flow = { abonado: "solicitado", solicitado: "recibido", recibido: "entregado" };
      return {
        ...state,
        specialOrders: state.specialOrders.map((o) =>
          o.id === action.id ? { ...o, status: flow[o.status] || o.status, deposit: flow[o.status] === "entregado" ? o.price : o.deposit } : o,
        ),
      };
    }

    // ---- Compras ----------------------------------------------------------
    case "addPurchase":
      return {
        ...state,
        purchases: [
          { id: nextId(state.purchases, "OC"), date: stamp(), status: "pendiente", requestedBy: "Ernesto Ríos", ...action.purchase },
          ...state.purchases,
        ],
      };
    case "sendPurchase":
      return { ...state, purchases: state.purchases.map((p) => (p.id === action.id ? { ...p, status: "enviada" } : p)) };

    // ---- Gastos -----------------------------------------------------------
    case "addExpense":
      return {
        ...state,
        expenses: [{ id: nextId(state.expenses, "G"), date: stamp(), status: "solicitado", requestedBy: "Daniela Cedeño", ...action.expense }, ...state.expenses],
      };
    case "payExpense":
      {
        // Se paga en efectivo desde la caja abierta
        const open = (state.cashSessions || []).find((s) => s.status === "abierta");
        if (!open) return state;
        return { ...state, expenses: state.expenses.map((e) => (e.id === action.id && e.status === "aprobado" ? { ...e, status: "pagado", paidAt: stamp(), sessionId: open.id, paidBy: action.by } : e)) };
      }

    // ---- Taller -----------------------------------------------------------
    case "addTallerRequest": {
      const r = action.request;
      const p = state.products.find((x) => x.id === r.productId);
      const unitCost = p?.cost ?? 0;
      // Costo acumulado de la orden: todo lo ya pedido (no devuelto ni rechazado)
      const orderCostBefore = state.tallerRequests
        .filter((x) => x.order === r.order && !["devuelta", "rechazada"].includes(x.status))
        .reduce((s, x) => s + x.qty * x.unitCost, 0);
      const needsApproval = p?.special || orderCostBefore + unitCost * r.qty >= 100;
      return {
        ...state,
        tallerRequests: [
          {
            id: nextId(state.tallerRequests, "ST"),
            date: stamp(),
            unitCost,
            orderCostBefore,
            status: needsApproval ? "pendiente_aprobacion" : "solicitada",
            note: p?.special ? "Pieza especial" : needsApproval ? "Supera B/.100 acumulado" : "",
            ...r,
          },
          ...state.tallerRequests,
        ],
      };
    }
    case "tallerReserve": {
      // Almacén valida y aparta la pieza: no descuenta el físico
      const r = state.tallerRequests.find((x) => x.id === action.id);
      const p = r && state.products.find((x) => x.id === r.productId);
      if (!r || r.status !== "solicitada" || availableTaller(p) < r.qty) return state;
      let s = updateProduct(state, r.productId, (x) => ({ ...x, reservedTaller: (x.reservedTaller || 0) + r.qty }));
      s = addMovement(s, { type: "Reserva", productId: r.productId, qty: r.qty, from: "B", to: null, ref: `${r.id} · ${r.order}` });
      return { ...s, tallerRequests: s.tallerRequests.map((x) => (x.id === r.id ? { ...x, status: "reservada" } : x)) };
    }
    case "tallerDeliver": {
      const r = state.tallerRequests.find((x) => x.id === action.id);
      if (!r || r.status !== "reservada") return state;
      // Al Taller se le entrega primero de su zona (B) y dentro de ella lo más antiguo
      const prod = state.products.find((x) => x.id === r.productId);
      const suggested = suggestPicks(prod, r.qty, ["B", "A"]);
      const picks = action.picks || suggested;
      const fromZone = (z) => picks.filter((k) => k.code.startsWith(z)).reduce((a, k) => a + k.qty, 0);
      let s = updateProduct(state, r.productId, (p) => ({
        ...p,
        lots: takeFromLots(lotsOf(p), picks),
        reservedTaller: Math.max(0, (p.reservedTaller || 0) - r.qty),
        stock: { ...p.stock, B: p.stock.B - fromZone("B"), A: p.stock.A - fromZone("A") },
      }));
      s = addMovement(s, { type: "Entrega a Taller", productId: r.productId, qty: r.qty, from: fromZone("B") ? "B" : "A", to: null, ref: `${r.id} · ${r.order}`, note: picksNote(picks, pickKey(picks) !== pickKey(suggested)) });
      return { ...s, tallerRequests: s.tallerRequests.map((x) => (x.id === r.id ? { ...x, status: "entregada", picks } : x)) };
    }
    case "tallerInstall":
      // Instalar no vuelve a tocar el inventario (RN-11)
      return { ...state, tallerRequests: state.tallerRequests.map((x) => (x.id === action.id ? { ...x, status: "instalada" } : x)) };
    case "tallerReturn": {
      const r = state.tallerRequests.find((x) => x.id === action.id);
      if (!r) return state;
      // La devolución entra a cuarentena hasta inspección (PR-10)
      // Lo devuelto vuelve a su grupo de origen, pero en Cuarentena
      let s = updateProduct(state, r.productId, (p) => ({ ...p, stock: { ...p.stock, C: p.stock.C + r.qty } }));
      s = syncIn(s, r.productId, { lotId: r.picks?.[0]?.lotId, origin: "devolucion", ref: r.id });
      s = addMovement(s, { type: "Devolución", productId: r.productId, qty: r.qty, from: null, to: "C", ref: `${r.id} · ${r.order}` });
      return { ...s, tallerRequests: s.tallerRequests.map((x) => (x.id === r.id ? { ...x, status: "devuelta" } : x)) };
    }

    // ---- Devoluciones y garantías -----------------------------------------
    case "addReturn": {
      // Todo lo devuelto entra a cuarentena (C) hasta que almacén lo inspeccione
      const r = { id: nextId(state.returns, "DV"), date: stamp(), status: "recibida", direction: "cliente", ...action.ret };
      let s = updateProduct(state, r.productId, (p) => ({ ...p, stock: { ...p.stock, C: p.stock.C + r.qty } }));
      // Si se eligió la unidad exacta, vuelve a su propio grupo
      const soldFrom = r.unitIds?.length ? unitLotId(r.unitIds[0]) : state.sales.find((x) => x.id === r.saleId)?.lines.find((l) => l.productId === r.productId)?.picks?.[0]?.lotId;
      s = syncIn(s, r.productId, { lotId: soldFrom, origin: "devolucion", ref: r.id, by: r.by });
      s = addMovement(s, { type: "Devolución", productId: r.productId, qty: r.qty, from: null, to: "C", ref: `${r.id} · ${r.saleId}` });
      return { ...s, returns: [r, ...s.returns] };
    }
    case "inspectReturn": {
      const r = state.returns.find((x) => x.id === action.id);
      if (!r || r.status !== "por_inspeccionar") return state;
      let s = state;
      // Apta: vuelve a venta (C → A). Defectuosa: se queda en C; si es garantía, se reclama al proveedor.
      // Si se sabe qué unidades volvieron, son esas (y no otras de Cuarentena) las que regresan a la venta
      if (action.result === "apta" && r.unitIds?.length) for (const u of r.unitIds) s = reducer(s, { type: "unitRelease", unitId: u, by: action.by, note: `Inspección de ${r.id}: apta` });
      else if (action.result === "apta") s = reducer(s, { type: "transfer", productId: r.productId, qty: r.qty, from: "C", to: "A", ref: r.id });
      const status = action.result === "defectuosa" && r.kind === "garantia" ? "reclamo_proveedor" : "inspeccionada";
      if (status === "reclamo_proveedor") for (const u of r.unitIds ?? []) s = baseReducer(s, { type: "unitClaim", unitId: u, by: action.by, reason: `Garantía ${r.id}: ${r.reason}` });
      return { ...s, returns: s.returns.map((x) => (x.id === r.id ? { ...x, status, result: action.result, inspectedBy: action.by } : x)) };
    }
    // Paso 2: qué se le da al cliente
    case "resolveReturnClient": {
      const r = state.returns.find((x) => x.id === action.id);
      if (!r || r.status !== "recibida") return state;
      let s = state;
      const client = { how: action.how, by: action.by, at: stamp(), note: action.note };
      let status = "por_verificar";
      if (action.how === "nota") {
        s = { ...s, returns: s.returns.map((x) => (x.id === r.id ? { ...x, credit: { status: "por_aprobar", reason: action.note || "Devolución del cliente", requestedBy: action.by } } : x)) };
      } else if (action.how === "cambio") {
        // Se le entrega otra unidad igual desde la zona Principal (lo que llegó primero)
        const p = s.products.find((x) => x.id === r.productId);
        const picks = suggestPicks(p, r.qty, ["A"]);
        if (picks.reduce((a, k) => a + k.qty, 0) < r.qty) return state;
        s = updateProduct(s, r.productId, (x) => ({ ...x, lots: takeFromLots(lotsOf(x), picks), stock: { ...x.stock, A: x.stock.A - r.qty } }));
        s = addMovement(s, { type: "Cambio al cliente", productId: r.productId, qty: r.qty, from: "A", to: null, ref: `${r.id} · ${r.saleId}`, note: picksNote(picks, false), ...(action.by ? { user: action.by } : {}) });
        client.units = picks.flatMap((k) => k.units);
      } else if (action.how === "no_procede") {
        // No procede: la misma pieza se le devuelve al cliente y la devolución se cierra
        s = updateProduct(s, r.productId, (x) => ({ ...x, stock: { ...x.stock, C: Math.max(0, x.stock.C - r.qty) } }));
        s = addMovement(s, { type: "Regresa al cliente", productId: r.productId, qty: r.qty, from: "C", to: null, ref: `${r.id} · ${r.saleId}`, note: action.note, ...(action.by ? { user: action.by } : {}), unitIds: r.unitIds });
        status = "cerrada";
      }
      return { ...s, returns: s.returns.map((x) => (x.id === r.id ? { ...x, status, client, ...(s.returns.find((y) => y.id === r.id).credit ? { credit: s.returns.find((y) => y.id === r.id).credit } : {}) } : x)) };
    }
    // Paso 3: verificación interna
    case "verifyReturn": {
      const r = state.returns.find((x) => x.id === action.id);
      if (!r || r.status !== "por_verificar") return state;
      let s = state;
      const verification = { cause: action.cause, works: action.works, outcome: action.outcome, note: action.note, by: action.by, at: stamp(), code: action.code, pack: action.pack };
      let status = "cerrada";
      let claimId;
      if (action.outcome === "garantia") {
        s = baseReducer(s, { type: "addSupplierClaim", claim: { returnId: r.id, productId: r.productId, qty: r.qty, unitIds: r.unitIds || [], supplierId: action.supplierId ?? null, reason: `Garantía ${r.id}: ${action.note || r.reason}`, by: action.by } });
        claimId = s.supplierClaims[0].id;
        for (const u of r.unitIds ?? []) s = baseReducer(s, { type: "unitClaim", unitId: u, by: action.by, reason: `Garantía ${r.id}: ${r.reason}`, fromReturn: true });
        status = "en_garantia";
      } else if (action.outcome === "reintegrar") {
        // Vuelve a la venta: a la ubicación elegida y con el empaque revisado
        if (r.unitIds?.length)
          for (const u of r.unitIds) {
            s = reducer(s, { type: "unitRelease", unitId: u, code: action.code, by: action.by, note: `Verificación de ${r.id}: sirve, se reintegra al stock` });
            if (action.pack) s = reducer(s, { type: "unitPack", unitId: u, pack: action.pack, by: action.by });
          }
        else s = reducer(s, { type: "transfer", productId: r.productId, qty: r.qty, from: "C", to: "A", ref: r.id, code: action.code });
      } else if (action.outcome === "baja") {
        // No sirve y no se reclama: la verificación ya la hace Administración, así que la baja queda aprobada
        const p = s.products.find((x) => x.id === r.productId);
        s = baseReducer(s, { type: "requestAdjustment", by: action.by, adj: { productId: r.productId, zone: "C", system: p.stock.C, counted: Math.max(0, p.stock.C - r.qty), reason: `Baja por devolución ${r.id}: ${action.note || "no sirve"}`, cause: "baja", returnId: r.id } });
        s = reducer(s, { type: "applyDecision", kind: "ajuste", id: s.adjustments[0].id, approve: true, by: action.by, note: "Baja decidida en la verificación de la devolución", unitIds: r.unitIds });
      }
      return { ...s, returns: s.returns.map((x) => (x.id === r.id ? { ...x, status, verification, ...(claimId ? { claimId } : {}) } : x)) };
    }
    // Garantía o devolución del local al proveedor
    case "addSupplierClaim": {
      const list = state.supplierClaims || [];
      const claim = { id: nextId(list, "GP"), date: stamp(), status: "por_enviar", unitIds: [], ...action.claim };
      return { ...state, supplierClaims: [claim, ...list] };
    }
    case "claimSend": {
      const c = (state.supplierClaims || []).find((x) => x.id === action.id);
      if (!c || c.status !== "por_enviar") return state;
      let s = updateProduct(state, c.productId, (x) => ({ ...x, stock: { ...x.stock, C: Math.max(0, x.stock.C - c.qty) } }));
      s = addMovement(s, { type: "Envío a proveedor", productId: c.productId, qty: c.qty, from: "C", to: null, ref: c.id, note: c.reason, ...(action.by ? { user: action.by } : {}), unitIds: c.unitIds });
      return { ...s, supplierClaims: s.supplierClaims.map((x) => (x.id === c.id ? { ...x, status: "enviada", sentAt: stamp(), sentBy: action.by } : x)) };
    }
    case "claimAnswer": {
      const c = (state.supplierClaims || []).find((x) => x.id === action.id);
      if (!c || c.status !== "enviada") return state;
      let s = state;
      const status = { repuso: "repuesta", credito: "credito", rechazo: "rechazada" }[action.answer];
      if (action.answer === "repuso") {
        // Lo que repone el proveedor entra como grupo nuevo, a la venta
        s = updateProduct(s, c.productId, (x) => ({ ...x, stock: { ...x.stock, A: x.stock.A + c.qty } }));
        s = syncIn(s, c.productId, { origin: "garantia", ref: c.id, by: action.by });
        s = addMovement(s, { type: "Entrada", productId: c.productId, qty: c.qty, from: null, to: "A", ref: c.id, note: "Reposición de garantía del proveedor", ...(action.by ? { user: action.by } : {}) });
      }
      s = { ...s, supplierClaims: s.supplierClaims.map((x) => (x.id === c.id ? { ...x, status, answeredAt: stamp(), answeredBy: action.by, answerNote: action.note } : x)) };
      if (c.returnId) s = { ...s, returns: s.returns.map((x) => (x.id === c.returnId ? { ...x, status: "cerrada" } : x)) };
      return s;
    }
    case "requestCredit":
      return {
        ...state,
        returns: state.returns.map((x) => (x.id === action.id ? { ...x, credit: { status: "por_aprobar", reason: action.reason, requestedBy: action.by } } : x)),
      };
    case "addLostDemand": {
      const q = action.q.trim();
      const hit = state.lostDemand.find((x) => x.q.toLowerCase() === q.toLowerCase());
      if (hit) return { ...state, lostDemand: state.lostDemand.map((x) => (x === hit ? { ...x, times: x.times + 1, date: stamp() } : x)) };
      return { ...state, lostDemand: [{ id: `DP-${Date.now()}`, q, times: 1, date: stamp(), by: action.by }, ...state.lostDemand] };
    }

    // ---- Aprobaciones -----------------------------------------------------
    case "decide": {
      const s = reducer(state, { ...action, type: "applyDecision" });
      const n = (state.decisions?.length || 0) + 1;
      const decision = {
        id: `DC-${String(n).padStart(4, "0")}`,
        kind: action.kind,
        refId: action.id,
        title: action.title,
        amount: action.amount ?? null,
        approve: action.approve,
        by: action.by,
        note: action.note || "",
        at: stamp(),
      };
      return { ...s, decisions: [decision, ...(state.decisions || [])] };
    }
    case "applyDecision": {
      const { kind, id, approve } = action;
      if (kind === "compra")
        return { ...state, purchases: state.purchases.map((p) => (p.id === id ? { ...p, status: approve ? "aprobada" : "rechazada", approvedBy: action.by, decisionNote: action.note } : p)) };
      if (kind === "caja")
        return { ...state, cashSessions: state.cashSessions.map((s) => (s.id === id ? { ...s, review: { status: approve ? "aprobada" : "rechazada", by: action.by, note: action.note } } : s)) };
      if (kind === "deposito")
        return { ...state, cashMoves: state.cashMoves.map((m) => (m.id === id ? { ...m, status: approve ? "depositado" : "no_depositado", confirmedBy: action.by, decisionNote: action.note } : m)) };
      if (kind === "gasto")
        return { ...state, expenses: state.expenses.map((e) => (e.id === id ? { ...e, status: approve ? "aprobado" : "rechazado", decidedBy: action.by, decisionNote: action.note } : e)) };
      if (kind === "taller")
        return { ...state, tallerRequests: state.tallerRequests.map((r) => (r.id === id ? { ...r, status: approve ? "solicitada" : "rechazada", decidedBy: action.by, decisionNote: action.note } : r)) };
      if (kind === "nota")
        return {
          ...state,
          returns: state.returns.map((x) =>
            x.id === id ? { ...x, credit: { ...x.credit, status: approve ? "emitida" : "rechazada", by: action.by } } : x,
          ),
        };
      if (kind === "precio") {
        // Rechazar devuelve las piezas del inventario a su precio general
        const byId = Object.fromEntries(state.products.map((p) => [p.id, p]));
        return {
          ...state,
          sales: state.sales.map((x) =>
            x.id !== id
              ? x
              : approve
                ? { ...x, status: "borrador", authorizedBy: action.by, note: `Precio autorizado por ${action.by}.` }
                : {
                    ...x,
                    status: "borrador",
                    lines: x.lines.map((l) => (byId[l.productId] ? { ...l, price: byId[l.productId].price } : l)),
                    note: "Precio no autorizado: las piezas volvieron a su precio general.",
                  },
          ),
        };
      }
      if (kind === "pedido")
        return { ...state, specialOrders: state.specialOrders.map((o) => (o.id === id ? { ...o, status: approve ? "abonado" : "cancelado", notes: approve ? "Anticipo menor al 50 %: aprobado por Administración." : "Rechazado por Administración." } : o)) };
      if (kind === "ajuste" || kind === "conteo") {
        // Un conteo manda sus ajustes como un solo paquete
        const ids = kind === "conteo" ? state.adjustments.filter((a) => a.countId === id && a.status === "pendiente").map((a) => a.id) : [id];
        let s = state;
        for (const aid of ids) {
          const adj = s.adjustments.find((a) => a.id === aid);
          s = { ...s, adjustments: s.adjustments.map((a) => (a.id === aid ? { ...a, status: approve ? "aprobado" : "rechazado", decidedBy: action.by, decisionNote: action.note } : a)) };
          if (approve && adj) {
            const diff = adj.counted - adj.system;
            s = updateProduct(s, adj.productId, (p) => ({ ...p, stock: { ...p.stock, [adj.zone]: Math.max(0, p.stock[adj.zone] + diff) } }));
            s = syncIn(s, adj.productId, { code: adj.code, origin: "ajuste", ref: adj.id, by: adj.requestedBy });
            s = addMovement(s, {
              type: "Ajuste",
              productId: adj.productId,
              qty: diff,
              from: adj.zone,
              to: adj.zone,
              ref: adj.countId ? `${adj.countId} · ${adj.id}` : adj.id,
              note: adj.reason,
              flag: adj.cause === "sin_identificar" || /sin documento/i.test(adj.reason),
              user: `Solicitó ${adj.requestedBy} · aprobó ${action.by || "Administración"}`,
            });
          }
        }
        return s;
      }
      if (kind === "compat") {
        const [pid, idx] = id.split(":");
        return updateProduct(state, pid, (p) => ({
          ...p,
          compat: p.compat.map((c, i) => (String(i) === idx ? { ...c, status: approve ? "aprobada" : "incompatible" } : c)),
        }));
      }
      return state;
    }

    // ---- Maestros ---------------------------------------------------------
    case "addClient":
      // Un cliente creado aquí es solo del autorepuesto; los del Taller se copian de AutoClient
      return { ...state, clients: [{ ...EMPTY_CLIENT(), id: nextClientId(state), since: stamp(), ...action.client }, ...state.clients] };
    case "updateClient":
      // Los datos del cliente son nuestros: se editan aquí aunque venga del Taller
      return { ...state, clients: state.clients.map((c) => (c.id === action.id ? { ...c, ...action.patch, pending: false } : c)) };
    case "importClient": {
      // Copiar un cliente de AutoClient: nombre, teléfono, correo, dirección y
      // vehículos. Desde ahí la copia es nuestra; el id del Taller evita duplicarlo.
      const ac = (state.autoclientClients || []).find((c) => c.acId === action.acId);
      if (!ac || state.clients.some((c) => c.acId === ac.acId)) return state;
      const base = EMPTY_CLIENT();
      const client = {
        ...base,
        id: action.id || nextClientId(state),
        since: stamp(),
        name: ac.name,
        phones: ac.phone ? [ac.phone] : [],
        email: ac.email || "",
        address: { ...base.address, line: ac.address || "" },
        vehicles: ac.vehicles || [],
        origin: "taller",
        acId: ac.acId,
        importedAt: stamp(),
      };
      return { ...state, clients: [client, ...state.clients], autoclientClients: state.autoclientClients.filter((c) => c.acId !== ac.acId), __lastClientId: client.id };
    }
    case "addAltCode":
      // Código alterno que manda un proveedor. Se permiten varios por proveedor
      // y códigos repetidos en otros ítems: no son confiables, la llave manda.
      return updateProduct(state, action.id, (p) => {
        const code = String(action.code || "").trim();
        const supplierId = action.supplierId || null;
        const list = p.altCodes || [];
        if (!code || list.some((a) => a.code === code && a.supplierId === supplierId)) return p;
        const suppliers = supplierId && !p.suppliers.includes(supplierId) ? [...p.suppliers, supplierId] : p.suppliers;
        return { ...p, altCodes: [...list, { code, supplierId }], suppliers };
      });
    case "removeAltCode":
      return updateProduct(state, action.id, (p) => ({ ...p, altCodes: (p.altCodes || []).filter((a) => !(a.code === action.code && a.supplierId === (action.supplierId || null))) }));
    case "addClientVehicle":
      return { ...state, clients: state.clients.map((c) => (c.id === action.clientId && !c.vehicles.includes(action.vehicle) ? { ...c, vehicles: [...c.vehicles, action.vehicle] } : c)) };
    case "addSupplier":
      return { ...state, suppliers: [{ id: `s${state.suppliers.length + 1}`, rating: 0, active: true, categories: [], ...action.supplier }, ...state.suppliers] };
    case "addProduct": {
      // Código interno automático y consecutivo. La ficha nace con 0 unidades:
      // crearla no genera compras, ventas ni movimientos de inventario.
      const num = Math.max(0, ...state.products.map((p) => parseInt(String(p.sku).slice(3), 10) || 0)) + 1;
      const product = {
        id: `p${Date.now()}`,
        sku: `AS-${String(num).padStart(5, "0")}`,
        unit: "Unidad",
        alt: [],
        oem: [],
        barcode: "",
        specs: {},
        compat: [],
        suppliers: [],
        reserved: 0,
        special: false,
        status: "activo",
        sold30: 0,
        stock: { A: 0, B: 0, C: 0 },
        location: "Por asignar",
        created: stamp(),
        altCodes: [],
        ...action.product,
      };
      // Producto nuevo = familia nueva. Otra marca de un producto que ya existe
      // llega con el `family` de ese producto y queda como ítem hermano.
      if (!product.family) product.family = `F-${String(Math.max(0, ...state.products.map((p) => parseInt(String(p.family).slice(2), 10) || 0)) + 1).padStart(3, "0")}`;
      // Varias altas en el mismo milisegundo (importación) no deben repetir id
      while (state.products.some((p) => p.id === product.id)) product.id = `${product.id}x`;
      product.refs = [
        ...product.oem.map((code, i) => ({ code, kind: i ? "OEM adicional" : "OEM principal", maker: null, relation: i ? "Sustitución" : "Original", source: "Por verificar", by: action.by || "—", date: stamp(), status: "pendiente" })),
        ...product.alt.map((code) => ({ code, kind: "Alterno", maker: null, relation: "Equivalencia", source: "Sin evidencia todavía", by: action.by || "—", date: stamp(), status: "pendiente" })),
      ];
      return { ...state, products: [product, ...state.products], __lastProductId: product.id };
    }
    case "updateProduct": {
      // Completar o corregir la ficha. Los códigos nuevos entran como pendientes
      // de verificar; los que ya estaban conservan su evidencia.
      return updateProduct(state, action.id, (p) => {
        const next = { ...p, ...action.patch };
        const refs = p.refs ?? [];
        const known = new Set(refs.map((r) => r.code));
        const hasMain = refs.some((r) => r.kind === "OEM principal");
        const ref = (code, kind, relation) => ({ code, kind, maker: null, relation, source: "Por verificar", by: action.by || "—", date: stamp(), status: "pendiente" });
        const fresh = [
          ...next.oem.filter((c) => !known.has(c)).map((c, i) => ref(c, !hasMain && i === 0 ? "OEM principal" : "OEM adicional", !hasMain && i === 0 ? "Original" : "Sustitución")),
          ...next.alt.filter((c) => !known.has(c)).map((c) => ref(c, "Alterno", "Equivalencia")),
        ];
        return { ...next, refs: [...refs, ...fresh] };
      });
    }

    // ---- Catálogo editable (categorías, subcategorías y campos) -----------
    case "catalog/saveCategory": {
      const { category } = action;
      const exists = state.catalog.categories.some((c) => c.id === category.id);
      const categories = exists ? state.catalog.categories.map((c) => (c.id === category.id ? { ...c, ...category } : c)) : [...state.catalog.categories, { fields: [], subs: [], shelves: [], ...category }];
      return {
        ...state,
        catalog: { ...state.catalog, categories },
        // Si cambió el nombre, las fichas lo muestran al instante
        products: state.products.map((p) => (p.catId === category.id && category.name ? { ...p, category: category.name } : p)),
      };
    }
    case "catalog/saveSub": {
      const { catId, sub } = action;
      return {
        ...state,
        catalog: {
          ...state.catalog,
          categories: state.catalog.categories.map((c) =>
            c.id !== catId ? c : { ...c, subs: c.subs.some((s) => s.id === sub.id) ? c.subs.map((s) => (s.id === sub.id ? { ...s, ...sub } : s)) : [...c.subs, { fields: [], ...sub }] },
          ),
        },
        products: state.products.map((p) => (p.subId === sub.id && sub.name ? { ...p, subcategory: sub.name } : p)),
      };
    }
    case "catalog/setFields": {
      // Quitar un campo no borra lo que ya tienen guardado las fichas: solo deja de pedirse
      const { catId, subId, fields } = action;
      return {
        ...state,
        catalog: {
          ...state.catalog,
          categories: state.catalog.categories.map((c) =>
            c.id !== catId ? c : subId ? { ...c, subs: c.subs.map((s) => (s.id === subId ? { ...s, fields } : s)) } : { ...c, fields },
          ),
        },
      };
    }
    case "catalog/addUnit":
      return state.catalog.saleUnits.includes(action.unit) ? state : { ...state, catalog: { ...state.catalog, saleUnits: [...state.catalog.saleUnits, action.unit] } };
    case "proposeCompat":
      return updateProduct(state, action.productId, (p) => ({
        ...p,
        compat: [...p.compat, { ...action.compat, status: "pendiente" }],
      }));

    // ---- Caja ---------------------------------------------------------------
    case "openCash": {
      // Apertura: fondo contado por denominación. Si no coincide con lo que se
      // dejó en el último cierre, la explicación queda guardada.
      if ((state.cashSessions || []).some((s) => s.status === "abierta")) return state;
      const session = {
        id: nextId(state.cashSessions || [], "CJ"),
        date: stamp(),
        openedBy: action.by,
        opening: { total: action.total, count: action.count, expectedFrom: action.expectedFrom ?? null, note: action.note || "" },
        status: "abierta",
      };
      return { ...state, cashSessions: [...(state.cashSessions || []), session] };
    }
    case "addCashMove": {
      const open = (state.cashSessions || []).find((s) => s.status === "abierta");
      if (!open || !(action.amount > 0)) return state;
      const move = {
        id: nextId(state.cashMoves || [], "MC"),
        sessionId: open.id,
        date: stamp(),
        type: action.moveType,
        method: action.method || "Efectivo",
        amount: +(+action.amount).toFixed(2),
        area: action.area || "Repuestos",
        reason: action.reason || "",
        ref: action.ref || "",
        by: action.by,
        // El retiro queda por confirmar hasta que Administración vea el depósito
        status: action.moveType === "retiro" ? "por_confirmar" : "registrado",
      };
      let s = { ...state, cashMoves: [...(state.cashMoves || []), move] };
      // Devolución en efectivo de una nota de crédito: la nota queda pagada
      if (action.moveType === "devolucion" && action.returnId)
        s = { ...s, returns: s.returns.map((r) => (r.id === action.returnId ? { ...r, credit: { ...r.credit, refundedAt: move.date, refundMove: move.id } } : r)) };
      return s;
    }
    case "closeCash": {
      // Cierre: se guarda lo esperado y lo contado por medio de pago. Una
      // diferencia mayor al límite va a Aprobaciones.
      const diff = Object.keys(action.expected).reduce((a, m) => a + (action.counted[m] - action.expected[m]), 0);
      return {
        ...state,
        cashSessions: state.cashSessions.map((s) =>
          s.status !== "abierta"
            ? s
            : {
                ...s,
                status: "cerrada",
                closedAt: stamp(),
                closedBy: action.by,
                expected: action.expected,
                counted: action.counted,
                cashCount: action.cashCount,
                note: action.note || "",
                left: action.left,
                deposit: +(action.counted.Efectivo - action.left).toFixed(2),
                review: Math.abs(diff) > action.limit ? { status: "por_aprobar" } : null,
              },
        ),
      };
    }
    case "rejectPayment":
      // Un Yappy o transferencia que no llegó: se quita el pago y la venta
      // vuelve a esperar cobro. La entrega sigue bloqueada.
      return {
        ...state,
        sales: state.sales.map((s) =>
          s.id === action.saleId
            ? { ...s, payments: s.payments.filter((p) => p.verified), note: `El pago no llegó (revisó ${action.by}). Hay que volver a cobrar.` }
            : s,
        ),
      };

    default:
      return state;
  }
}

// ---------------------------------------------------------------------------
// Contexto
// ---------------------------------------------------------------------------
const Ctx = createContext(null);
// El proveedor conectado al servidor (ApiStore) entrega el mismo contexto
export const StoreCtx = Ctx;

export function DemoStoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  // Nombres de zonas y estanterías editados en el perfil: se aplican antes de pintar
  applySettings(state.settings);

  // Al abrir la demo: cotizaciones que pasaron su vigencia o su reserva
  useEffect(() => {
    dispatch({ type: "expireQuotes" });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...state, __day: new Date().toDateString() }));
    } catch {
      // sin almacenamiento (modo privado): la demo funciona igual en memoria
    }
  }, [state]);

  const value = useMemo(() => {
    const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
    return {
      state,
      dispatch,
      productById: byId(state.products),
      clientById: byId(state.clients),
      supplierById: byId(state.suppliers),
    };
  }, [state]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDemo() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useDemo fuera de DemoStoreProvider");
  return ctx;
}

// ---------------------------------------------------------------------------
// Selectores de negocio compartidos (panel, aprobaciones, caja)
// ---------------------------------------------------------------------------
const sameDay = (a, b) => new Date(a).toDateString() === b.toDateString();
const sameMonth = (a, b) => {
  const d = new Date(a);
  return d.getMonth() === b.getMonth() && d.getFullYear() === b.getFullYear();
};

const SOLD = ["facturada"];

export function computeMetrics(state, productById) {
  const today = new Date();
  const saleCost = (s) => s.lines.reduce((a, l) => a + l.qty * (l.cost ?? productById[l.productId]?.cost ?? 0), 0);

  const todaySales = state.sales.filter((s) => SOLD.includes(s.status) && sameDay(s.date, today));
  const salesToday = todaySales.reduce((a, s) => a + lineTotals(s.lines, s.discount).subtotal, 0);
  const costToday = todaySales.reduce((a, s) => a + saleCost(s), 0);

  // Días anteriores del mes: serie + documentos reales de esos días ya están incluidos en la serie
  const seriesTotal = state.monthSeries.reduce((a, d) => a + d.counter + d.taller, 0);
  const salesMonth = seriesTotal + salesToday;
  // Costo de ventas histórico estimado con margen promedio de la tienda (≈ 52 % del precio)
  const costMonth = seriesTotal * 0.52 + costToday;

  const purchasesMonth = state.purchases
    .filter((p) => ["aprobada", "enviada", "parcial", "recibida"].includes(p.status) && sameMonth(p.date, today))
    .reduce((a, p) => a + p.lines.reduce((x, l) => x + l.qty * l.price, 0), 0);

  // Gastos del mes que corresponden a Repuestos (los compartidos según su porcentaje)
  const expensesMonth = state.expenses
    .filter((e) => ["aprobado", "pagado"].includes(e.status) && sameMonth(e.date, today))
    .reduce((a, e) => a + (e.amount * e.share) / 100, 0);

  const profit = salesMonth - costMonth - expensesMonth;

  const lowStock = state.products.filter(isLow);
  const pendingApprovals = buildApprovals(state, productById).length;
  const openQuotes = state.sales.filter((s) => ["borrador", "enviada"].includes(s.status));
  const toVerify = state.sales.filter((s) => s.status === "aprobada" && hasUnverified(s));
  const toDeliver = state.sales.filter((s) => s.status === "aprobada" && payStage(s, lineTotals(s.lines, s.discount).total) === "pagada");
  const specialLate = state.specialOrders.filter((o) => o.status === "solicitado" && new Date(o.eta) < today);
  const stockValue = state.products.reduce((a, p) => a + (p.stock.A + p.stock.B) * p.cost, 0);

  return {
    salesToday,
    salesMonth,
    purchasesMonth,
    expensesMonth,
    profit,
    margin: salesMonth ? profit / salesMonth : 0,
    todayCount: todaySales.length,
    lowStock,
    pendingApprovals,
    openQuotes,
    toVerify,
    toDeliver,
    specialLate,
    stockValue,
    costMonth,
  };
}

export function buildApprovals(state, productById) {
  const items = [];
  for (const p of state.purchases.filter((x) => x.status === "pendiente"))
    items.push({ kind: "compra", id: p.id, title: `Orden de compra ${p.id}`, detail: p.reason, amount: p.lines.reduce((a, l) => a + l.qty * l.price, 0), by: p.requestedBy, date: p.date, ref: p });
  for (const e of state.expenses.filter((x) => x.status === "solicitado"))
    items.push({ kind: "gasto", id: e.id, title: e.concept, detail: `${e.category} · ${e.area}${e.area === "Compartido" ? ` (${e.share} % Repuestos)` : ""}`, amount: e.amount, by: e.requestedBy, date: e.date, ref: e });
  for (const s of (state.cashSessions || []).filter((x) => x.review?.status === "por_aprobar")) {
    const diff = Object.keys(s.expected).reduce((a, m) => a + (s.counted[m] - s.expected[m]), 0);
    items.push({ kind: "caja", id: s.id, title: `Diferencia de cierre · ${s.id}`, detail: `${diff < 0 ? "Faltante" : "Sobrante"} · ${s.note}`, amount: Math.abs(diff), by: s.closedBy, date: s.closedAt, ref: s });
  }
  for (const m of (state.cashMoves || []).filter((x) => x.type === "retiro" && x.status === "por_confirmar"))
    items.push({ kind: "deposito", id: m.id, title: `Depósito al banco · ${m.id}`, detail: [m.reason, m.ref].filter(Boolean).join(" · "), amount: m.amount, by: m.by, date: m.date, ref: m });
  for (const r of state.tallerRequests.filter((x) => x.status === "pendiente_aprobacion"))
    items.push({ kind: "taller", id: r.id, title: `${productById[r.productId]?.name} · ${r.order}`, detail: `${r.note} · acumulado de la orden ${money(r.orderCostBefore + r.qty * r.unitCost)}`, amount: r.qty * r.unitCost, by: r.mechanic, date: r.date, ref: r });
  const pendingAdj = state.adjustments.filter((x) => x.status === "pendiente");
  for (const a of pendingAdj.filter((x) => !x.countId))
    items.push({ kind: "ajuste", id: a.id, title: `Ajuste ${productById[a.productId]?.name}`, detail: a.reason, amount: Math.abs(a.counted - a.system) * (productById[a.productId]?.cost ?? 0), by: a.requestedBy, date: a.date, ref: a });
  // Los ajustes de un mismo conteo se deciden juntos
  for (const countId of [...new Set(pendingAdj.filter((x) => x.countId).map((x) => x.countId))]) {
    const adjs = pendingAdj.filter((x) => x.countId === countId);
    const count = state.counts?.find((c) => c.id === countId);
    const unknown = adjs.filter((a) => a.cause === "sin_identificar").length;
    items.push({
      kind: "conteo",
      id: countId,
      title: `Conteo ${countId}${count ? ` · estante ${count.shelf}` : ""}`,
      detail: `${adjs.length} ${adjs.length === 1 ? "diferencia" : "diferencias"}${unknown ? ` · ${unknown} sin identificar` : ""}: ${adjs
        .map((a) => `${productById[a.productId]?.name} ${a.counted - a.system > 0 ? "+" : ""}${a.counted - a.system}`)
        .join(", ")}`,
      amount: adjs.reduce((t, a) => t + Math.abs(a.counted - a.system) * (productById[a.productId]?.cost ?? 0), 0),
      by: adjs[0].requestedBy,
      date: adjs[0].date,
      ref: { adjs, count },
      flags: unknown ? [`${unknown} sin identificar`] : [],
    });
  }
  for (const o of state.specialOrders.filter((x) => x.status === "por_autorizar"))
    items.push({ kind: "pedido", id: o.id, title: `Anticipo menor al 50 % · ${o.id}`, detail: o.description, amount: o.deposit, by: "Mostrador", date: o.created, ref: o });
  for (const r of state.returns.filter((x) => x.credit?.status === "por_aprobar"))
    items.push({
      kind: "nota",
      id: r.id,
      title: `Nota de crédito · ${r.id} (${r.saleId})`,
      detail: `${r.qty} × ${productById[r.productId]?.name} · ${r.credit.reason}`,
      amount: creditAmount(r),
      by: r.credit.requestedBy,
      date: r.date,
      ref: r,
    });
  for (const s of state.sales.filter((x) => x.status === "precio_por_autorizar")) {
    const out = needsPriceApproval(s.lines, productById);
    const below = out.some((l) => priceCheck(l, productById[l.productId]).kind === "bajo_costo");
    items.push({
      kind: "precio",
      id: s.id,
      title: `${below ? "Venta bajo costo" : "Precio fuera de límite"} · ${s.id}`,
      detail: out
        .map((l) => {
          const p = productById[l.productId];
          return `${p?.name || l.name}: ${p ? `${money(p.price)} → ` : ""}${money(l.price)}${l.price < l.cost ? " (bajo costo)" : ""}`;
        })
        .join(" · "),
      amount: lineTotals(s.lines, s.discount).total,
      by: s.seller,
      date: s.date,
      ref: s,
    });
  }
  for (const p of state.products)
    p.compat.forEach((c, i) => {
      if (c.status === "pendiente")
        items.push({ kind: "compat", id: `${p.id}:${i}`, title: `${p.name} ${codeOf(p)} → ${c.make} ${c.model}`, detail: `${c.years} · ${c.engine} · ${c.source ? `Fuente: ${c.source}` : "Sin evidencia"}`, amount: null, by: c.by || "Ernesto Ríos", date: null, ref: { product: p, compat: c } });
    });
  return items;
}

// Configuración del taller (nombre, facturación, zonas, estantes, usuarios)
export const useShop = () => useDemo().state.settings;
