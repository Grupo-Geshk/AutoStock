import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  TrendingUp,
  CalendarRange,
  ShoppingCart,
  Receipt,
  PiggyBank,
  AlertTriangle,
  CheckCheck,
  Clock,
  PackageCheck,
  Truck,
  FileText,
  ChevronRight,
  ScanSearch,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Wallet,
  Warehouse,
  Wrench,
  RefreshCw,
  FileDown,
  Sheet,
  Minus,
  Equal,
  Sun,
  LineChart,
} from "lucide-react";
import { useDemo, computeMetrics, available, lineTotals } from "@/store/DemoStore";
import { money, moneyShort, num, monthName, fmtDateTime } from "@/lib/format";
import { Card, SectionTitle, ZONES, Segmented } from "@/components/ui/kit";
import { modalStyles } from "@/components/ui/modalStyles";
import { closedSessions, diffTotal } from "@/lib/cash";
import { useRole } from "@/lib/role";
import IndicatorDetail, { buildDetail, buildCategoryDetail } from "@/components/dashboard/IndicatorDetail";
import { marginOf, marginTone, MarginLegend, MarginIcon, MARGIN_LABEL } from "@/lib/margin";

import { codeOf } from "@/lib/catalog";
function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

function KpiCard({ icon: Icon, label, value, hint, tone = "brand", i = 0, to, onOpen, prelim }) {
  const body = (
    <>
      <div className="flex items-center gap-2">
        <Icon size={15} className={tone === "signal" ? "text-amber-600" : "text-brand"} />
        <h3 className="font-sans text-sm font-medium text-muted-foreground">{label}</h3>
        {prelim && <span className="ml-auto rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/30">Preliminar</span>}
      </div>
      <div className="mt-2 font-display text-3xl sm:text-[2rem] font-bold tabular-nums tracking-tight text-foreground">{value}</div>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
    </>
  );
  const cls = "animate-enter block rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-sm";
  if (onOpen)
    return (
      <button type="button" onClick={onOpen} className={`${cls} lift w-full text-left`} style={{ "--i": i }}>
        {body}
      </button>
    );
  return to ? (
    <Link to={to} className={`${cls} lift`} style={{ "--i": i }}>
      {body}
    </Link>
  ) : (
    <div className={cls} style={{ "--i": i }}>
      {body}
    </div>
  );
}

const PERIODS = [
  { value: "mes", label: "Este mes" },
  { value: "anterior", label: "Mes anterior" },
  { value: "trimestre", label: "Trimestre" },
];
const AREAS = [
  { value: "todo", label: "Consolidado" },
  { value: "repuestos", label: "Repuestos" },
  { value: "taller", label: "Taller" },
];

// Cifras por área y período. Demo: los períodos cerrados se proyectan a partir del mes en curso.
function buildFinance(state, m, area, period) {
  const today = new Date();
  const counter = state.monthSeries.reduce((a, d) => a + d.counter, 0);
  const taller = state.monthSeries.reduce((a, d) => a + d.taller, 0);
  const tallerExpenses = state.expenses
    .filter((e) => ["aprobado", "pagado"].includes(e.status) && new Date(e.date).getMonth() === today.getMonth())
    .reduce((a, e) => a + (e.amount * (100 - e.share)) / 100, 0);

  const rep = { sales: counter + m.salesToday, cost: m.costMonth - taller * 0.52, expenses: m.expensesMonth, purchases: m.purchasesMonth };
  const tal = { sales: taller, cost: taller * 0.52, expenses: tallerExpenses, purchases: 0 };
  const base = area === "repuestos" ? rep : area === "taller" ? tal : Object.fromEntries(Object.keys(rep).map((k) => [k, rep[k] + tal[k]]));

  const full = 30 / Math.max(1, today.getDate());
  const factor = period === "anterior" ? full * 0.95 : period === "trimestre" ? full * 2.88 : 1;
  const f = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, v * factor]));
  const gross = f.sales - f.cost;
  const operating = gross - f.expenses;
  const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const label = period === "anterior" ? monthName(prev) : period === "trimestre" ? "últimos 3 meses" : monthName();
  return { ...f, gross, operating, margin: f.sales ? operating / f.sales : 0, label };
}

const TABS = [
  { value: "hoy", label: "Hoy", Icon: Sun, hint: "Cómo va el día y qué hay que atender" },
  { value: "analisis", label: "Análisis", Icon: LineChart, hint: "Si el negocio está ganando dinero" },
  { value: "operacion", label: "Operación", Icon: Warehouse, hint: "Caja, inventario y Taller por dentro" },
];

// Pestañas accesibles: flechas izquierda/derecha, Inicio y Fin
function PanelTabs({ value, onChange }) {
  const onKey = (e) => {
    const i = TABS.findIndex((t) => t.value === value);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (next == null) return;
    e.preventDefault();
    const t = TABS[(next + TABS.length) % TABS.length];
    onChange(t.value);
    document.getElementById(`tab-${t.value}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Vistas del panel" className="flex gap-1 border-b border-border" onKeyDown={onKey}>
      {TABS.map(({ value: v, label, Icon }) => {
        const active = v === value;
        return (
          <button
            key={v}
            id={`tab-${v}`}
            role="tab"
            type="button"
            aria-selected={active}
            aria-controls={`vista-${v}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(v)}
            className={`pressable -mb-px inline-flex items-center gap-2 border-b-2 px-3 sm:px-4 py-2.5 text-sm sm:text-base font-semibold transition-colors ${
              active ? "border-brand text-brand" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon size={16} aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  );
}

export default function Dashboard() {
  const { state, productById, clientById, supplierById } = useDemo();
  const { user } = useRole();
  const m = useMemo(() => computeMetrics(state, productById), [state, productById]);
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.value === params.get("vista")) ? params.get("vista") : "hoy";
  const setTab = (v) => setParams(v === "hoy" ? {} : { vista: v }, { replace: true });
  const [period, setPeriod] = useState("mes");
  const [area, setArea] = useState("todo");
  const [notice, setNotice] = useState("");
  const [detail, setDetail] = useState(null);
  const [syncedAt, setSyncedAt] = useState(null);

  // Hoy siempre muestra el mes en curso consolidado; Análisis respeta los filtros
  const finToday = buildFinance(state, m, "todo", "mes");
  const fin = tab === "analisis" ? buildFinance(state, m, area, period) : finToday;
  const areaLabel = AREAS.find((a) => a.value === area).label;
  const ctx = { state, m, fin, productById, clientById, supplierById };
  const open = (key) => setDetail(buildDetail(key, ctx));

  const today = new Date();

  return (
    <div className="space-y-6">
      {/* Contexto */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground first-letter:uppercase">
            {today.toLocaleDateString("es-PA", { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground">
            {greeting()}, {user.split(" ")[0]}
          </h2>
        </div>
        <div className="flex gap-2">
          <Link to="/app/catalogo" className={modalStyles.secondary}>
            <ScanSearch size={16} />
            Buscar pieza
          </Link>
          <Link to="/app/ventas/nueva" className={modalStyles.primary}>
            <Plus size={16} />
            Nueva cotización
          </Link>
        </div>
      </div>

      <PanelTabs value={tab} onChange={setTab} />

      <div id={`vista-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab} className="space-y-6">
        <p className="text-sm text-muted-foreground">
          {TABS.find((t) => t.value === tab).hint}. Toca una cifra para ver de dónde sale.
        </p>

        {tab !== "operacion" && !(tab === "analisis" && area === "repuestos") && <SyncNotice syncedAt={syncedAt} onSync={() => setSyncedAt(new Date())} />}

        {tab === "hoy" && <TodayView m={m} fin={finToday} state={state} open={open} prelim={!syncedAt} />}

        {tab === "analisis" && (
          <>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-2">
                <Segmented value={period} onChange={setPeriod} options={PERIODS} />
                <Segmented value={area} onChange={setArea} options={AREAS} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
                  <RefreshCw size={12} className="text-emerald-700" aria-hidden="true" />
                  Actualizado {today.toLocaleTimeString("es-PA", { hour: "2-digit", minute: "2-digit" })}
                </span>
                <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setNotice("PDF")}>
                  <FileDown size={15} /> PDF
                </button>
                <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setNotice("Excel")}>
                  <Sheet size={15} /> Excel
                </button>
              </div>
            </div>
            <div role="status" aria-live="polite">
              {notice && (
                <p className="animate-fade rounded-xl border border-brand/20 bg-brand-muted px-4 py-2.5 text-sm text-foreground">
                  Demo: aquí se descargaría el reporte en {notice} ({areaLabel.toLowerCase()} · {fin.label}). Se construye en la Fase 2 (Control).{" "}
                  <button className="font-semibold text-brand hover:underline" onClick={() => setNotice("")}>Entendido</button>
                </p>
              )}
            </div>

            <ResultsFlow fin={fin} areaLabel={areaLabel} onOpen={open} prelim={!syncedAt && area !== "repuestos"} />
            <MarginByCategory products={state.products} onOpen={(c) => setDetail(buildCategoryDetail(c, state.products))} />
            <SalesBreakdown state={state} />
            <Card className="animate-enter p-5 sm:p-6" style={{ "--i": 3 }}>
              <SalesChart series={state.monthSeries} today={m.salesToday} />
            </Card>
          </>
        )}

        {tab === "operacion" && (
          <>
            <OperationsRow state={state} m={m} onOpen={open} />
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="animate-enter p-5 sm:p-6" style={{ "--i": 3 }}>
                <TopSold products={state.products} />
              </Card>
              <Card className="animate-enter p-5 sm:p-6" style={{ "--i": 4 }}>
                <SectionTitle
                  title="Stock bajo mínimo"
                  action={
                    <Link to="/app/inventario?filtro=bajo" className="text-sm font-semibold text-brand hover:underline">
                      Ver todo
                    </Link>
                  }
                />
                <ul className="mt-4 space-y-3">
                  {m.lowStock.slice(0, 5).map((p) => (
                    <li key={p.id}>
                      <Link to={`/app/catalogo/${p.id}`} className="group flex items-center justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-foreground group-hover:text-brand">{p.name}</span>
                          <span className="code text-muted-foreground">{codeOf(p)}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-display text-lg font-bold tabular-nums text-destructive">{available(p)}</span>
                          <span className="text-xs text-muted-foreground">mín. {p.min}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
              <Card className="animate-enter p-5 sm:p-6" style={{ "--i": 5 }}>
                <SectionTitle
                  title="Últimos movimientos"
                  action={
                    <Link to="/app/inventario?tab=movimientos" className="text-sm font-semibold text-brand hover:underline">
                      Ver todo
                    </Link>
                  }
                />
                <ul className="mt-4 space-y-3">
                  {state.movements.slice(0, 5).map((mv) => (
                    <MovementRow key={mv.id} mv={mv} product={productById[mv.productId]} />
                  ))}
                </ul>
              </Card>
            </section>
          </>
        )}
      </div>

      <IndicatorDetail detail={detail} onClose={() => setDetail(null)} />
    </div>
  );
}

// Aviso de sincronización con el sistema del Taller: si falta un registro, las
// cifras que lo incluyen se marcan como preliminares (no se presentan como definitivas)
function SyncNotice({ syncedAt, onSync }) {
  const hhmm = (d) => d.toLocaleTimeString("es-PA", { hour: "2-digit", minute: "2-digit" });
  return (
    <div role="status" aria-live="polite">
      {syncedAt ? (
        <p className="animate-fade flex items-center gap-2 rounded-xl border border-emerald-600/20 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <CheckCheck size={16} aria-hidden="true" />
          Sincronizado con el Taller a las {hhmm(syncedAt)}. Las cifras están completas.
        </p>
      ) : (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-600/30 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex gap-2">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              <strong>Taller: 1 registro sin sincronizar</strong> (entrega de la OT-2479, B/. 46.00). Las cifras que incluyen al Taller son
              preliminares hasta recibirlo.
            </span>
          </p>
          <button type="button" onClick={onSync} className={`${modalStyles.secondary} h-9 shrink-0 px-3`}>
            <RefreshCw size={15} aria-hidden="true" /> Sincronizar ahora
          </button>
        </div>
      )}
    </div>
  );
}

// Pestaña Hoy: ventas del día, las cuatro cifras del mes y lo que hay que atender
function TodayView({ m, fin, state, open, prelim }) {
  const today = new Date();
  const todayDocs = state.sales.filter(
    (s) => ["facturada"].includes(s.status) && new Date(s.date).toDateString() === today.toDateString(),
  );
  const byMethod = {};
  todayDocs.forEach((s) => s.payments.forEach((p) => (byMethod[p.method] = (byMethod[p.method] || 0) + p.amount)));
  const workingDays = state.monthSeries.filter((d) => d.counter > 0);
  const dailyAvg = workingDays.length ? workingDays.reduce((a, d) => a + d.counter + d.taller, 0) / workingDays.length : 0;
  const month = monthName();

  return (
    <>
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="animate-enter relative overflow-hidden rounded-2xl blueprint-surface text-white p-6 sm:p-8 shadow-md lg:row-span-2 flex flex-col">
          <div className="absolute top-0 inset-x-0 h-1 bg-signal" />
          <div className="flex items-center gap-2">
            <TrendingUp size={15} className="text-signal" aria-hidden="true" />
            <h3 className="font-sans text-sm font-medium text-white/80">Ventas del día</h3>
          </div>
          <div className="mt-2 font-display text-5xl sm:text-6xl font-bold tabular-nums tracking-tight">{money(m.salesToday)}</div>
          <p className="mt-2 text-sm text-white/75">
            {m.todayCount} venta{m.todayCount !== 1 ? "s" : ""} · promedio diario {moneyShort(dailyAvg)}
          </p>

          <div className="mt-auto pt-8">
            <p className="mb-2 text-xs font-semibold text-white/75">Cobrado hoy por medio de pago</p>
            <ul className="space-y-1.5 text-sm">
              {Object.keys(byMethod).length === 0 && <li className="text-white/75">Aún no hay cobros hoy.</li>}
              {Object.entries(byMethod).map(([method, amount]) => (
                <li key={method} className="flex items-center justify-between gap-3 border-b border-white/10 pb-1.5">
                  <span className="text-white/80">{method}</span>
                  <span className="font-semibold tabular-nums">{money(amount)}</span>
                </li>
              ))}
            </ul>
            <Link to="/app/ventas" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-signal hover:underline">
              Ver ventas <ChevronRight size={15} />
            </Link>
          </div>
        </div>

        <KpiCard i={1} icon={CalendarRange} label="Ventas del mes" value={moneyShort(fin.sales)} hint={month} prelim={prelim} onOpen={() => open("ventas")} />
        <KpiCard i={2} icon={PiggyBank} label="Utilidad estimada" value={moneyShort(fin.operating)} hint={`Margen ${(fin.margin * 100).toFixed(1)} %`} tone="signal" onOpen={() => open("utilidad")} prelim={prelim} />
        <KpiCard i={3} icon={ShoppingCart} label="Compras del mes" value={moneyShort(fin.purchases)} hint={month} onOpen={() => open("compras")} />
        <KpiCard i={4} icon={Receipt} label="Gastos del mes" value={moneyShort(fin.expenses)} hint={month} onOpen={() => open("gastos")} />
      </section>

      <Card className="animate-enter p-5 sm:p-6" style={{ "--i": 5 }}>
        <SectionTitle title="Por atender" subtitle="Lo que necesita una acción hoy" />
        <ul className="mt-3 grid gap-x-8 md:grid-cols-2 xl:grid-cols-3">
          <AttentionRow to="/app/aprobaciones" icon={CheckCheck} label="Aprobaciones pendientes" count={m.pendingApprovals} tone="amber" />
          <AttentionRow to="/app/inventario?filtro=bajo" icon={AlertTriangle} label="Productos bajo mínimo" count={m.lowStock.length} tone="red" />
          <AttentionRow to="/app/ventas?estado=aprobada" icon={Clock} label="Pagos por verificar" count={m.toVerify.length} tone="amber" />
          <AttentionRow to="/app/ventas?estado=aprobada" icon={PackageCheck} label="Pagadas por entregar" count={m.toDeliver.length} tone="brand" />
          <AttentionRow to="/app/ventas?tab=pedidos" icon={Truck} label="Pedidos especiales atrasados" count={m.specialLate.length} tone="red" />
          <AttentionRow to="/app/ventas?estado=enviada" icon={FileText} label="Cotizaciones abiertas" count={m.openQuotes.length} tone="brand" />
        </ul>
      </Card>
    </>
  );
}

function AttentionRow({ to, icon: Icon, label, count, tone }) {
  const color = count === 0 ? "text-muted-foreground bg-muted" : tone === "red" ? "text-destructive bg-destructive/10" : tone === "amber" ? "text-amber-700 bg-amber-50" : "text-brand bg-brand-muted";
  return (
    <li>
      <Link to={to} className="pressable group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted">
        <span className={`grid h-8 w-8 place-items-center rounded-lg ${color}`}>
          <Icon size={16} />
        </span>
        <span className="flex-1 text-sm text-foreground">{label}</span>
        <span className="font-display text-lg font-bold tabular-nums">{count}</span>
        <ChevronRight size={15} className="text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

function SalesChart({ series, today }) {
  const days = [...series, { day: new Date().getDate(), counter: today, taller: 0, isToday: true }];
  const max = Math.max(...days.map((d) => d.counter + d.taller), 1);
  const total = days.reduce((a, d) => a + d.counter + d.taller, 0);
  const best = days.reduce((a, d) => (d.counter + d.taller > a.counter + a.taller ? d : a), days[0]);
  return (
    <>
      <SectionTitle
        title="Ventas diarias del mes"
        subtitle={`${moneyShort(total)} acumulado en el mes`}
        action={
          <div className="hidden sm:flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand" />Mostrador</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand/35" />Taller</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-signal" />Hoy</span>
          </div>
        }
      />
      <p className="sr-only">
        Gráfico de barras de ventas diarias. Acumulado {money(total)} en {days.length} días; el día más alto fue el {best.day} con {money(best.counter + best.taller)}.
      </p>
      <div className="mt-6 flex h-64 items-end gap-[3px] sm:gap-1.5" aria-hidden="true">
        {days.map((d, i) => {
          const h = ((d.counter + d.taller) / max) * 100;
          const tallerShare = d.counter + d.taller ? (d.taller / (d.counter + d.taller)) * 100 : 0;
          return (
            <div key={d.day} className="group relative flex h-full flex-1 flex-col items-center justify-end">
              <div
                className="animate-grow-y flex w-full flex-col overflow-hidden rounded-t-[4px]"
                style={{ height: `${Math.max(h, d.counter + d.taller ? 2 : 0)}%`, "--i": i }}
              >
                <div className="w-full bg-brand/35" style={{ height: `${tallerShare}%` }} />
                <div className={`w-full flex-1 ${d.isToday ? "bg-signal" : "bg-brand group-hover:bg-brand/85"}`} />
              </div>
              <div className="pointer-events-none absolute bottom-full mb-2 hidden whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white shadow-lg group-hover:block z-10">
                <span className="font-semibold">Día {d.day}</span> · {money(d.counter + d.taller)}
                {d.taller > 0 && <span className="block text-white/60">Taller {money(d.taller)}</span>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground tabular-nums">
        <span>1</span>
        <span>{Math.ceil(days.length / 2)}</span>
        <span>Hoy</span>
      </div>
    </>
  );
}

function TopSold({ products }) {
  const top = [...products].sort((a, b) => b.sold30 * b.price - a.sold30 * a.price).slice(0, 6);
  const max = top[0] ? top[0].sold30 * top[0].price : 1;
  return (
    <>
      <SectionTitle title="Más vendidos" subtitle="Últimos 30 días, por monto" />
      <ul className="mt-4 space-y-3.5">
        {top.map((p, i) => (
          <li key={p.id}>
            <Link to={`/app/catalogo/${p.id}`} className="group block">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-medium text-foreground group-hover:text-brand">
                  {p.name} <span className="text-muted-foreground font-normal">· {p.brand}</span>
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{num(p.sold30)} u.</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                <div className="animate-grow h-full rounded-full bg-brand" style={{ width: `${((p.sold30 * p.price) / max) * 100}%`, "--i": i }} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function MovementRow({ mv, product }) {
  const meta = {
    Entrada: [ArrowDownLeft, "text-emerald-600 bg-emerald-50"],
    Devolución: [ArrowDownLeft, "text-emerald-600 bg-emerald-50"],
    Salida: [ArrowUpRight, "text-brand bg-brand-muted"],
    "Entrega a Taller": [ArrowUpRight, "text-amber-700 bg-amber-50"],
    Traslado: [ArrowLeftRight, "text-sky-700 bg-sky-50"],
    "A cuarentena": [ArrowLeftRight, "text-destructive bg-destructive/10"],
    Reserva: [Clock, "text-muted-foreground bg-muted"],
    "Libera reserva": [Clock, "text-muted-foreground bg-muted"],
    Ajuste: [AlertTriangle, "text-amber-700 bg-amber-50"],
    Reubicación: [ArrowLeftRight, "text-sky-700 bg-sky-50"],
  }[mv.type] || [ArrowLeftRight, "bg-muted"];
  const [Icon, cls] = meta;
  const q = movementQty(mv);
  return (
    <li className="flex items-center gap-3">
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${cls}`}>
        <Icon size={15} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-foreground">
          <span className="font-medium">{mv.type}</span> · {product?.name}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {fmtDateTime(mv.date)} · {mv.ref}
        </span>
        {(mv.note || mv.flag) && (
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {mv.flag && <span className="rounded bg-amber-50 px-1.5 font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/30">Sin motivo identificado</span>}
            {mv.note}
            {mv.user && /aprobó/.test(mv.user) && <span>· {mv.user}</span>}
          </span>
        )}
      </span>
      <span className="shrink-0 text-right">
        <span className={`block font-display text-base font-bold tabular-nums ${q.tone}`}>
          {q.amount} <span className="text-xs font-semibold">{Math.abs(mv.qty) === 1 ? "unidad" : "unidades"}</span>
        </span>
        <span className="block text-[11px] text-muted-foreground">{q.what}</span>
      </span>
    </li>
  );
}

// Qué significa la cantidad de cada movimiento: si suma, resta o solo cambia de lugar
function movementQty(mv) {
  const zone = (z) => ZONES[z]?.name || "la bodega";
  const n = Math.abs(mv.qty);
  switch (mv.type) {
    case "Entrada":
    case "Devolución":
      return { amount: `+${n}`, tone: "text-emerald-700", what: `entraron a ${zone(mv.to)}` };
    case "Salida":
      return { amount: `−${n}`, tone: "text-foreground", what: `salieron de ${zone(mv.from)} (venta)` };
    case "Entrega a Taller":
      return { amount: `−${n}`, tone: "text-foreground", what: `se entregaron al mecánico · desde ${zone(mv.from)}` };
    case "Traslado":
    case "A cuarentena":
      return { amount: String(n), tone: "text-sky-700", what: `de ${zone(mv.from)} a ${zone(mv.to)} · el total no cambia` };
    case "Reubicación":
      return { amount: String(n), tone: "text-sky-700", what: `cambiaron de estante · el total no cambia` };
    case "Reserva":
      return { amount: String(n), tone: "text-muted-foreground", what: `apartadas · siguen en ${zone(mv.from)}` };
    case "Libera reserva":
      return { amount: String(n), tone: "text-muted-foreground", what: `vuelven a estar disponibles en ${zone(mv.from)}` };
    case "Ajuste":
      return mv.qty < 0
        ? { amount: `−${n}`, tone: "text-destructive", what: `se restaron en ${zone(mv.from)}` }
        : { amount: `+${n}`, tone: "text-emerald-700", what: `se sumaron en ${zone(mv.from)}` };
    default:
      return { amount: String(mv.qty), tone: "text-foreground", what: "" };
  }
}

// Estado de resultados en una línea: de ventas a resultado operativo
function ResultsFlow({ fin, areaLabel, onOpen, prelim }) {
  const steps = [
    { key: "ventas_netas", label: "Ventas netas", value: fin.sales },
    { key: "costo", op: Minus, label: "Costo de ventas", value: fin.cost },
    { key: "bruta", op: Equal, label: "Utilidad bruta", value: fin.gross, strong: true },
    { key: "gastos", op: Minus, label: "Gastos", value: fin.expenses },
    { key: "operativo", op: Equal, label: "Resultado operativo", value: fin.operating, strong: true, accent: true },
  ];
  return (
    <Card className="animate-enter p-5 sm:p-6" style={{ "--i": 5 }}>
      <SectionTitle title="Estado de resultados" subtitle={`${areaLabel} · ${fin.label} · sin ITBMS${prelim ? " · preliminar" : ""}`} />
      <ol className="mt-5 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-5">
        {steps.map(({ key, op: Op, label, value, strong, accent }) => (
          <li key={label} className={accent ? "col-span-2 sm:col-span-1" : ""}>
            <button type="button" onClick={() => onOpen(key)} className="pressable -m-2 w-[calc(100%+1rem)] rounded-xl p-2 text-left transition-colors hover:bg-muted/60">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              {Op && <Op size={12} className="text-brand" />}
              {label}
            </div>
            <div
              className={`mt-1 font-display tabular-nums tracking-tight ${strong ? "text-2xl font-bold" : "text-xl font-semibold text-foreground/80"} ${
                accent ? (value >= 0 ? "text-emerald-700" : "text-destructive") : ""
              }`}
            >
              {moneyShort(value)}
            </div>
            </button>
          </li>
        ))}
      </ol>
    </Card>
  );
}

const STAT_TONE = { red: "text-destructive", amber: "text-amber-700", green: "text-emerald-700" };

function Stat({ label, value, hint, tone, onClick }) {
  return (
    <button type="button" onClick={onClick} className="-mx-2 flex w-[calc(100%+1rem)] items-baseline justify-between gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-muted/60">
      <span className="text-sm text-muted-foreground">
        {label}
        {hint && <span className="block text-xs">{hint}</span>}
      </span>
      <span className={`shrink-0 font-semibold tabular-nums ${STAT_TONE[tone] || "text-foreground"}`}>{value}</span>
    </button>
  );
}

// Caja, inventario y Taller: indicadores mínimos del levantamiento
function OperationsRow({ state, m, onOpen }) {
  const today = new Date().toDateString();
  const confirmed = state.sales
    .filter((s) => new Date(s.date).toDateString() === today)
    .flatMap((s) => s.payments)
    .filter((p) => p.verified)
    .reduce((a, p) => a + p.amount, 0);
  const deposits = state.specialOrders.filter((o) => o.status !== "entregado").reduce((a, o) => a + o.deposit, 0);
  const last = closedSessions(state)[0];
  const diff = last ? diffTotal(last) : 0;

  const missing = state.products.filter((p) => available(p) <= 0).length;
  const slow = state.products.filter((p) => p.sold30 <= 2).length;
  const toReceive = state.purchases.filter((p) => ["enviada", "parcial"].includes(p.status)).length;

  const open = state.tallerRequests.filter((t) => ["pendiente_aprobacion", "solicitada", "reservada", "entregada"].includes(t.status));
  const late = state.tallerRequests.filter((t) => t.status === "pendiente_aprobacion" && Date.now() - new Date(t.date) > 2 * 36e5).length;

  const cards = [
    {
      title: "Caja",
      Icon: Wallet,
      to: "/app/caja",
      rows: [
        { id: "cobros", label: "Cobros confirmados hoy", value: money(confirmed), hint: "Efectivo, tarjeta y pagos verificados" },
        { id: "anticipos", label: "Anticipos de pedidos", value: money(deposits), hint: "No se suman a ventas hasta entregar" },
        {
          id: "cierre", label: "Diferencia del último cierre",
          value: money(diff),
          hint: last ? `${fmtDateTime(last.closedAt)} · ${last.closedBy}` : "",
          tone: diff === 0 ? "green" : "red",
        },
      ],
    },
    {
      title: "Inventario",
      Icon: Warehouse,
      to: "/app/inventario",
      rows: [
        { id: "valor", label: "Valor del inventario", value: moneyShort(m.stockValue), hint: "A costo, zonas Principal y Taller" },
        { id: "faltantes", label: "Faltantes", value: num(missing), hint: "Sin disponible para vender", tone: missing ? "red" : undefined },
        { id: "rotacion", label: "Baja rotación", value: num(slow), hint: "2 ventas o menos en 30 días", tone: slow ? "amber" : undefined },
        { id: "recibir", label: "Compras por recibir", value: num(toReceive), hint: "Órdenes enviadas o parciales" },
      ],
    },
    {
      title: "Taller",
      Icon: Wrench,
      to: "/app/taller",
      rows: [
        { id: "taller_abiertas", label: "Solicitudes abiertas", value: num(open.length), hint: "Por aprobar, listas o entregadas sin instalar" },
        { id: "taller_atrasadas", label: "Atrasadas", value: num(late), hint: "Más de 2 horas esperando aprobación", tone: late ? "red" : undefined },
        {
          id: "consumo", label: "Consumo de repuestos",
          value: moneyShort(state.monthSeries.reduce((a, d) => a + d.taller, 0)),
          hint: `Piezas entregadas al Taller · ${monthName()}`,
        },
      ],
    },
  ];

  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {cards.map(({ title, Icon, to, rows }, i) => (
        <Card key={title} className="animate-enter flex flex-col p-5 sm:p-6" style={{ "--i": i }}>
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-muted text-brand">
              <Icon size={16} />
            </span>
            <h3 className="font-sans text-base font-semibold">{title}</h3>
          </div>
          <div className="mt-2 flex-1 divide-y divide-border">
            {rows.map((r) => (
              <Stat key={r.label} {...r} onClick={() => onOpen(r.id)} />
            ))}
          </div>
          <Link to={to} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
            Ver detalle <ChevronRight size={15} />
          </Link>
        </Card>
      ))}
    </section>
  );
}

// Margen por categoría (últimos 30 días) con el mismo semáforo de la cotización
const BAR = { green: "bg-emerald-500", amber: "bg-amber-500", red: "bg-destructive" };
const TXT = { green: "text-emerald-700", amber: "text-amber-700", red: "text-destructive" };

// Reportes mínimos del documento: ventas por marca y por vendedor
function SalesBreakdown({ state }) {
  const brands = {};
  for (const p of state.products) brands[p.brand] = (brands[p.brand] ?? 0) + p.sold30 * p.price;
  const sellers = {};
  for (const s of state.sales.filter((x) => ["facturada"].includes(x.status)))
    sellers[s.seller] = (sellers[s.seller] ?? 0) + lineTotals(s.lines, s.discount).subtotal;
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
  const Block = ({ title, subtitle, rows }) => {
    const max = rows[0]?.[1] || 1;
    return (
      <div>
        <SectionTitle title={title} subtitle={subtitle} />
        <ul className="mt-4 space-y-2.5">
          {rows.map(([k, v]) => (
            <li key={k} className="grid grid-cols-[minmax(0,8rem)_1fr_5.5rem] items-center gap-3 text-sm">
              <span className="truncate">{k}</span>
              <span className="h-2 overflow-hidden rounded-full bg-muted">
                <span className="animate-grow block h-full rounded-full bg-brand" style={{ width: `${(v / max) * 100}%` }} />
              </span>
              <span className="text-right font-semibold tabular-nums">{money(v)}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  };
  return (
    <Card className="animate-enter grid gap-8 p-5 sm:p-6 md:grid-cols-2" style={{ "--i": 10 }}>
      <Block title="Ventas por marca" subtitle="Últimos 30 días · las 6 principales" rows={top(brands, 6)} />
      <Block title="Ventas por vendedor" subtitle="Documentos cobrados de la demo" rows={top(sellers, 6)} />
    </Card>
  );
}

function MarginByCategory({ products, onOpen }) {
  const by = {};
  for (const p of products) {
    const c = (by[p.category] ??= { sales: 0, cost: 0 });
    c.sales += p.sold30 * p.price;
    c.cost += p.sold30 * p.cost;
  }
  const rows = Object.entries(by)
    .map(([category, v]) => ({ category, ...v, margin: marginOf(v.sales, v.cost) }))
    .sort((a, b) => a.margin - b.margin);
  const low = products.filter((p) => marginOf(p.price, p.cost) < 0.2);

  return (
    <Card className="animate-enter p-5 sm:p-6" style={{ "--i": 9 }}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <SectionTitle title="Margen por categoría" subtitle="Últimos 30 días" />
        <MarginLegend />
      </div>
      <div className="mt-5 grid gap-x-8 gap-y-1 md:grid-cols-2">
        {rows.map((r) => {
          const tone = marginTone(r.margin);
          return (
            <button
              key={r.category}
              type="button"
              onClick={() => onOpen(r.category)}
              className="-mx-2 grid grid-cols-[minmax(0,9rem)_1fr_5.5rem] items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted/60"
            >
              <span className="truncate text-sm text-foreground">{r.category}</span>
              <span className="h-2 overflow-hidden rounded-full bg-muted">
                <span className={`animate-grow block h-full rounded-full ${BAR[tone]}`} style={{ width: `${Math.max(3, Math.min(100, r.margin * 160))}%` }} />
              </span>
              <span className={`inline-flex items-center justify-end gap-1 text-sm font-semibold tabular-nums ${TXT[tone]}`}>
                <MarginIcon tone={tone} />
                {(r.margin * 100).toFixed(1)} %<span className="sr-only">, {MARGIN_LABEL[tone]}</span>
              </span>
            </button>
          );
        })}
      </div>
      {low.length > 0 && (
        <div className="mt-5 rounded-xl border border-amber-600/25 bg-amber-50/60 p-4">
          <p className="text-sm font-semibold text-foreground">Piezas con margen bajo o pérdida</p>
          <ul className="mt-2 divide-y divide-amber-600/15">
            {low.map((p) => {
              const mg = marginOf(p.price, p.cost);
              return (
                <li key={p.id}>
                  <Link to={`/app/catalogo/${p.id}`} className="flex items-center gap-3 py-2 text-sm hover:text-brand">
                    <MarginIcon tone={marginTone(mg)} />
                    <span className="min-w-0 flex-1 truncate">
                      {p.name}
                      {p.note && <span className="text-muted-foreground"> · {p.note}</span>}
                    </span>
                    <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">Costo {money(p.cost)} · Precio {money(p.price)}</span>
                    <span className={`w-14 text-right font-semibold tabular-nums ${TXT[marginTone(mg)]}`}>{(mg * 100).toFixed(1)} %<span className="sr-only">, {MARGIN_LABEL[marginTone(mg)]}</span></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Card>
  );
}
