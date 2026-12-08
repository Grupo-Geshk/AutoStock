// Carga los datos del servidor y los deja en la misma forma que usa la demo, así las
// pantallas funcionan igual con datos reales. Los documentos usan su número (C-2300,
// OC-0001) como id, igual que en la demo; el id del servidor queda en `uid`.
import { api } from "@/lib/api";
import * as seed from "@/data/db";
import { DEFAULT_SETTINGS, withDefaults } from "@/lib/settings";
import { LOT_ORIGIN } from "@/store/DemoStore";

// ---- Traducciones de valores ------------------------------------------------------------------
export const up = (z) => (z ? String(z).toUpperCase() : z ?? null);
export const low = (z) => (z ? String(z).toLowerCase() : z);
export const METHOD = { efectivo: "Efectivo", tarjeta: "Tarjeta", yappy: "Yappy", transferencia: "Transferencia" };
const AREA = { repuestos: "Repuestos", taller: "Taller", compartido: "Compartido" };
// Causas de conteo: la demo dice "perdida" y "error_anterior"; el servidor, "robo" y "error_registro"
const CAUSE_IN = { robo: "perdida", error_registro: "error_anterior" };
export const CAUSE_OUT = { perdida: "robo", error_anterior: "error_registro" };
export const causeIn = (c) => (c ? CAUSE_IN[c] ?? c : c);
const CODE_KIND = { oem_principal: "OEM principal", oem_adicional: "OEM adicional", alterno: "Alterno", proveedor: "Proveedor" };
const byMethod = (d) => (d ? Object.fromEntries(Object.entries(d).map(([k, v]) => [METHOD[k] ?? k, +v])) : d);

// Ids que la pantalla inventó al crear (c12, p17…) → id del servidor, y al revés
const ALIAS_KEY = "autostock-alias";
let aliases = (() => {
  try {
    return JSON.parse(sessionStorage.getItem(ALIAS_KEY)) || {};
  } catch {
    return {};
  }
})();
export function addAlias(tempId, realId) {
  if (!tempId || !realId || tempId === realId) return;
  aliases = { ...aliases, [tempId]: realId };
  try {
    sessionStorage.setItem(ALIAS_KEY, JSON.stringify(aliases));
  } catch {
    /* sin almacenamiento */
  }
}
export const realIdOf = (id) => aliases[id] ?? id;
const shownId = (realId) => Object.keys(aliases).find((k) => aliases[k] === realId) ?? realId;

// Venta sin cliente = consumidor final. No existe en el servidor (se envía vacío)
export const GENERIC_ID = "cf";
const GENERIC_CLIENT = {
  id: GENERIC_ID,
  name: "Consumidor final",
  kind: "natural",
  generic: true,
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
  origin: "manual",
};

// ---- Carga ------------------------------------------------------------------------------------
const safe = (p, fallback) => p.catch(() => fallback);

async function allClients() {
  const out = [];
  for (let skip = 0; ; skip += 100) {
    const page = await api.get(`/clients?skip=${skip}&take=100`);
    out.push(...page.items);
    if (out.length >= page.total || !page.items.length) return out;
  }
}

export async function fetchAll() {
  const [settings, categories, saleUnits, products, stock, sales, specials, suppliers, purchases, sessions, expenses, requests, movements, adjustments, counts, returns, claims, lost, approvals, users, access, dash, clients] =
    await Promise.all([
      api.get("/settings"),
      api.get("/catalog/categories"),
      safe(api.get("/catalog/sale-units"), []),
      api.get("/catalog/products/full"),
      api.get("/inventory/stock"),
      safe(api.get("/sales/full?days=365"), []),
      safe(api.get("/special-orders"), []),
      safe(api.get("/purchasing/suppliers"), []),
      safe(api.get("/purchasing/orders"), []),
      safe(api.get("/cash/sessions?take=60"), []),
      safe(api.get("/cash/expenses"), []),
      safe(api.get("/workshop/requests"), []),
      safe(api.get("/inventory/movements?take=200"), { items: [] }),
      safe(api.get("/inventory/adjustments"), []),
      safe(api.get("/counts"), []),
      safe(api.get("/returns"), []),
      safe(api.get("/returns/claims"), []),
      safe(api.get("/catalog/lost-demand"), []),
      safe(api.get("/approvals"), []),
      safe(api.get("/users"), []),
      safe(api.get("/users/access-log?take=100"), []),
      safe(api.get("/dashboard"), null),
      safe(allClients(), []),
    ]);
  return { settings, categories, saleUnits, products, stock, sales, specials, suppliers, purchases, sessions, expenses, requests, movements: movements.items ?? movements, adjustments, counts, returns, claims, lost, approvals, users, access, dash, clients };
}

// Estado vacío (sin sesión): lo justo para que el inicio de sesión muestre el nombre del local
export const emptyState = () => ({
  settings: withDefaults({ ...DEFAULT_SETTINGS, users: [] }),
  catalog: { ...seed.CATALOG, categories: [] },
  products: [],
  suppliers: [],
  clients: [GENERIC_CLIENT],
  autoclientClients: [],
  sales: [],
  specialOrders: [],
  purchases: [],
  expenses: [],
  tallerRequests: [],
  movements: [],
  adjustments: [],
  decisions: [],
  accessLog: [],
  counts: [],
  returns: [],
  supplierClaims: [],
  lostDemand: [],
  monthSeries: [],
  cashSessions: [],
  cashMoves: [],
  statusLog: [],
  apiApprovals: [],
});

// ---- Traducción a la forma de la demo -----------------------------------------------------------
const fieldIn = ({ required, units, unitMm, unitIn, options, placeholder, ...f }) => ({
  ...f,
  req: required,
  ...(placeholder ? { placeholder } : {}),
  ...(units?.length ? { units } : {}),
  ...(unitMm ? { unitMm } : {}),
  ...(unitIn ? { unitIn } : {}),
  ...(options?.length ? { options } : {}),
});

function mapSettings(raw) {
  const { business: b, billing: bi, rules, zones, shelves } = raw.settings;
  const users = raw.users.map((u) => ({
    id: u.id,
    uid: u.id,
    name: u.fullName,
    role: u.role,
    title: u.title || "",
    email: u.email,
    phone: u.phone || "",
    active: u.isActive,
    hasPassword: u.hasPassword,
    lastSeen: u.lastLoginAt ? Math.floor((Date.now() - new Date(u.lastLoginAt)) / 864e5) : null,
  }));
  return withDefaults({
    ...DEFAULT_SETTINGS,
    shop: { ...DEFAULT_SETTINGS.shop, ...b },
    billing: {
      ...DEFAULT_SETTINGS.billing,
      ruc: bi.ruc,
      dv: bi.dv,
      taxpayer: bi.taxpayer,
      itbmsRegistered: bi.itbmsRegistered,
      itbms: +(bi.itbmsRate * 100).toFixed(2),
      pac: bi.pacProvider || "",
      branch: bi.branch,
      point: bi.point,
      invoiceSeries: bi.invoiceSeries,
      quoteDays: rules.quoteValidDays,
      paymentTerms: bi.paymentTerms,
      footer: bi.footer,
      currency: bi.currency,
    },
    zones: Object.fromEntries(zones.map((z) => [up(z.code), { name: z.name, hint: z.hint }])),
    shelves: Object.fromEntries(shelves.filter((s) => s.name).map((s) => [s.code, s.name])),
    users,
  });
}

export function mapState(raw) {
  const catName = Object.fromEntries(raw.categories.map((c) => [c.id, c]));
  const supplierIds = new Set(raw.suppliers.map((s) => s.id));
  const poNumber = Object.fromEntries(raw.purchases.map((p) => [p.id, p.number]));
  const stockBy = Object.fromEntries(raw.stock.map((s) => [s.productId, s]));
  const productIdOf = (id) => (id ? shownId(id) : id);
  const clientIdOf = (id) => (id ? shownId(id) : id);

  // Vendidas en 30 días (para sugerencias de compra y rotación)
  const since = Date.now() - 30 * 864e5;
  const sold30 = {};
  for (const s of raw.sales)
    if (s.status === "facturada" && new Date(s.deliveredAt || s.createdAt) >= since)
      for (const l of s.lines) if (l.productId) sold30[l.productId] = (sold30[l.productId] || 0) + +l.qty;

  const products = raw.products.map((p) => {
    const st = stockBy[p.id];
    const cat = catName[p.categoryId];
    const sub = cat?.subs.find((x) => x.id === p.subcategoryId);
    const codes = p.codes || [];
    const lots = (st?.lots || []).map((l) => {
      const units = (st.units || [])
        .filter((u) => u.lot === l.number)
        .map((u) => ({
          id: u.code,
          uid: u.id,
          n: +u.code.split("-").pop(),
          place: u.location,
          zone: up(u.zone),
          status: up(u.zone) === "C" ? "cuarentena" : "bodega",
          pack: u.pack,
          ...(u.serial ? { serial: u.serial } : {}),
          ...(u.claimReason ? { claim: { reason: u.claimReason } } : {}),
          ...(u.outRef ? { outRef: u.outRef } : {}),
          // La historia completa se pide al abrir la unidad; aquí basta con su llegada
          events: [{ at: l.receivedAt, type: l.origin === "compra" ? "Entrada" : LOT_ORIGIN[l.origin] || "Entrada", ref: (l.purchaseOrderId && poNumber[l.purchaseOrderId]) || l.sourceRef || null, by: l.receivedBy, to: u.location }],
        }));
      return {
        id: l.number,
        uid: l.id,
        origin: l.origin,
        poId: l.purchaseOrderId ? poNumber[l.purchaseOrderId] : undefined,
        supplierId: l.supplierId ?? null,
        ref: l.sourceRef,
        date: l.receivedAt,
        by: l.receivedBy,
        unitCost: +(l.unitCost ?? p.cost ?? 0),
        qtyIn: +l.qtyIn,
        ...(l.deliveredBy ? { deliveredBy: l.deliveredBy } : {}),
        ...(l.supplierInvoice ? { invoice: l.supplierInvoice } : {}),
        ...(l.packSize ? { pack: { size: l.packSize } } : {}),
        places: l.places.map((x) => ({ code: x.code, zone: up(x.zone), qty: +x.qty })),
        units,
      };
    });
    return {
      id: productIdOf(p.id),
      uid: p.id,
      sku: p.key,
      family: p.familyCode,
      name: p.name,
      brand: p.brand || "",
      brandPending: p.brandPending,
      catId: p.categoryId,
      subId: p.subcategoryId,
      category: cat?.name || p.categoryId,
      subcategory: sub?.name,
      unit: p.saleUnit,
      unitSystem: p.unitSystem,
      barcode: p.barcode || "",
      cost: +(p.cost ?? 0),
      price: +p.price,
      min: +p.minQty,
      status: p.status,
      special: p.isSpecial,
      oemPending: p.oemPending,
      note: p.note || "",
      location: p.location || "Por asignar",
      lastCount: p.lastCountAt,
      specs: p.specs || {},
      oem: codes.filter((c) => c.kind === "oem_principal" || c.kind === "oem_adicional").sort((a, b) => (a.kind === "oem_principal" ? -1 : b.kind === "oem_principal" ? 1 : 0)).map((c) => c.code),
      alt: codes.filter((c) => c.kind === "alterno").map((c) => c.code),
      altCodes: codes.filter((c) => c.kind === "proveedor").map((c) => ({ code: c.code, supplierId: c.supplierId ?? null, uid: c.id })),
      refs: codes
        .filter((c) => c.kind !== "proveedor")
        .map((c) => ({ code: c.code, kind: CODE_KIND[c.kind], maker: c.maker ?? null, relation: c.relation, source: c.source, by: c.by, date: c.createdAt, status: c.status, note: c.note, uid: c.id })),
      compat: (p.compatibilities || []).map((c) => ({
        make: c.make,
        model: c.model,
        years: c.years || "",
        engine: c.engine || "",
        position: c.position,
        source: c.source,
        evidence: c.evidence,
        status: c.status,
        by: c.proposedBy,
        uid: c.id,
      })),
      suppliers: (p.suppliers || []).filter((s) => supplierIds.has(s)),
      stock: { A: +(st?.a ?? 0), B: +(st?.b ?? 0), C: +(st?.c ?? 0) },
      reserved: +(st?.reservedSales ?? 0),
      reservedTaller: +(st?.reservedWorkshop ?? 0),
      lots,
      sold30: sold30[p.id] || 0,
    };
  });

  const sales = raw.sales.map((s) => {
    const sendsOf = (kind) => (s.sends || []).filter((x) => x.kind === kind).map((x) => ({ channel: x.channel, to: x.to, by: x.by, at: x.at, pdf: true, link: true }));
    const token = s.shareUrl ? s.shareUrl.split("/").pop() : null;
    return {
      id: s.saleNumber || s.quoteNumber,
      uid: s.id,
      ...(s.saleNumber ? { quoteId: s.quoteNumber } : {}),
      date: s.deliveredAt || s.createdAt,
      created: s.createdAt,
      status: s.status,
      clientId: clientIdOf(s.clientId) ?? GENERIC_ID,
      seller: s.seller,
      origin: s.origin,
      vehicle: s.vehicle || "",
      lines: s.lines.map((l) =>
        l.productId
          ? { productId: productIdOf(l.productId), qty: +l.qty, price: +l.price, cost: +(l.cost ?? 0), lineNo: l.lineNo, name: l.description }
          : { productId: null, key: `ext-${l.lineNo}`, external: true, name: l.description, ref: l.externalRef, supplier: l.externalSupplier, qty: +l.qty, price: +l.price, cost: +(l.cost ?? 0), lineNo: l.lineNo },
      ),
      discount: s.discountMode ? { mode: s.discountMode, value: +s.discountValue, reason: s.discountReason || "" } : 0,
      payments: (s.payments || []).filter((p) => !p.rejected).map((p) => ({ method: METHOD[p.method] ?? p.method, amount: +p.amount, reference: p.reference, verified: p.verified, at: p.at, by: p.by, uid: p.id })),
      sentAt: s.sentAt,
      validUntil: s.validUntil,
      approvedAt: s.approvedAt,
      approvedBy: s.approvedBy,
      reservedUntil: s.reservedUntil,
      ...(s.priceAuthorizedBy ? { authorizedBy: s.priceAuthorizedBy } : {}),
      ...(s.rejectReason ? { rejected: { reason: s.rejectReason, note: s.rejectNote || "", by: "", at: s.createdAt } } : {}),
      deliveredBy: s.deliveredBy,
      note: s.note,
      ...(token ? { share: { token, url: s.shareUrl, sends: sendsOf("cotizacion"), views: Array(s.views || 0).fill(s.createdAt) } } : {}),
      ...(s.invoice ? { invoice: { number: s.invoice.number, token: s.invoice.token, url: s.invoice.url, issuedAt: s.invoice.issuedAt, fiscal: s.invoice.fiscalStatus, cufe: s.invoice.cufe, sends: sendsOf("factura"), views: [] } } : {}),
    };
  });
  const saleNumber = Object.fromEntries(raw.sales.map((s) => [s.id, s.saleNumber || s.quoteNumber]));

  const sessions = raw.sessions.slice().sort((a, b) => a.openedAt.localeCompare(b.openedAt));
  const cashSessions = sessions.map((s) => ({
    id: s.number,
    uid: s.id,
    date: s.openedAt,
    openedBy: s.openedBy,
    opening: { total: +s.openingTotal, expectedFrom: s.openingExpectedFrom ?? null, note: s.openingNote || "" },
    status: s.status,
    ...(s.closedAt ? { closedAt: s.closedAt, closedBy: s.closedBy } : {}),
    expected: byMethod(s.expected),
    ...(s.counted ? { counted: byMethod(s.counted) } : {}),
    note: s.closeNote || "",
    left: s.leftInDrawer,
    deposit: s.deposit,
    review: s.review ? { status: s.review, by: s.reviewedBy, note: s.reviewNote } : null,
    ledger: s.ledger,
    overCap: s.overCap,
  }));
  const cashMoves = sessions.flatMap((s) =>
    (s.moves || []).map((m) => ({ id: m.number, uid: m.id, sessionId: s.number, date: m.at, type: m.type, method: METHOD[m.method] ?? m.method, amount: +m.amount, area: "Repuestos", reason: m.reason, ref: m.ref || "", by: m.by, status: m.status })),
  );

  const returnNumber = Object.fromEntries(raw.returns.map((r) => [r.id, r.number]));
  const claimNumber = Object.fromEntries(raw.claims.map((c) => [c.id, c.number]));

  const today = new Date();
  const monthSeries = (raw.dash?.last30 || [])
    .map((d) => ({ date: `${d.day}T17:00:00.000Z`, day: +d.day.slice(8, 10), at: new Date(`${d.day}T12:00:00`), counter: +d.total, taller: 0, count: d.count }))
    .filter((d) => d.at.getMonth() === today.getMonth() && d.at.getFullYear() === today.getFullYear() && d.at.toDateString() !== today.toDateString())
    .map(({ at: _at, ...d }) => d);

  return {
    settings: mapSettings(raw),
    // Reglas del local tal como las guarda el servidor (límites de precio, caja, vigencias)
    apiRules: raw.settings.rules,
    catalog: {
      ...seed.CATALOG,
      saleUnits: raw.saleUnits.length ? raw.saleUnits.map((u) => u.name) : seed.CATALOG.saleUnits,
      categories: raw.categories.map((c) => ({
        id: c.id,
        name: c.name,
        examples: c.examples || "",
        sort: c.sort,
        shelves: c.shelves || [],
        fields: (c.fields || []).map(fieldIn),
        subs: (c.subs || []).map((s) => ({ id: s.id, name: s.name, shelves: s.shelves || [], fields: (s.fields || []).map(fieldIn) })),
      })),
    },
    products,
    suppliers: raw.suppliers.map((s) => ({ id: s.id, uid: s.id, code: s.code, name: s.name, contact: s.contact || "", phone: s.phone || "", email: s.email || "", city: s.city || "", leadDays: s.leadDays, terms: s.terms || "", categories: s.categories || [], rating: +s.rating, active: s.isActive })),
    clients: [GENERIC_CLIENT, ...raw.clients.map((c) => ({
      id: clientIdOf(c.id),
      uid: c.id,
      code: c.code,
      name: c.name,
      kind: c.kind,
      tradeName: c.tradeName || "",
      docType: c.docType || "",
      doc: c.doc || "",
      dv: c.dv || "",
      receiver: c.receiver || "consumidor_final",
      phones: c.phones || [],
      email: c.email || "",
      address: { province: c.address?.province || "", district: c.address?.district || "", corregimiento: c.address?.corregimiento || "", line: c.address?.line || "" },
      contact: { name: c.contactName || "", role: "" },
      contactPhone: c.contactPhone || "",
      channel: c.channel || "whatsapp",
      optIn: c.optIn,
      terms: { mode: "contado" },
      notes: c.notes || "",
      vehicles: c.vehicles || [],
      since: c.since,
      origin: c.origin,
      ...(c.autoclientId ? { acId: c.autoclientId } : {}),
      generic: c.isGeneric,
    }))],
    autoclientClients: [],
    sales,
    specialOrders: raw.specials.map((o) => ({
      id: o.number,
      uid: o.id,
      clientId: clientIdOf(o.clientId) ?? null,
      description: o.description,
      supplierId: o.supplierId ?? null,
      price: +o.price,
      deposit: +o.deposit,
      balance: +o.balance,
      status: o.status,
      created: o.createdAt,
      eta: o.eta,
      notes: o.notes || "",
      notifiedAt: o.notifiedAt,
      payments: (o.payments || []).map((p) => ({ ...p, method: METHOD[p.method] ?? p.method })),
    })),
    purchases: raw.purchases.map((p) => ({
      id: p.number,
      uid: p.id,
      supplierId: p.supplierId,
      date: p.createdAt,
      status: p.status,
      lines: p.lines.map((l) => ({ productId: productIdOf(l.productId), qty: +l.qty, price: +(l.price ?? 0), ...(l.packSize ? { pack: { count: +l.qty / l.packSize, size: l.packSize } } : {}) })),
      received: Object.fromEntries(p.lines.filter((l) => +l.received > 0).map((l) => [productIdOf(l.productId), +l.received])),
      requestedBy: p.requestedBy,
      reason: p.reason || "",
      approvedBy: p.decidedBy,
      decisionNote: p.decisionNote,
      sentAt: p.sentAt,
    })),
    expenses: raw.expenses.map((e) => ({
      id: e.number,
      uid: e.id,
      date: e.requestedAt,
      concept: e.concept,
      category: e.category,
      area: AREA[e.area] ?? e.area,
      share: +e.sharePct,
      amount: +e.amount,
      status: e.status,
      requestedBy: e.requestedBy,
      decidedBy: e.decidedBy,
      decisionNote: e.decisionNote,
      ...(e.paidAt ? { paidAt: e.paidAt } : {}),
    })),
    tallerRequests: raw.requests.map((r) => ({
      id: r.number,
      uid: r.id,
      order: r.workOrder,
      vehicle: r.vehicle || "",
      mechanic: r.mechanic,
      productId: productIdOf(r.productId),
      qty: +r.qty,
      unitCost: +(r.unitCost ?? 0),
      orderCostBefore: +(r.orderCostBefore ?? 0),
      status: r.status,
      date: r.createdAt,
      note: r.note || "",
      decidedBy: r.decidedBy,
      decisionNote: r.decisionNote,
    })),
    movements: raw.movements.map((m) => ({
      id: m.number,
      date: m.at,
      type: m.type,
      productId: productIdOf(m.productId),
      qty: +m.qty,
      from: up(m.from),
      to: up(m.to),
      ref: m.ref,
      ...(m.note ? { note: m.note } : {}),
      user: m.by,
      ...(m.units?.length ? { unitIds: m.units } : {}),
      ...(m.flag ? { flag: true } : {}),
    })),
    adjustments: raw.adjustments.map((a) => ({
      id: a.number,
      uid: a.id,
      date: a.requestedAt,
      productId: productIdOf(a.productId),
      zone: up(a.zone),
      code: a.code,
      system: +a.system,
      counted: +a.counted,
      reason: a.reason,
      status: a.status,
      requestedBy: a.requestedBy,
      decidedBy: a.decidedBy,
      decisionNote: a.decisionNote,
      ...(a.countRef ? { countId: a.countRef } : {}),
      ...(a.cause ? { cause: causeIn(a.cause) } : {}),
    })),
    decisions: raw.approvals
      .filter((a) => a.status !== "pendiente")
      .map((a) => ({ id: a.id, kind: a.kind, refId: a.subjectRef, title: a.title, amount: a.amount ?? null, approve: a.status === "aprobada", by: a.decidedBy, note: a.note || "", at: a.decidedAt })),
    apiApprovals: raw.approvals,
    accessLog: raw.access.map((x) => ({ id: x.id, at: x.at, by: x.by, userName: x.target, type: x.action, detail: x.detail || "" })),
    counts: raw.counts.map((c) => ({
      id: c.number,
      uid: c.id,
      shelf: c.shelf,
      zone: up(c.zone),
      blind: c.blind,
      by: c.startedBy,
      startedAt: c.startedAt,
      ...(c.closedAt ? { closedAt: c.closedAt } : {}),
      status: c.status,
      lines: c.lines.map((l) => ({
        index: l.index,
        productId: productIdOf(l.productId),
        code: l.code,
        zone: up(l.zone),
        system: l.system == null ? null : +l.system,
        counted: l.counted == null ? null : +l.counted,
        recount: l.recount == null ? null : +l.recount,
        ...(l.extra ? { extra: true } : {}),
        ...(l.diff != null ? { diff: +l.diff, final: (l.recount ?? l.counted) == null ? null : +(l.recount ?? l.counted) } : {}),
        ...(l.cause ? { cause: causeIn(l.cause) } : {}),
      })),
      ...(c.summary ? { summary: c.summary } : {}),
    })),
    returns: raw.returns.map((r) => ({
      id: r.number,
      uid: r.id,
      date: r.receivedAt,
      saleId: r.saleRef,
      clientId: clientIdOf(r.clientId) ?? null,
      productId: productIdOf(r.productId),
      qty: +r.qty,
      price: +r.price,
      kind: r.kind,
      reason: r.reason,
      status: r.status,
      by: r.receivedBy,
      direction: "cliente",
      ...(r.unitCodes?.length ? { unitIds: r.unitCodes } : {}),
      ...(r.resolution ? { client: { how: r.resolution, note: r.resolutionNote } } : {}),
      ...(r.outcome ? { verification: { cause: r.cause, works: r.works, outcome: r.outcome, note: r.verificationNote, by: r.verifiedBy } } : {}),
      ...(r.claimId ? { claimId: claimNumber[r.claimId] } : {}),
      ...(r.credit ? { credit: { status: r.credit.status, reason: r.credit.reason, requestedBy: r.credit.requestedBy, by: r.credit.decidedBy, refundedAt: r.credit.refundedAt, amount: +r.credit.amount, number: r.credit.number, uid: r.credit.id } } : {}),
    })),
    supplierClaims: raw.claims.map((c) => ({
      id: c.number,
      uid: c.id,
      returnId: c.returnId ? returnNumber[c.returnId] : undefined,
      productId: productIdOf(c.productId),
      qty: +c.qty,
      unitIds: c.unitCodes || [],
      supplierId: c.supplierId ?? null,
      reason: c.reason,
      status: c.status,
      date: c.createdAt,
      sentAt: c.sentAt,
      answeredAt: c.answeredAt,
      answerNote: c.answerNote,
    })),
    lostDemand: raw.lost.map((d) => ({ id: d.id, q: d.query, times: d.times, date: d.lastAt, by: d.lastBy })),
    monthSeries,
    cashSessions,
    cashMoves,
    statusLog: [],
    saleNumber,
  };
}
