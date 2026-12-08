// Cada acción de las pantallas (las mismas de la demo) convertida en su llamada al servidor.
// Las reglas las aplica el servidor; si algo no procede, su mensaje se muestra tal cual.
import { api, ApiError } from "@/lib/api";
import { defaultCodeFor } from "@/store/DemoStore";
import { addAlias, realIdOf, low, CAUSE_OUT } from "@/store/apiMap";

const fail = (msg) => {
  throw new ApiError(400, "accion", msg);
};

// id que usa la pantalla → id del servidor
function find(state, list, id) {
  const real = realIdOf(id);
  const hit = state[list].find((x) => x.id === id || x.uid === real || x.id === real);
  return hit;
}
const uidOf = (state, list, id) => {
  if (id == null || id === "") return null;
  const hit = find(state, list, id);
  const real = hit?.uid ?? realIdOf(id);
  // Un id que no es del servidor (c1 de la demo, o algo ya borrado) se manda vacío
  return GUID.test(real) ? real : null;
};
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const P = (state, id) => uidOf(state, "products", id);
const productOf = (state, id) => find(state, "products", id) || fail("No encontramos esa pieza.");

// Tomas elegidas (grupo, ubicación, unidades) en la forma del servidor
function picksOut(state, productId, picks) {
  if (!picks?.length) return null;
  const p = productOf(state, productId);
  return picks.map((k) => ({ lotId: p.lots.find((l) => l.id === k.lotId)?.uid ?? k.lotId, code: k.code, qty: k.qty, units: k.units?.length ? k.units : null }));
}

const productInput = (state, p) => ({
  name: p.name,
  brand: p.brand || null,
  brandPending: !!p.brandPending,
  categoryId: p.catId,
  subcategoryId: p.subId || null,
  saleUnit: p.unit || "Unidad",
  unitSystem: p.unitSystem || null,
  barcode: p.barcode || null,
  cost: p.cost === "" || p.cost == null ? null : +p.cost,
  price: p.price === "" || p.price == null ? null : +p.price,
  minQty: +(p.min ?? 0),
  isSpecial: !!p.special,
  oemPending: !!p.oemPending,
  note: p.note || null,
  location: p.location && p.location !== "Por asignar" ? p.location : null,
  specs: p.specs || {},
  oem: (p.oem || []).filter(Boolean),
  alt: (p.alt || []).filter(Boolean),
  familyCode: p.family || null,
});

const clientInput = (c) => ({
  kind: c.kind || "natural",
  name: c.name,
  tradeName: c.tradeName || null,
  docType: c.docType || null,
  doc: c.doc || null,
  dv: c.dv || null,
  receiver: c.receiver || null,
  phones: (c.phones || []).filter(Boolean),
  email: c.email || null,
  address: c.address || null,
  contactName: c.contact?.name || null,
  contactPhone: c.contactPhone || null,
  channel: c.channel || null,
  optIn: !!c.optIn,
  notes: c.notes || null,
  vehicles: c.vehicles || [],
});

const businessOut = (shop) => {
  const { tradeName, shortName, legalName, activity, phone, whatsapp, email, address, district, province, hours, supportAccessEnabled } = shop;
  return { tradeName, shortName, legalName, activity, phone, whatsapp, email, address, district, province, hours, supportAccessEnabled: supportAccessEnabled ?? true };
};
const billingOut = (b) => ({
  ruc: b.ruc,
  dv: b.dv,
  taxpayer: b.taxpayer,
  itbmsRegistered: b.itbmsRegistered,
  itbmsRate: +b.itbms / 100,
  pacProvider: b.pac || null,
  branch: b.branch,
  point: b.point,
  invoiceSeries: b.invoiceSeries,
  paymentTerms: b.paymentTerms,
  footer: b.footer,
  currency: b.currency,
});
const fieldOut = ({ key, label, type, req, placeholder, units, unitMm, unitIn, options }) => ({
  key,
  label,
  type: type || "text",
  required: !!req,
  placeholder: placeholder || null,
  units: units || null,
  unitMm: unitMm || null,
  unitIn: unitIn || null,
  options: options || [],
});

// Busca en Aprobaciones la solicitud del servidor que corresponde a lo que decide la pantalla
function approvalFor(state, kind, id) {
  const pend = state.apiApprovals.filter((a) => a.status === "pendiente" && a.kind === kind);
  if (kind === "compat") {
    const [pid, idx] = String(id).split(":");
    const c = productOf(state, pid).compat[+idx];
    return pend.find((a) => a.subjectId === c?.uid);
  }
  if (kind === "nota") {
    const r = find(state, "returns", id);
    return pend.find((a) => a.subjectId === r?.credit?.uid || a.subjectRef === r?.credit?.number || a.subjectRef === id || a.title.includes(id));
  }
  const list = { compra: "purchases", gasto: "expenses", caja: "cashSessions", deposito: "cashMoves", taller: "tallerRequests", ajuste: "adjustments", conteo: "counts", pedido: "specialOrders", precio: "sales" }[kind];
  const ent = list && find(state, list, id);
  return pend.find((a) => a.subjectId === ent?.uid || a.subjectRef === id || a.title.includes(id));
}

export async function runAction(action, state) {
  const a = action;
  switch (a.type) {
    // ---- Solo de la demo -------------------------------------------------------------------
    case "reset":
    case "settings/reset":
    case "settings/users":
    case "users/login":
    case "expireQuotes":
    case "viewQuote":
    case "viewInvoice":
      return;
    case "reserve":
      return fail("Con el sistema conectado las reservas salen de las cotizaciones aprobadas y del Taller.");

    // ---- Bodega ------------------------------------------------------------------------------
    case "transfer": {
      const p = productOf(state, a.productId);
      const to = a.code?.startsWith(a.to) ? a.code : defaultCodeFor(p, a.to);
      return api.post("/inventory/transfer", { productId: p.uid, qty: a.qty, from: low(a.from), to, note: a.note || a.ref || null, picks: picksOut(state, a.productId, a.picks) });
    }
    case "unitQuarantine":
      return api.post(`/inventory/units/${a.unitId}/quarantine`, { reason: a.reason || "Revisión" });
    case "unitRelease":
      return api.post(`/inventory/units/${a.unitId}/release`, { to: a.code || null, note: a.note || null });
    case "unitClaim":
      if (a.fromReturn) return;
      return api.post(`/inventory/units/${a.unitId}/claim`, { reason: a.reason });
    case "unitPack":
      return api.put(`/inventory/units/${a.unitId}/pack`, { pack: a.pack });
    case "unitSerial":
      return api.put(`/inventory/units/${a.unitId}/serial`, { serial: a.serial?.trim() || null });
    case "requestAdjustment": {
      const j = a.adj;
      return api.post("/inventory/adjustments", { productId: P(state, j.productId), zone: low(j.zone), code: j.code || null, counted: j.counted, reason: j.reason, cause: j.cause ? CAUSE_OUT[j.cause] ?? j.cause : null });
    }
    case "receivePO": {
      const po = find(state, "purchases", a.id) || fail("No encontramos esa orden.");
      return api.post(`/purchasing/orders/${po.uid}/receive`, {
        lines: a.lines
          .filter((l) => l.qty > 0 || l.damaged > 0)
          .map((l) => {
            const p = productOf(state, l.productId);
            const zone = l.zone || a.zone || "A";
            return { productId: p.uid, qty: +l.qty || 0, damaged: +l.damaged || 0, location: l.code?.startsWith(zone) ? l.code : defaultCodeFor(p, zone) };
          }),
        deliveredBy: a.delivery?.by || null,
        supplierInvoice: a.delivery?.invoice || null,
      });
    }

    // ---- Conteos -----------------------------------------------------------------------------
    case "startCount":
      return api.post("/counts", { shelf: a.shelf, blind: !!a.blind });
    case "setCountLine": {
      const c = find(state, "counts", a.id) || fail("No encontramos ese conteo.");
      const line = { ...c.lines[a.index], ...a.patch };
      return api.put(`/counts/${c.uid}/lines/${line.index ?? a.index}`, { counted: line.counted, recount: line.recount });
    }
    case "addCountLine": {
      const c = find(state, "counts", a.id) || fail("No encontramos ese conteo.");
      return api.post(`/counts/${c.uid}/lines`, { productId: P(state, a.productId), counted: a.counted ?? null });
    }
    case "cancelCount": {
      const c = find(state, "counts", a.id) || fail("No encontramos ese conteo.");
      return api.post(`/counts/${c.uid}/cancel`);
    }
    case "closeCount": {
      const c = find(state, "counts", a.id) || fail("No encontramos ese conteo.");
      const resolutions = Object.entries(a.resolutions || {}).map(([i, r]) => ({
        index: c.lines[+i]?.index ?? +i,
        cause: CAUSE_OUT[r.cause] ?? r.cause ?? "sin_identificar",
        note: r.note || null,
        purchaseOrderId: r.poId ? uidOf(state, "purchases", r.poId) : null,
      }));
      return api.post(`/counts/${c.uid}/close`, { resolutions });
    }

    // ---- Ventas ------------------------------------------------------------------------------
    case "saveQuote": {
      const q = a.quote;
      return api.post("/sales", {
        clientId: uidOf(state, "clients", q.clientId),
        vehicle: q.vehicle || null,
        origin: q.origin || "Mostrador",
        lines: q.lines.map((l) =>
          l.productId
            ? { productId: P(state, l.productId), qty: +l.qty, price: +l.price }
            : { productId: null, qty: +l.qty, price: +l.price, description: l.name, externalRef: l.ref || null, externalSupplier: l.supplier || null, externalCost: +l.cost || 0 },
        ),
        discount: q.discount && +q.discount.value > 0 ? { mode: q.discount.mode, value: +q.discount.value, reason: q.discount.reason || null } : null,
      });
    }
    case "sendQuote":
    case "sendInvoice": {
      const s = find(state, "sales", a.saleId) || fail("No encontramos esa venta.");
      return api.post(`/sales/${s.uid}/${a.type === "sendQuote" ? "send" : "invoice/send"}`, { channel: a.channel, to: a.to });
    }
    case "approveQuote":
    case "verifyPayments":
    case "rejectPayment": {
      const s = find(state, "sales", a.saleId) || fail("No encontramos esa venta.");
      return api.post(`/sales/${s.uid}/${{ approveQuote: "approve", verifyPayments: "payments/verify", rejectPayment: "payments/reject" }[a.type]}`);
    }
    case "rejectQuote": {
      const s = find(state, "sales", a.saleId) || fail("No encontramos esa venta.");
      return api.post(`/sales/${s.uid}/reject`, { reason: a.reason || "otro", note: a.note || null });
    }
    case "charge": {
      const s = find(state, "sales", a.saleId) || fail("No encontramos esa venta.");
      return api.post(`/sales/${s.uid}/charge`, { payments: a.payments.map((p) => ({ method: low(p.method), amount: +p.amount, reference: p.reference || p.ref || null })) });
    }
    case "deliver": {
      const s = find(state, "sales", a.saleId) || fail("No encontramos esa venta.");
      const picks = a.picks
        ? Object.fromEntries(
            Object.entries(a.picks)
              .filter(([i]) => s.lines[+i]?.productId)
              .map(([i, ks]) => [s.lines[+i].lineNo, picksOut(state, s.lines[+i].productId, ks)]),
          )
        : null;
      return api.post(`/sales/${s.uid}/deliver`, { picks });
    }

    // ---- Pedidos especiales ------------------------------------------------------------------
    case "addSpecialOrder": {
      const o = a.order;
      return api.post("/special-orders", {
        clientId: uidOf(state, "clients", o.clientId),
        description: o.description,
        supplierId: uidOf(state, "suppliers", o.supplierId),
        price: +o.price,
        eta: o.eta || null,
        notes: o.notes || null,
        deposit: +o.deposit > 0 ? { method: low(o.method || "Efectivo"), amount: +o.deposit, reference: o.reference || null } : null,
      });
    }
    case "notifySpecialOrder":
    case "advanceSpecialOrder": {
      const o = find(state, "specialOrders", a.id) || fail("No encontramos ese pedido.");
      // Entregar cobra el saldo que falte (como en la demo)
      if (a.type === "advanceSpecialOrder" && o.status === "recibido" && o.balance > 0.004)
        await api.post(`/special-orders/${o.uid}/payments`, { method: low(a.method || "Efectivo"), amount: o.balance, reference: null });
      return api.post(`/special-orders/${o.uid}/${a.type === "notifySpecialOrder" ? "notify" : "advance"}`);
    }

    // ---- Compras y proveedores ---------------------------------------------------------------
    case "addPurchase": {
      const p = a.purchase;
      return api.post("/purchasing/orders", {
        supplierId: uidOf(state, "suppliers", p.supplierId),
        reason: p.reason || null,
        lines: p.lines.map((l) => ({ productId: P(state, l.productId), qty: +l.qty, price: +l.price || 0, packSize: l.pack?.size ?? null })),
      });
    }
    case "sendPurchase": {
      const po = find(state, "purchases", a.id) || fail("No encontramos esa orden.");
      return api.post(`/purchasing/orders/${po.uid}/send`);
    }
    case "addSupplier": {
      const s = a.supplier;
      const r = await api.post("/purchasing/suppliers", {
        name: s.name,
        contact: s.contact || null,
        phone: s.phone || null,
        email: s.email || null,
        city: s.city || null,
        leadDays: +s.leadDays || 0,
        terms: s.terms || null,
        rating: +s.rating || 0,
        isActive: s.active ?? true,
        categories: s.categories || [],
      });
      addAlias(s.id, r.id);
      return r;
    }

    // ---- Caja y gastos -----------------------------------------------------------------------
    case "openCash":
      return api.post("/cash/open", { count: a.count, note: a.note || null });
    case "addCashMove": {
      const ret = a.returnId && find(state, "returns", a.returnId);
      return api.post("/cash/moves", { type: a.moveType, method: low(a.method || "Efectivo"), amount: +a.amount, reason: a.reason || "", ref: a.ref || null, creditNoteId: ret?.credit?.uid ?? null });
    }
    case "closeCash":
      return api.post("/cash/close", {
        cashCount: a.cashCount,
        counted: Object.fromEntries(Object.entries(a.counted).map(([m, v]) => [low(m), +v])),
        left: +a.left,
        note: a.note || null,
      });
    case "addExpense": {
      const e = a.expense;
      return api.post("/cash/expenses", { concept: e.concept, category: e.category, area: low(e.area || "Repuestos"), sharePct: +(e.share ?? 100), amount: +e.amount });
    }
    case "payExpense": {
      const e = find(state, "expenses", a.id) || fail("No encontramos ese gasto.");
      return api.post(`/cash/expenses/${e.uid}/pay`);
    }

    // ---- Taller ------------------------------------------------------------------------------
    case "addTallerRequest": {
      const r = a.request;
      return api.post("/workshop/requests", { workOrder: r.order, vehicle: r.vehicle || null, productId: P(state, r.productId), qty: +r.qty, autoclientRef: null, mechanicName: r.mechanic || null });
    }
    case "tallerReserve":
    case "tallerInstall":
    case "tallerReturn": {
      const r = find(state, "tallerRequests", a.id) || fail("No encontramos esa solicitud.");
      return api.post(`/workshop/requests/${r.uid}/${{ tallerReserve: "reserve", tallerInstall: "install", tallerReturn: "return" }[a.type]}`);
    }
    case "tallerDeliver": {
      const r = find(state, "tallerRequests", a.id) || fail("No encontramos esa solicitud.");
      return api.post(`/workshop/requests/${r.uid}/deliver`, { picks: picksOut(state, r.productId, a.picks) });
    }

    // ---- Devoluciones y garantías ------------------------------------------------------------
    case "addReturn": {
      const r = a.ret;
      const sale = find(state, "sales", r.saleId) || fail("No encontramos esa venta.");
      return api.post("/returns", { saleId: sale.uid, productId: P(state, r.productId), qty: +r.qty, kind: r.kind, reason: r.reason, unitCodes: r.unitIds?.length ? r.unitIds : null });
    }
    case "resolveReturnClient": {
      const r = find(state, "returns", a.id) || fail("No encontramos esa devolución.");
      return api.post(`/returns/${r.uid}/resolve`, { how: a.how, note: a.note || null });
    }
    case "verifyReturn": {
      const r = find(state, "returns", a.id) || fail("No encontramos esa devolución.");
      return api.post(`/returns/${r.uid}/verify`, {
        cause: a.cause,
        works: !!a.works,
        outcome: a.outcome,
        note: a.note || null,
        location: a.code || null,
        pack: a.pack || null,
        supplierId: uidOf(state, "suppliers", a.supplierId),
      });
    }
    case "requestCredit": {
      const r = find(state, "returns", a.id) || fail("No encontramos esa devolución.");
      return api.post(`/returns/${r.uid}/credit`, { reason: a.reason || "Devolución del cliente" });
    }
    case "addSupplierClaim": {
      const c = a.claim;
      return api.post("/returns/claims", { productId: P(state, c.productId), qty: +c.qty, unitCodes: c.unitIds?.length ? c.unitIds : null, supplierId: uidOf(state, "suppliers", c.supplierId), reason: c.reason });
    }
    case "claimSend": {
      const c = find(state, "supplierClaims", a.id) || fail("No encontramos ese reclamo.");
      return api.post(`/returns/claims/${c.uid}/send`);
    }
    case "claimAnswer": {
      const c = find(state, "supplierClaims", a.id) || fail("No encontramos ese reclamo.");
      return api.post(`/returns/claims/${c.uid}/answer`, { answer: a.answer, note: a.note || null, location: a.code || null });
    }

    // ---- Aprobaciones ------------------------------------------------------------------------
    case "decide":
    case "applyDecision": {
      const ap = approvalFor(state, a.kind, a.id) || fail("Esa solicitud ya no está pendiente. Actualiza la página.");
      return api.post(`/approvals/${ap.id}/decide`, { approve: !!a.approve, note: a.note || null });
    }

    // ---- Clientes ----------------------------------------------------------------------------
    case "addClient": {
      const r = await api.post("/clients", clientInput({ kind: "natural", ...a.client }));
      addAlias(a.client.id, r.id);
      return r;
    }
    case "updateClient": {
      const c = find(state, "clients", a.id) || fail("No encontramos ese cliente.");
      return api.put(`/clients/${c.uid}`, clientInput({ ...c, ...a.patch }));
    }
    case "addClientVehicle": {
      const c = find(state, "clients", a.clientId);
      if (!c || c.vehicles.includes(a.vehicle)) return;
      return api.post(`/clients/${c.uid}/vehicles`, { vehicle: a.vehicle });
    }
    case "importClient": {
      const r = await api.post("/clients/taller/import", { autoclientId: a.acId });
      addAlias(a.id, r.id);
      return r;
    }

    // ---- Catálogo ----------------------------------------------------------------------------
    case "addProduct": {
      const p = a.product;
      const r = await api.post("/catalog/products", productInput(state, { unit: "Unidad", ...p }));
      addAlias(p.id, r.id);
      if (p.status && p.status !== r.status) await api.put(`/catalog/products/${r.id}/status`, { status: p.status });
      for (const c of p.compat || []) if (c.make && c.model) await api.post(`/catalog/products/${r.id}/compat`, compatOut(c));
      return r;
    }
    case "updateProduct": {
      const p = productOf(state, a.id);
      const next = { ...p, ...a.patch };
      await api.put(`/catalog/products/${p.uid}`, productInput(state, next));
      if (a.patch.status && a.patch.status !== p.status) await api.put(`/catalog/products/${p.uid}/status`, { status: a.patch.status });
      return;
    }
    case "addAltCode": {
      const p = productOf(state, a.id);
      return api.post(`/catalog/products/${p.uid}/codes`, { code: String(a.code).trim(), kind: "proveedor", maker: null, relation: null, source: null, supplierId: uidOf(state, "suppliers", a.supplierId) });
    }
    case "removeAltCode": {
      const p = productOf(state, a.id);
      const sup = uidOf(state, "suppliers", a.supplierId);
      const c = p.altCodes.find((x) => x.code === a.code && (x.supplierId ?? null) === (sup ?? null));
      if (!c) return;
      return api.del(`/catalog/products/${p.uid}/codes/${c.uid}`);
    }
    case "proposeCompat": {
      const p = productOf(state, a.productId);
      return api.post(`/catalog/products/${p.uid}/compat`, compatOut(a.compat));
    }
    case "addLostDemand":
      return api.post("/catalog/lost-demand", { query: a.q.trim() });
    case "catalog/saveCategory": {
      const c = a.category;
      const old = state.catalog.categories.find((x) => x.id === c.id) || {};
      return api.put("/catalog/categories", { id: c.id, name: c.name ?? old.name, examples: c.examples ?? old.examples ?? null, sort: c.sort ?? old.sort ?? state.catalog.categories.length, shelves: c.shelves ?? old.shelves ?? [] });
    }
    case "catalog/saveSub": {
      const old = state.catalog.categories.find((x) => x.id === a.catId)?.subs.find((s) => s.id === a.sub.id) || {};
      return api.put(`/catalog/categories/${a.catId}/subs`, { id: a.sub.id, name: a.sub.name ?? old.name, shelves: a.sub.shelves ?? old.shelves ?? [] });
    }
    case "catalog/setFields":
      return api.put(a.subId ? `/catalog/categories/${a.catId}/subs/${a.subId}/fields` : `/catalog/categories/${a.catId}/fields`, { fields: a.fields.map(fieldOut) });
    case "catalog/addUnit":
      return api.post("/catalog/sale-units", { name: a.unit, allowsDecimals: ["Litro", "Galón", "Metro"].includes(a.unit) });

    // ---- Configuración y usuarios ------------------------------------------------------------
    case "settings/set": {
      const section = { ...state.settings[a.section], [a.key]: a.value };
      if (a.section === "shop") return api.put("/settings/business", businessOut(section));
      if (a.section === "billing") {
        if (a.key === "quoteDays") return api.put("/settings/rules", { ...state.apiRules, quoteValidDays: +a.value });
        return api.put("/settings/billing", billingOut(section));
      }
      return;
    }
    case "settings/zone": {
      const z = { ...state.settings.zones[a.zone], [a.key]: a.value };
      return api.put(`/settings/zones/${a.zone}`, { code: low(a.zone), name: z.name, hint: z.hint });
    }
    case "settings/shelf":
      return api.put(`/settings/shelves/${a.shelf}`, { name: a.value?.trim() || null });
    case "users/create": {
      const u = a.user;
      return api.post("/users", { fullName: u.name, email: u.email, role: u.role, phone: u.phone || null, title: u.title || null });
    }
    case "users/update": {
      const p = a.patch;
      return api.patch(`/users/${a.id}`, {
        fullName: p.name ?? null,
        email: p.email ?? null,
        role: p.role ?? null,
        phone: p.phone ?? null,
        title: p.title ?? null,
        active: "active" in p ? p.active : null,
        autoclientWorkerId: null,
      });
    }
    case "users/resetPassword":
      return api.post(`/users/${a.id}/reset-password`);

    default:
      console.warn("Acción sin conexión al servidor:", a.type);
  }
}

const compatOut = (c) => ({
  make: c.make,
  model: c.model,
  years: c.years || null,
  engine: c.engine || null,
  position: c.position || null,
  source: c.source || null,
  evidence: c.evidence || null,
  replaces: null,
});
