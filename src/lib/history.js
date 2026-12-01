// Historial: une en una sola línea de tiempo lo que pasó con cada documento.
// Lo que se hace en la demo queda en state.statusLog con su hora real. Los datos
// de ejemplo solo guardan su estado actual, así que sus pasos anteriores se
// reconstruyen hacia atrás desde la fecha del documento (horas ilustrativas).
// En producción todo vendría de una tabla de auditoría en el servidor.
import { lineTotals } from "@/store/DemoStore";

const HOUR = 36e5;
const ADMIN = "Diógenes Ríos";
const CAJA = "Daniela Cedeño";
const ALMACEN = "Daniela Cedeño";

const poTotal = (r) => r.lines.reduce((a, l) => a + l.qty * l.price, 0);
const saleTotal = (r) => lineTotals(r.lines, r.discount).total;
const nameOf = (list, id) => list.find((x) => x.id === id)?.name;
// Algunos datos de ejemplo guardan el rol en lugar de la persona
const clean = (user) => (user === "Administración" ? ADMIN : user?.split("·").pop().trim());

// Cada tipo: área, ruta seguida para llegar a cada estado y qué significa cada paso
const FLOWS = {
  purchases: {
    area: "Compras",
    doc: "Orden de compra",
    path: { pendiente: ["pendiente"], aprobada: ["pendiente", "aprobada"], enviada: ["pendiente", "aprobada", "enviada"], parcial: ["pendiente", "aprobada", "enviada", "parcial"], recibida: ["pendiente", "aprobada", "enviada", "recibida"], rechazada: ["pendiente", "rechazada"] },
    steps: (r) => ({
      pendiente: ["Orden de compra creada", r.requestedBy, "creado"],
      aprobada: ["Orden de compra aprobada", r.approvedBy || ADMIN, "bien"],
      enviada: ["Orden enviada al proveedor", r.requestedBy, "avance"],
      parcial: ["Recepción parcial de la orden", ALMACEN, "avance"],
      recibida: ["Orden recibida y ubicada en bodega", ALMACEN, "bien"],
      rechazada: ["Orden de compra rechazada", r.approvedBy || ADMIN, "mal"],
    }),
    subject: (r, s) => [nameOf(s.suppliers, r.supplierId), r.reason].filter(Boolean).join(" · "),
    amount: poTotal,
    to: (r) => `/app/compras?orden=${r.id}`,
  },
  sales: {
    area: "Ventas",
    doc: "Cotización",
    path: {
      borrador: ["borrador"],
      precio_por_autorizar: ["precio_por_autorizar"],
      enviada: ["borrador", "enviada"],
      aprobada: (r) => ["borrador", ...(r.sentAt ? ["enviada"] : []), "aprobada"],
      facturada: (r) => (r.quoteId ? ["borrador", ...(r.sentAt ? ["enviada"] : []), "aprobada", "facturada"] : ["facturada"]),
      vencida: ["borrador", "enviada", "vencida"],
      rechazada: (r) => ["borrador", ...(r.sentAt ? ["enviada"] : []), "rechazada"],
    },
    steps: (r) => ({
      borrador: [r.authorizedBy ? "Precio de la cotización autorizado" : "Cotización creada", r.authorizedBy || r.seller, r.authorizedBy ? "bien" : "creado"],
      precio_por_autorizar: ["Cotización con precio por autorizar", r.seller, "espera"],
      enviada: ["Cotización enviada al cliente", r.share?.sends?.at(-1)?.by || r.seller, "creado"],
      aprobada: ["Cliente aprobó · stock reservado", r.approvedBy || r.seller, "bien"],
      facturada: ["Entregada y facturada", r.deliveredBy || ALMACEN, "bien"],
      vencida: ["Cotización vencida", null, "neutro"],
      rechazada: ["Cotización rechazada", r.rejected?.by || r.seller, "mal"],
    }),
    subject: (r, s) => nameOf(s.clients, r.clientId) || "Cliente de mostrador",
    amount: saleTotal,
    to: (r) => `/app/ventas?doc=${r.id}`,
  },
  tallerRequests: {
    area: "Taller",
    doc: "Solicitud",
    path: { pendiente_aprobacion: ["pendiente_aprobacion"], solicitada: ["solicitada"], reservada: ["solicitada", "reservada"], entregada: ["solicitada", "reservada", "entregada"], instalada: ["solicitada", "reservada", "entregada", "instalada"], devuelta: ["solicitada", "reservada", "entregada", "devuelta"], rechazada: ["pendiente_aprobacion", "rechazada"] },
    steps: (r) => ({
      pendiente_aprobacion: ["Solicitud de pieza creada, requiere aprobación", r.mechanic, "espera"],
      solicitada: r.decidedBy ? ["Solicitud de pieza aprobada", r.decidedBy, "bien"] : ["Solicitud de pieza creada", r.mechanic, "creado"],
      reservada: ["Pieza reservada para la orden", ALMACEN, "avance"],
      entregada: ["Pieza entregada al mecánico: salió del stock", ALMACEN, "bien"],
      instalada: ["Pieza instalada en el vehículo", r.mechanic, "bien"],
      devuelta: ["Pieza devuelta sin usar", r.mechanic, "neutro"],
      rechazada: ["Solicitud de pieza rechazada", r.decidedBy || ADMIN, "mal"],
    }),
    subject: (r, s) => [`${r.qty} × ${nameOf(s.products, r.productId)}`, r.order, r.vehicle].filter(Boolean).join(" · "),
    amount: (r) => r.qty * r.unitCost,
    to: () => "/app/taller",
  },
  expenses: {
    area: "Caja",
    doc: "Gasto",
    path: { solicitado: ["solicitado"], aprobado: ["solicitado", "aprobado"], pagado: ["solicitado", "aprobado", "pagado"], rechazado: ["solicitado", "rechazado"] },
    steps: (r) => ({
      solicitado: ["Gasto solicitado", r.requestedBy, "creado"],
      aprobado: ["Gasto aprobado", r.decidedBy || ADMIN, "bien"],
      pagado: ["Gasto pagado", CAJA, "bien"],
      rechazado: ["Gasto rechazado", r.decidedBy || ADMIN, "mal"],
    }),
    subject: (r) => r.concept,
    amount: (r) => r.amount,
    to: () => "/app/caja?tab=gastos",
  },
  returns: {
    area: "Devoluciones",
    doc: "Devolución",
    path: {
      recibida: ["recibida"],
      por_verificar: ["recibida", "por_verificar"],
      en_garantia: ["recibida", "por_verificar", "en_garantia"],
      cerrada: ["recibida", "por_verificar", "cerrada"],
    },
    steps: (r) => ({
      recibida: ["Devolución recibida: entró a Cuarentena", r.by, "creado"],
      por_verificar: [`Resuelta con el cliente${r.client ? `: ${{ nota: "nota de crédito", cambio: "cambio por otra igual", no_procede: "no procede" }[r.client.how]}` : ""}`, r.client?.by || r.by, "avance"],
      en_garantia: ["Verificada: garantía pedida al proveedor", r.verification?.by || ALMACEN, "avance"],
      cerrada: [r.verification ? `Verificada: ${{ reintegrar: "sirve, volvió al stock", baja: "no sirve, baja", garantia: "proveedor respondió" }[r.verification.outcome] || "cerrada"}` : "Cerrada", r.verification?.by || r.client?.by || ALMACEN, "bien"],
    }),
    subject: (r, s) => [`${r.qty} × ${nameOf(s.products, r.productId)}`, nameOf(s.clients, r.clientId)].filter(Boolean).join(" · "),
    amount: (r) => r.qty * r.price,
    to: () => "/app/devoluciones",
  },
  specialOrders: {
    area: "Ventas",
    doc: "Pedido especial",
    dateKey: "created",
    forward: true,
    path: { por_autorizar: ["por_autorizar"], cotizado: ["cotizado"], abonado: ["cotizado", "abonado"], solicitado: ["cotizado", "abonado", "solicitado"], recibido: ["cotizado", "abonado", "solicitado", "recibido"], entregado: ["cotizado", "abonado", "solicitado", "recibido", "entregado"], cancelado: ["cotizado", "cancelado"] },
    steps: () => ({
      por_autorizar: ["Pedido especial con anticipo por autorizar", "Ernesto Ríos", "espera"],
      cotizado: ["Pedido especial cotizado", "Ernesto Ríos", "creado"],
      abonado: ["Anticipo cobrado", CAJA, "bien"],
      solicitado: ["Pedido hecho al proveedor", "Ernesto Ríos", "avance"],
      recibido: ["Pedido recibido y reservado", ALMACEN, "bien"],
      entregado: ["Pedido entregado al cliente", ALMACEN, "bien"],
      cancelado: ["Pedido especial cancelado", ADMIN, "mal"],
    }),
    subject: (r, s) => [r.description, nameOf(s.clients, r.clientId)].filter(Boolean).join(" · "),
    amount: (r) => r.price,
    to: () => "/app/ventas?tab=pedidos",
  },
  adjustments: {
    area: "Bodega",
    doc: "Ajuste",
    path: { pendiente: ["pendiente"], aprobado: ["pendiente", "aprobado"], rechazado: ["pendiente", "rechazado"] },
    steps: (r) => ({
      pendiente: ["Ajuste de stock solicitado", r.requestedBy, "espera"],
      aprobado: ["Ajuste de stock aprobado", r.decidedBy || ADMIN, "bien"],
      rechazado: ["Ajuste de stock rechazado", r.decidedBy || ADMIN, "mal"],
    }),
    subject: (r, s) => `${nameOf(s.products, r.productId)} · sistema ${r.system}, contado ${r.counted}`,
    to: () => "/app/inventario?tab=conteos",
  },
};

// Los pasos reconstruidos caen en horario del local
const inWorkHours = (time) => {
  const d = new Date(time);
  if (d.getHours() < 8) d.setDate(d.getDate() - 1);
  if (d.getHours() < 8 || d.getHours() >= 18) d.setHours(16, d.getMinutes());
  return d.getTime();
};

const CREATED = {
  products: ["Catálogo", "Pieza creada en el catálogo", (p) => `${p.name} · ${p.brand}`, (p) => `/app/catalogo/${p.id}`, (p) => p.sku],
  suppliers: ["Compras", "Proveedor registrado", (x) => x.name, (x) => `/app/proveedores?id=${x.id}`, () => null],
  clients: ["Ventas", "Cliente registrado", (x) => x.name, (x) => `/app/clientes/${x.id}`, () => null],
};

export function buildHistory(state) {
  const log = state.statusLog || [];
  const now = Date.now();
  const events = [];

  for (const [kind, flow] of Object.entries(FLOWS)) {
    for (const r of state[kind] || []) {
      const steps = flow.steps(r);
      const p0 = flow.path[r.status];
      const path = (typeof p0 === "function" ? p0(r) : p0) || [r.status];
      const mine = log.filter((l) => l.kind === kind && l.id === r.id);
      const push = (status, at, by, i) => {
        const [verb, who, tone] = steps[status] || [`Estado: ${status}`, null, "neutro"];
        events.push({ key: `${kind}:${r.id}:${status}:${i}`, at, area: flow.area, doc: flow.doc, ref: r.id, verb, tone, by: by || clean(who), subject: flow.subject(r, state), amount: flow.amount?.(r), to: flow.to(r) });
      };
      // Creado en la demo: solo lo que realmente ocurrió. Del seed: se reconstruye lo que no se ha tocado
      const live = mine.some((l) => l.status === path[0]);
      if (!live) {
        const base = new Date(r[flow.dateKey || "date"]).getTime();
        const gap = (3 + (r.id.charCodeAt(r.id.length - 1) % 3)) * HOUR;
        // El último paso cae en la fecha del documento; los anteriores, cada uno antes que el siguiente
        const times = [];
        for (let i = path.length - 1, t = base; i >= 0; i--) {
          times[i] = t;
          t = inWorkHours(t - gap);
        }
        path.forEach((status, i) => {
          if (mine.some((l) => l.status === status)) return;
          push(status, flow.forward ? Math.min(now, base + i * 24 * HOUR) : times[i], null, i);
        });
      }
      mine.forEach((l, i) => push(l.status, new Date(l.at).getTime(), l.by, `log${i}`));
    }
  }

  for (const m of state.movements || []) {
    const name = nameOf(state.products, m.productId);
    const where = [m.from, m.to].filter(Boolean).join(" → ");
    events.push({
      key: `mov:${m.id}`,
      at: new Date(m.date).getTime(),
      area: "Bodega",
      doc: "Movimiento",
      ref: m.ref || m.id,
      verb: m.type === "Salida" ? "Salida de stock" : m.type === "Entrada" ? "Entrada a stock" : m.type,
      tone: "neutro",
      by: clean(m.user),
      subject: `${m.qty} × ${name}${where ? ` · zona ${where}` : ""}${m.note ? ` · ${m.note}` : ""}`,
      to: "/app/inventario?tab=movimientos",
    });
  }

  for (const c of state.counts || []) {
    const row = { area: "Bodega", doc: "Conteo", ref: c.id, by: clean(c.by), subject: `Estante ${c.shelf}`, to: "/app/inventario?tab=conteos" };
    if (c.startedAt) events.push({ ...row, key: `ct:${c.id}:a`, at: new Date(c.startedAt).getTime(), verb: "Conteo iniciado", tone: "creado" });
    if (c.closedAt) events.push({ ...row, key: `ct:${c.id}:b`, at: new Date(c.closedAt).getTime(), verb: "Conteo cerrado", tone: "bien" });
  }

  for (const c of state.cashSessions || []) {
    const to = `/app/caja?tab=cierres&cierre=${c.id}`;
    events.push({ key: `caja:${c.id}:a`, at: new Date(c.date).getTime(), area: "Caja", doc: "Caja", ref: c.id, verb: "Caja abierta", tone: "creado", by: c.openedBy, subject: `Fondo de B/. ${(c.opening?.total ?? 0).toFixed(2)}`, amount: c.opening?.total, to: "/app/caja" });
    if (c.status !== "cerrada") continue;
    const diff = +Object.keys(c.expected).reduce((a, m) => a + (c.counted[m] - c.expected[m]), 0).toFixed(2);
    events.push({ key: `caja:${c.id}:b`, at: new Date(c.closedAt).getTime(), area: "Caja", doc: "Cierre", ref: c.id, verb: "Caja cerrada", tone: diff === 0 ? "bien" : "espera", by: c.closedBy, subject: diff === 0 ? "Cuadró exacto" : `Diferencia de B/. ${diff.toFixed(2)}`, amount: c.counted.Efectivo, to });
  }
  for (const m of state.cashMoves || []) {
    const verb = { retiro: "Retiro para depósito", cambio: "Entrada de cambio", devolucion: "Devolución en efectivo" }[m.type];
    events.push({ key: `mc:${m.id}`, at: new Date(m.date).getTime(), area: "Caja", doc: verb, ref: m.id, verb, tone: m.status === "por_confirmar" ? "espera" : "bien", by: m.by, subject: [m.reason, m.ref].filter(Boolean).join(" · "), amount: m.amount, to: "/app/caja" });
  }

  for (const c of state.clients || []) {
    if (c.since && !log.some((l) => l.kind === "clients" && l.id === c.id)) {
      const [area, verb, subject, to] = CREATED.clients;
      events.push({ key: `cli:${c.id}`, at: new Date(c.since).getTime(), area, doc: "Cliente", ref: null, verb, tone: "creado", subject: subject(c), to: to(c) });
    }
  }

  for (const l of log) {
    const made = CREATED[l.kind];
    const r = made && state[l.kind]?.find((x) => x.id === l.id);
    if (!r) continue;
    const [area, base, subject, to, ref] = made;
    // Más preciso cuando se sabe: otra marca de un producto que ya existía, o un cliente traído de AutoClient
    const verb =
      l.kind === "products" && state.products.some((x) => x.family === r.family && x.id !== r.id)
        ? "Marca nueva para un producto existente"
        : l.kind === "clients" && r.origin === "taller"
          ? "Cliente copiado del Taller (AutoClient)"
          : base;
    events.push({ key: `new:${l.kind}:${l.id}`, at: new Date(l.at).getTime(), area, doc: verb, ref: ref(r), verb, tone: "creado", by: l.by, subject: subject(r), to: to(r) });
  }

  // Usuarios: altas, roles, activaciones y contraseñas, del Administrador o de Soporte
  const ACCESS = { alta: ["Usuario creado", "creado"], rol: ["Rol cambiado", "avance"], activo: ["Usuario activado", "bien"], inactivo: ["Usuario desactivado", "neutro"], clave: ["Contraseña restablecida", "avance"] };
  for (const a of state.accessLog || []) {
    const [verb, tone] = ACCESS[a.type] || ["Cambio de usuario", "neutro"];
    events.push({ key: `au:${a.id}`, at: new Date(a.at).getTime(), area: "Usuarios", doc: "Usuario", ref: null, verb, tone, by: a.by, subject: `${a.userName} · ${a.detail}`, to: "/app/perfil?tab=usuarios" });
  }

  return events.filter((e) => e.at <= now + HOUR).sort((a, b) => b.at - a.at);
}
