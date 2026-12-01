// Página de un grupo: todas las piezas que entraron juntas (misma compra, mismo día),
// en lista como el catálogo. Dice de dónde vino el grupo y cómo está cada pieza:
// dónde está, si la caja sigue cerrada, si se vendió o está en cuarentena.
// Tocar una pieza abre su perfil.
import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ChevronRight, PackageCheck, Truck, FileText, UserRound, CalendarDays, Coins } from "lucide-react";
import { useDemo, UNIT_STATUS, PACK, packOf, LOT_ORIGIN } from "@/store/DemoStore";
import { Card, Segmented, SearchInput, EmptyState, Pill, Thumb, ZONES } from "@/components/ui/kit";
import { modalStyles } from "@/components/ui/modalStyles";
import { UnitModal, UnitStatus } from "@/components/inventory/Units";
import { fmtDate, fmtDateTime, money } from "@/lib/format";
import { codeOf, brandOf } from "@/lib/catalog";
import { useRole } from "@/lib/role";

const DAY = 864e5;
const norm = (s) => String(s ?? "").toLowerCase().replace(/[\s\-./]/g, "");

const FILTERS = [
  { value: "local", label: "En el local", test: (u) => !!u.place },
  { value: "cerrada", label: "Cajas cerradas", test: (u) => u.place && packOf(u) === "cerrada" },
  { value: "abierta", label: "Cajas abiertas", test: (u) => u.place && packOf(u) === "abierta" },
  { value: "cuarentena", label: "Cuarentena", test: (u) => u.status === "cuarentena" },
  { value: "salieron", label: "Ya salieron", test: (u) => !u.place },
  { value: "todas", label: "Todas", test: () => true },
];

export default function GroupDetail() {
  const { lotId } = useParams();
  const { state, supplierById } = useDemo();
  const { can } = useRole();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);

  const found = useMemo(() => {
    for (const p of state.products) for (const lot of p.lots || []) if (lot.id === lotId) return { p, lot };
    return null;
  }, [state.products, lotId]);

  if (!found)
    return <EmptyState title="Grupo no encontrado" text={`No hay ningún grupo con el código ${lotId}.`} action={<Link className={modalStyles.secondary} to="/app/catalogo">Volver al catálogo</Link>} />;

  const { p, lot } = found;
  const units = (lot.units || []).slice().sort((a, b) => a.n - b.n);
  const count = (t) => units.filter(t).length;
  const filter = FILTERS.find((f) => f.value === params.get("ver")) ?? FILTERS[0];
  const setFilter = (v) => {
    const next = new URLSearchParams(params);
    v === "local" ? next.delete("ver") : next.set("ver", v);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const list = units.filter(filter.test).filter((u) => !q || norm([u.id, u.serial, u.place].join(" ")).includes(norm(q)));
  const supplier = supplierById[lot.supplierId]?.name;
  const days = Math.max(0, Math.floor((Date.now() - new Date(lot.date)) / DAY));
  const here = count((u) => u.place);

  const facts = [
    { icon: PackageCheck, label: "Orden de compra", value: lot.poId ? <Link to={`/app/compras?orden=${lot.poId}`} className="code font-semibold underline decoration-border underline-offset-2 hover:text-brand">{lot.poId}</Link> : `${LOT_ORIGIN[lot.origin] ?? "Entrada"}${lot.ref ? ` ${lot.ref}` : ""}` },
    { icon: Truck, label: "Proveedor", value: supplier ?? "—" },
    { icon: UserRound, label: "Quién lo entregó", value: lot.deliveredBy || "No se anotó" },
    { icon: FileText, label: "Factura", value: lot.invoice ? <span className="code">{lot.invoice}</span> : "—" },
    { icon: UserRound, label: "Quién lo recibió", value: lot.by || "—" },
    { icon: CalendarDays, label: "Llegó", value: `${fmtDateTime(lot.date)} · hace ${days} ${days === 1 ? "día" : "días"}` },
    can.costs && { icon: Coins, label: "Costo", value: `${money(lot.unitCost)} c/u` },
  ].filter(Boolean);

  const tiles = [
    { label: "Entraron", value: units.length },
    { label: "En el local", value: here },
    { label: "Cajas cerradas", value: count((u) => u.place && packOf(u) === "cerrada"), tone: "text-emerald-700" },
    { label: "Cajas abiertas", value: count((u) => u.place && packOf(u) === "abierta"), tone: "text-amber-700" },
    { label: "En cuarentena", value: count((u) => u.status === "cuarentena"), tone: "text-destructive" },
    { label: "Ya salieron", value: units.length - here },
  ];

  return (
    <div className="space-y-6">
      <nav aria-label="Ruta" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <Link to="/app/catalogo" className="hover:text-brand">Catálogo</Link>
        <ChevronRight size={14} />
        <Link to={`/app/catalogo/${p.id}?vista=grupo`} className="code hover:text-brand">{p.sku}</Link>
        <ChevronRight size={14} />
        <span className="code text-foreground">{lot.id}</span>
      </nav>

      <div className="flex items-start gap-4">
        <Thumb product={p} className="hidden h-16 w-16 rounded-2xl sm:grid" />
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">Grupo de piezas</p>
          <h2 className="font-mono text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{lot.id}</h2>
          <p className="mt-0.5">
            <Link to={`/app/catalogo/${p.id}`} className="font-semibold text-foreground hover:text-brand">{p.name}</Link>
            <span className="text-muted-foreground"> · {brandOf(p)} · <span className="code">{codeOf(p)}</span></span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map((t) => (
          <Card key={t.label} className="p-4">
            <p className="text-xs text-muted-foreground">{t.label}</p>
            <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${t.tone ?? "text-foreground"}`}>{t.value}</p>
          </Card>
        ))}
      </div>

      <Card className="p-5 sm:p-6">
        <h3 className="font-sans text-sm font-semibold">De dónde viene</h3>
        <dl className="mt-3 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {facts.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-2.5">
              <Icon size={16} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-medium text-foreground">{value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </Card>

      <section aria-label="Piezas del grupo" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={filter.value}
            onChange={setFilter}
            options={FILTERS.map((f) => ({ value: f.value, label: f.label, count: count(f.test) }))}
          />
          <SearchInput value={q} onChange={setQ} placeholder="Código, serie o ubicación" className="w-full sm:w-64" />
        </div>

        {list.length === 0 ? (
          <EmptyState title="Ninguna pieza en esta vista" text="Prueba con otro filtro." />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <ul className="divide-y divide-border">
              {list.map((u) => {
                const last = u.events[u.events.length - 1];
                const pack = PACK[packOf(u)];
                return (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => setOpen(u.id)}
                      className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-muted/40 sm:grid-cols-[9rem_7rem_1fr_9rem_1fr]"
                    >
                      <span className="flex flex-col">
                        <span className="font-mono text-sm font-bold text-foreground">{u.id}</span>
                        <span className="text-xs text-muted-foreground">Pieza {u.n} de {units.length}</span>
                      </span>
                      <span className="text-sm sm:order-none">
                        {u.place ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span className={`h-1.5 w-1.5 rounded-full ${ZONES[u.zone]?.dot}`} aria-hidden="true" />
                            <span className="code">{u.place}</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Fuera</span>
                        )}
                      </span>
                      <span className="col-span-2 sm:col-span-1">
                        <UnitStatus unit={u} />
                      </span>
                      <span className="col-span-2 sm:col-span-1">
                        {u.place ? <Pill tone={pack.tone}>{pack.label}</Pill> : <span className="text-xs text-muted-foreground">—</span>}
                        {u.serial && <span className="ml-2 text-xs text-muted-foreground">Serie <span className="code">{u.serial}</span></span>}
                      </span>
                      <span className="col-span-2 text-xs text-muted-foreground sm:col-span-1 sm:text-right">
                        {last.type} · {fmtDate(last.at)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {open && <UnitModal uid={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
