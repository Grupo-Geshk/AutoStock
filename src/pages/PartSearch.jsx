import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Globe, ExternalLink, ChevronRight, SearchX, Truck, Clock, Boxes, FileText, ClipboardPlus, Check, ArrowLeft, Info } from "lucide-react";
import { useDemo, available, isLow } from "@/store/DemoStore";
import { externalCatalog } from "@/data/external";
import { money } from "@/lib/format";
import { Card, SearchInput, EmptyState, SectionTitle, Pill } from "@/components/ui/kit";
import { useRole } from "@/lib/role";
import { modalStyles } from "@/components/ui/modalStyles";

const norm = (s) => String(s).toLowerCase().replace(/[\s\-./]/g, "");

function useExternal() {
  const { state } = useDemo();
  return useMemo(() => externalCatalog(state.products), [state.products]);
}

// Franja que distingue todo lo externo de nuestro catálogo
function ExternalBanner({ children }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-dashed border-sky-600/40 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:bg-sky-950/40 dark:text-sky-100">
      <Globe size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

function OwnStatus({ item, products }) {
  const p = item.productId && products.find((x) => x.id === item.productId);
  if (!p) return <Pill tone="neutral">No lo tenemos</Pill>;
  return <Pill tone={isLow(p) ? "amber" : "green"}>Lo tenemos · {available(p)} disp.{isLow(p) ? " · bajo mínimo" : ""}</Pill>;
}

// ---------------------------------------------------------------------------
// Consulta de piezas: catálogo externo (API simulada)
// ---------------------------------------------------------------------------
export default function PartSearch() {
  const { state } = useDemo();
  const ext = useExternal();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") || "");

  const update = (v) => {
    setQ(v);
    setParams(v ? { q: v } : {}, { replace: true });
  };

  const results = useMemo(() => {
    const k = norm(q);
    if (k.length < 2) return null;
    return ext.filter((x) => norm([x.name, x.brand, x.category, ...x.codes, ...x.fitment].join(" ")).includes(k));
  }, [ext, q]);

  // Sin búsqueda: lo que se está acabando en bodega, para comparar precios afuera
  const low = useMemo(() => {
    const ids = new Set(state.products.filter(isLow).map((p) => p.id));
    return ext.filter((x) => ids.has(x.productId)).slice(0, 6);
  }, [ext, state.products]);

  return (
    <div className="space-y-6">
      <ExternalBanner>
        <strong>Catálogo externo.</strong> Lo que se consigue afuera y cuánto cuesta en cada fuente. No es nuestro
        inventario: para eso está el Catálogo del taller. En producción se conecta a la API del catálogo externo; aquí
        los datos son simulados.
      </ExternalBanner>

      <Card className="p-4 sm:p-5">
        <SearchInput value={q} onChange={update} autoFocus placeholder="Código OEM, nombre de la pieza o vehículo. Ej.: 90915-YZZE1, radiador, Hilux" />
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Prueba:
          {["90915YZZE1", "radiador", "sensor", "Hilux", "amortiguador"].map((ex) => (
            <button key={ex} onClick={() => update(ex)} className="pressable rounded-md border border-border bg-background px-2 py-0.5 code hover:border-sky-600/40 hover:text-sky-700">
              {ex}
            </button>
          ))}
        </div>
      </Card>

      {results ? (
        results.length ? (
          <ExternalList items={results} />
        ) : (
          <EmptyState icon={SearchX} title="Sin resultados en el catálogo externo" text="Prueba con otro código o con el nombre de la pieza." />
        )
      ) : (
        <section>
          <h2 className="mb-1 text-lg font-bold">Se está acabando en bodega</h2>
          <p className="mb-3 text-sm text-muted-foreground">Piezas bajo mínimo y lo que cuestan afuera hoy.</p>
          <ExternalList items={low} />
        </section>
      )}
    </div>
  );
}

function ExternalList({ items }) {
  const { state } = useDemo();
  return (
    <ul className="grid gap-3 xl:grid-cols-2">
      {items.map((x, i) => {
        const best = x.offers[0];
        const fastest = Math.min(...x.offers.map((o) => o.days));
        return (
          <li key={x.id} className="animate-enter" style={{ "--i": i }}>
            <Link
              to={`/app/busqueda/${x.id}`}
              className="pressable group flex h-full flex-col gap-3 rounded-2xl border border-dashed border-sky-600/30 bg-card p-4 transition-colors hover:border-sky-600/60 sm:p-5"
            >
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                  <Globe size={20} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-foreground group-hover:text-sky-700">{x.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {x.brand} · <span className="code">{x.oem}</span>
                  </span>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-xs text-muted-foreground">desde</div>
                  <div className="font-display text-xl font-bold tabular-nums">{best ? money(best.cost) : "—"}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <OwnStatus item={x} products={state.products} />
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <Boxes size={12} aria-hidden="true" /> {x.offers.length} fuentes
                </span>
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <Truck size={12} aria-hidden="true" /> desde {fastest} {fastest === 1 ? "día" : "días"}
                </span>
                <ChevronRight size={15} className="ml-auto text-muted-foreground" aria-hidden="true" />
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Ficha externa: la pieza como se ve en las fuentes de afuera
// ---------------------------------------------------------------------------
export function ExternalDetail() {
  const { id } = useParams();
  const { state, dispatch } = useDemo();
  const { can, user } = useRole();
  const ext = useExternal();
  const x = ext.find((e) => e.id === id);
  const [noted, setNoted] = useState(false);

  if (!x)
    return (
      <EmptyState
        icon={SearchX}
        title="No se encontró en el catálogo externo"
        action={<Link to="/app/busqueda" className={modalStyles.secondary}>Volver a la consulta</Link>}
      />
    );

  const p = x.productId && state.products.find((pp) => pp.id === x.productId);
  const best = x.offers[0];
  const diff = p && best ? (best.cost - p.cost) / p.cost : null;

  return (
    <div className="space-y-6">
      <Link to="/app/busqueda" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft size={15} /> Consulta de piezas
      </Link>

      <ExternalBanner>
        <strong>Ficha externa.</strong> Información de las fuentes de afuera (API simulada). Los precios son costos de
        compra referenciales y pueden cambiar.
      </ExternalBanner>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
          <Globe size={30} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl font-bold sm:text-3xl">{x.name}</h2>
          <p className="mt-0.5 text-muted-foreground">
            {x.brand} · {x.category} · <span className="code">{x.oem}</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Pill tone="blue">Catálogo externo</Pill>
            <OwnStatus item={x} products={state.products} />
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="min-w-0 p-5 sm:p-6 lg:col-span-2">
          <SectionTitle title="Dónde se consigue" subtitle={`${x.offers.length} fuentes · ordenadas por costo`} />
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <caption className="sr-only">Ofertas externas</caption>
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 font-semibold">Fuente</th>
                  <th className="py-2 text-right font-semibold">Costo</th>
                  <th className="py-2 text-right font-semibold">Existencia</th>
                  <th className="py-2 text-right font-semibold">Entrega</th>
                  <th className="py-2 text-right font-semibold">Actualizado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {x.offers.map((o, i) => (
                  <tr key={o.source.id}>
                    <td className="py-3">
                      <span className="flex items-center gap-1.5 font-medium">
                        {o.source.name}
                        {i === 0 && <span className="rounded-full bg-emerald-50 px-1.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">Mejor costo</span>}
                      </span>
                      <span className="text-xs text-muted-foreground">{o.source.origin}</span>
                    </td>
                    <td className="py-3 text-right font-display text-base font-bold tabular-nums">{money(o.cost)}</td>
                    <td className={`py-3 text-right tabular-nums ${o.stock ? "" : "text-destructive"}`}>{o.stock ? o.stock : "Agotado"}</td>
                    <td className="py-3 text-right whitespace-nowrap text-muted-foreground">
                      <Truck size={13} className="-mt-0.5 mr-1 inline" aria-hidden="true" />
                      {o.days} {o.days === 1 ? "día" : "días"}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap text-xs text-muted-foreground">
                      <Clock size={12} className="-mt-0.5 mr-1 inline" aria-hidden="true" />
                      hace {o.hoursAgo} h
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground">
            <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
            Costos sin ITBMS ni flete. Las compras de afuera también pasan por una orden de compra aprobada.
          </p>
        </Card>

        <div className="min-w-0 space-y-6">
          <Card className="p-5 sm:p-6">
            <SectionTitle title="Aplica a" />
            <ul className="mt-3 space-y-1.5 text-sm">
              {x.fitment.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Según la fuente externa. No reemplaza la compatibilidad confirmada del taller.</p>
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionTitle title="Frente al catálogo del taller" />
            {p ? (
              <>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between"><dt className="text-muted-foreground">Disponible en mostrador</dt><dd className="font-semibold tabular-nums">{available(p)}</dd></div>
                  {can.costs && <div className="flex justify-between"><dt className="text-muted-foreground">Nuestro costo</dt><dd className="font-semibold tabular-nums">{money(p.cost)}</dd></div>}
                  <div className="flex justify-between"><dt className="text-muted-foreground">Nuestro precio de venta</dt><dd className="font-semibold tabular-nums">{money(p.price)}</dd></div>
                </dl>
                {can.costs && diff != null && (
                  <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${diff < 0 ? "bg-emerald-50 text-emerald-800" : "bg-muted text-foreground/80"}`}>
                    La mejor oferta está {Math.abs(diff * 100).toFixed(0)} % {diff < 0 ? "por debajo" : "por encima"} de nuestro costo.
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to={`/app/catalogo/${p.id}`} className={modalStyles.secondary}>
                    Ver nuestra ficha <ChevronRight size={15} />
                  </Link>
                  <Link to={`/app/ventas/nueva?add=${p.id}`} className={modalStyles.primary}>
                    <FileText size={15} /> Cotizar
                  </Link>
                </div>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm text-muted-foreground">No la tenemos. Si un cliente la pide, anótala para que cuente en las sugerencias de compra.</p>
                <div className="mt-4">
                  {noted ? (
                    <p role="status" className="text-sm font-medium text-emerald-700">
                      <Check size={14} className="-mt-0.5 mr-1 inline" aria-hidden="true" />
                      Anotada como demanda perdida (Bodega → Alertas).
                    </p>
                  ) : (
                    <button
                      type="button"
                      className={modalStyles.secondary}
                      onClick={() => {
                        dispatch({ type: "addLostDemand", q: `${x.name} ${x.oem}`, by: user });
                        setNoted(true);
                      }}
                    >
                      <ClipboardPlus size={16} /> Anotar como demanda perdida
                    </button>
                  )}
                </div>
              </>
            )}
          </Card>

          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ExternalLink size={12} aria-hidden="true" /> En producción, cada fuente enlaza a su página original.
          </p>
        </div>
      </div>
    </div>
  );
}
