// Caja general: una caja para Repuestos y Taller, con contabilidad separada.
//
// Cada vez que se abre la caja nace una sesión (`cashSessions`): quién abrió,
// con qué fondo contado, y al cerrar lo esperado, lo contado por medio de pago,
// la diferencia, la explicación y la revisión de Administración. Los
// movimientos que no son cobros de una venta (`cashMoves`) llevan tipo, medio,
// monto, motivo, documento relacionado, persona y sesión. Los cobros de ventas
// y los gastos pagados se toman de sus propios documentos.

export const CASH_RULES = {
  opening: 150, // fondo de caja sugerido
  diffLimit: 5, // una diferencia mayor va a Aprobaciones
  cashCap: 1000, // con más efectivo que esto se pide un retiro para depósito
};

export const METHODS = ["Efectivo", "Tarjeta", "Yappy", "Transferencia"];

// Billetes y monedas que circulan en Panamá (dólar y balboa)
export const DENOMS = [
  { id: "b100", value: 100, label: "100", kind: "billete" },
  { id: "b50", value: 50, label: "50", kind: "billete" },
  { id: "b20", value: 20, label: "20", kind: "billete" },
  { id: "b10", value: 10, label: "10", kind: "billete" },
  { id: "b5", value: 5, label: "5", kind: "billete" },
  { id: "b1", value: 1, label: "1", kind: "billete" },
  { id: "m1", value: 1, label: "1,00", kind: "moneda" },
  { id: "m050", value: 0.5, label: "0,50", kind: "moneda" },
  { id: "m025", value: 0.25, label: "0,25", kind: "moneda" },
  { id: "m010", value: 0.1, label: "0,10", kind: "moneda" },
  { id: "m005", value: 0.05, label: "0,05", kind: "moneda" },
  { id: "m001", value: 0.01, label: "0,01", kind: "moneda" },
];
export const countTotal = (count = {}) => +DENOMS.reduce((a, d) => a + (+count[d.id] || 0) * d.value, 0).toFixed(2);

// Movimientos que se registran a mano en la caja
export const MOVE_TYPES = {
  cambio: { label: "Entrada de cambio", in: true, hint: "Sencillo que entra para dar vuelto. No es ingreso." },
  retiro: { label: "Retiro para depósito", in: false, hint: "Efectivo que sale para depositar en el banco. Administración confirma el depósito." },
  devolucion: { label: "Devolución en efectivo", in: false, hint: "Dinero que se le devuelve al cliente por una nota de crédito aprobada." },
};

export const openSession = (state) => (state.cashSessions || []).find((s) => s.status === "abierta") || null;
export const closedSessions = (state) => (state.cashSessions || []).filter((s) => s.status === "cerrada").sort((a, b) => b.closedAt.localeCompare(a.closedAt));
export const diffTotal = (s) => +METHODS.reduce((a, m) => a + ((s.counted?.[m] ?? 0) - (s.expected?.[m] ?? 0)), 0).toFixed(2);

const inWindow = (iso, s, end) => {
  const t = new Date(iso).getTime();
  return t >= new Date(s.date).getTime() && t <= end;
};

// Todo lo que pasó en una sesión: cobros, movimientos y gastos pagados, con lo
// que debería haber por medio de pago. Para una sesión cerrada se usa lo guardado.
export function sessionLedger(state, s, clientById = {}) {
  const end = s.closedAt ? new Date(s.closedAt).getTime() : Date.now();
  const moves = [];
  let pending = 0;
  const pendingList = [];

  for (const sale of state.sales) {
    if (!sale.payments?.length) continue;
    sale.payments.forEach((p, i) => {
      // Cada pago cuenta en la caja donde se cobró (hora del pago)
      if (!inWindow(p.at || sale.date, s, end)) return;
      moves.push({
        id: `${sale.id}-${i}`,
        date: p.at || sale.date,
        in: true,
        kind: "cobro",
        label: `Cobro ${sale.id} · ${clientById[sale.clientId]?.name ?? "Cliente"}`,
        method: p.method,
        amount: p.amount,
        verified: p.verified,
        area: "Repuestos",
        ref: sale.id,
      });
    });
  }
  // Pagos por verificar: todos los pendientes (también de días anteriores),
  // porque hay que resolverlos aunque la venta sea de antes de abrir
  if (s.status === "abierta")
    for (const sale of state.sales)
      for (const p of sale.payments || [])
        if (!p.verified) {
          pending += p.amount;
          pendingList.push({ sale, p });
        }
  for (const m of (state.cashMoves || []).filter((x) => x.sessionId === s.id)) {
    const t = MOVE_TYPES[m.type];
    moves.push({
      id: m.id,
      date: m.date,
      in: t.in,
      kind: m.type,
      label: `${t.label}${m.ref ? ` · ${m.ref}` : ""}`,
      note: m.reason,
      method: m.method,
      amount: m.amount,
      verified: true,
      area: m.area,
      ref: m.ref,
      by: m.by,
      status: m.status,
    });
  }
  for (const e of state.expenses.filter((x) => x.paidAt && (x.sessionId ? x.sessionId === s.id : inWindow(x.paidAt, s, end)))) {
    moves.push({ id: e.id, date: e.paidAt, in: false, kind: "gasto", label: `Pago de gasto ${e.id} · ${e.concept}`, method: "Efectivo", amount: e.amount, verified: true, area: e.area === "Taller" ? "Taller" : "Repuestos", ref: e.id });
  }
  moves.sort((a, b) => new Date(b.date) - new Date(a.date));

  const byMethod = Object.fromEntries(METHODS.map((m) => [m, 0]));
  const count = Object.fromEntries(METHODS.map((m) => [m, 0]));
  let cashIn = 0;
  let cashOut = 0;
  for (const mv of moves) {
    if (!mv.verified) continue;
    const sign = mv.in ? 1 : -1;
    byMethod[mv.method] += sign * mv.amount;
    if (mv.in) count[mv.method] += 1;
    if (mv.method === "Efectivo") mv.in ? (cashIn += mv.amount) : (cashOut += mv.amount);
  }
  const opening = s.opening?.total ?? 0;
  const expected = s.expected || { ...byMethod, Efectivo: +(opening + byMethod.Efectivo).toFixed(2) };
  return { moves, byMethod, count, pending, pendingList, cashIn, cashOut, expected, opening };
}
