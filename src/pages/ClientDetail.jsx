// Página del cliente. Primero lo del autorepuesto: cómo contactarlo, cómo
// facturarle y lo que ha cotizado y comprado aquí. El balance (qué tan rentable
// ha sido) solo lo ven los Administradores. AutoClient queda al final:
// un cliente copiado del Taller es nuestro desde que se copia.
import { useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ChevronRight, Phone, MessageCircle, Mail, FileText, Pencil, Car, Wrench, Store, MapPin, Building2, User,
  TriangleAlert, ArrowUpRight, Lock, CreditCard, BellRing, BellOff, ChevronDown,
} from "lucide-react";
import { useDemo, lineTotals } from "@/store/DemoStore";
import { useRole } from "@/lib/role";
import { money, fmtDate, fmtDateTime } from "@/lib/format";
import { Card, SectionTitle, Pill, StatusPill, EmptyState, Segmented } from "@/components/ui/kit";
import { modalStyles } from "@/components/ui/modalStyles";
import { KeyLink } from "@/components/catalog/Brands";
import { KINDS, RECEIVERS, CHANNELS, DOC_TYPES, kindLabel, docOf, addressOf, missingOf, balanceOf, waLink } from "@/lib/clients";

const pct = (n) => `${(n * 100).toFixed(1).replace(".", ",")} %`;

export default function ClientDetail() {
  const { id } = useParams();
  const { clientById } = useDemo();
  const { can } = useRole();
  const c = clientById[id];
  if (!c) return <EmptyState title="Cliente no encontrado" action={<Link className={modalStyles.secondary} to="/app/clientes">Volver a Clientes</Link>} />;

  const missing = missingOf(c);
  const phones = c.phones || [];

  return (
    <div className="space-y-6">
      <nav aria-label="Ruta" className="flex items-center gap-1 text-sm text-muted-foreground">
        <Link to="/app/clientes" className="hover:text-brand">Clientes</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span className="truncate text-foreground">{c.name}</span>
      </nav>

      {/* Encabezado */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="hidden h-16 w-16 shrink-0 place-items-center rounded-2xl bg-brand-muted font-display text-2xl font-bold text-brand sm:grid" aria-hidden="true">
            {c.name.charAt(0)}
          </span>
          <div className="min-w-0">
            <h2 className="text-2xl font-bold text-foreground sm:text-3xl">{c.name}</h2>
            <p className="mt-0.5 text-muted-foreground">
              {kindLabel(c)}
              {docOf(c) && <> · <span className="code">{docOf(c)}</span></>}
              {c.since && <> · cliente desde {fmtDate(c.since)}</>}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <TermsPill c={c} />
              {missing.length > 0 && <Pill tone="amber">Falta: {missing.join(", ")}</Pill>}
              {c.origin === "taller" ? (
                <Pill tone="brand" dot={false}><Wrench size={12} aria-hidden="true" /> También cliente del Taller</Pill>
              ) : (
                <Pill dot={false}><Store size={12} aria-hidden="true" /> Solo repuestos</Pill>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {phones[0] && (
            <>
              <a href={`tel:${phones[0]}`} className={modalStyles.secondary}><Phone size={16} /> Llamar</a>
              <a href={waLink(phones[0])} target="_blank" rel="noreferrer" className={modalStyles.secondary}><MessageCircle size={16} /> WhatsApp</a>
            </>
          )}
          {!c.generic && (
            <Link to={`/app/clientes/${c.id}/editar`} className={modalStyles.secondary}><Pencil size={16} /> Editar</Link>
          )}
          {can.page("ventas") && (
            <Link to={`/app/ventas/nueva?cliente=${c.id}`} className={modalStyles.primary}><FileText size={16} /> Cotizar</Link>
          )}
        </div>
      </div>

      {missing.length > 0 && (
        <Card className="flex flex-col gap-3 border-amber-500/30 bg-amber-50/40 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <p className="flex items-start gap-2 text-sm text-amber-900">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Faltan datos: <strong>{missing.join(", ")}</strong>. Se le puede vender igual;
              {c.kind === "comercial" ? " para la factura electrónica como contribuyente se necesitan RUC, DV y dirección." : " se completan cuando el cliente vuelva."}
            </span>
          </p>
          <Link to={`/app/clientes/${c.id}/editar`} className={`${modalStyles.secondary} shrink-0`}>Completar datos</Link>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <ClientData c={c} />
          {can.balance && !c.generic && <BalanceCard c={c} />}
          <Documents c={c} />
        </div>

        <div className="min-w-0 space-y-6">
          <Vehicles c={c} />
          <TermsCard c={c} />
          <OriginCard c={c} />
          {!can.balance && (
            <p className="flex items-start gap-2 px-1 text-xs text-muted-foreground">
              <Lock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
              El balance del cliente (ventas, costo, utilidad y margen) lo ven los Administradores.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, children }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-foreground">{children}</dd>
    </div>
  );
}
const Dash = () => <span className="text-muted-foreground">—</span>;

function ClientData({ c }) {
  const comercial = c.kind === "comercial";
  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle title="Datos del cliente" subtitle="Contacto y facturación en el autorepuesto" />
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <section aria-labelledby="h-contacto">
          <h3 id="h-contacto" className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Contacto</h3>
          <ul className="space-y-2">
            {(c.phones || []).map((p, i) => (
              <li key={p} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="code font-semibold">{p}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{i === 0 ? "Principal" : `Celular ${i + 1}`}</span>
                </span>
                <span className="flex shrink-0 gap-1">
                  <a href={`tel:${p}`} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Llamar al ${p}`}>
                    <Phone size={15} />
                  </a>
                  <a href={waLink(p)} target="_blank" rel="noreferrer" className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`WhatsApp al ${p}`}>
                    <MessageCircle size={15} />
                  </a>
                </span>
              </li>
            ))}
            {!c.phones?.length && <li className="text-sm text-amber-700">{c.generic ? "Cliente genérico de mostrador." : "Sin celular registrado."}</li>}
          </ul>
          <dl className="mt-4 space-y-2.5 text-sm">
            <Row label="Correo">{c.email ? <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:text-brand"><Mail size={13} aria-hidden="true" /> {c.email}</a> : <Dash />}</Row>
            <Row label="Prefiere">{CHANNELS[c.channel] || <Dash />}</Row>
            <Row label="Avisos y promociones">
              {c.optIn ? (
                <span className="inline-flex items-center gap-1"><BellRing size={13} aria-hidden="true" /> Aceptó recibirlos</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-muted-foreground"><BellOff size={13} aria-hidden="true" /> No (solo avisos de sus pedidos)</span>
              )}
            </Row>
          </dl>
        </section>

        <section aria-labelledby="h-factura">
          <h3 id="h-factura" className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Facturación</h3>
          <dl className="space-y-2.5 text-sm">
            <Row label="Tipo">
              <span className="inline-flex items-center gap-1">
                {comercial ? <Building2 size={13} aria-hidden="true" /> : <User size={13} aria-hidden="true" />}
                {c.generic ? "Consumidor final (genérico)" : KINDS[c.kind]?.label}
              </span>
            </Row>
            <Row label={c.docType ? DOC_TYPES[c.docType] : "Documento"}>
              {c.doc ? <span className="code">{c.doc}{c.docType === "ruc" && c.dv && <span className="text-muted-foreground"> · DV {c.dv}</span>}</span> : <Dash />}
            </Row>
            <Row label="Factura como">{RECEIVERS[c.receiver]?.label || <Dash />}</Row>
            {comercial && <Row label="Nombre comercial">{c.tradeName || <Dash />}</Row>}
            {comercial && (
              <Row label="Persona de contacto">
                {c.contact?.name ? <>{c.contact.name}{c.contact.role && <span className="text-muted-foreground"> · {c.contact.role}</span>}</> : <Dash />}
              </Row>
            )}
            <Row label="Dirección">
              {addressOf(c) ? <span className="inline-flex items-start gap-1"><MapPin size={13} className="mt-1 shrink-0" aria-hidden="true" /> {addressOf(c)}</span> : <Dash />}
            </Row>
          </dl>
        </section>
      </div>
      {c.notes && (
        <p className="mt-5 rounded-xl bg-muted/60 px-4 py-3 text-sm text-foreground/90">
          <span className="font-semibold">Nota: </span>{c.notes}
        </p>
      )}
    </Card>
  );
}

// Solo Administradores
function BalanceCard({ c }) {
  const { state, productById } = useDemo();
  const b = useMemo(() => balanceOf(state, c, productById), [state, c, productById]);
  const tone = b.margin >= 0.4 ? "text-emerald-700" : b.margin >= 0.25 ? "text-amber-700" : "text-destructive";
  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle
        title="Balance del cliente"
        subtitle="Qué tan rentable ha sido. Montos sin ITBMS."
        action={<span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"><Lock size={12} aria-hidden="true" /> Administración</span>}
      />
      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Ventas" value={money(b.sales)} note={`${b.purchases} compra${b.purchases !== 1 ? "s" : ""}`} />
        <Stat label="Utilidad bruta" value={money(b.profit)} note={`Costo ${money(b.cost)}`} />
        <Stat label="Margen" value={pct(b.margin)} valueClass={tone} note={b.margin >= 0.4 ? "Sano" : b.margin >= 0.25 ? "Ajustado" : "Bajo"} />
        <Stat label="Ticket promedio" value={money(b.ticket)} />
        <Stat label="Compra cada" value={b.every ? `${b.every} días` : "—"} note="En promedio, desde que es cliente" />
        <Stat label="Última compra" value={b.last ? fmtDate(b.last) : "—"} />
      </dl>
      <dl className="mt-5 grid gap-x-6 gap-y-2.5 border-t border-border pt-4 text-sm sm:grid-cols-2">
        <MiniRow label="Cotizado sin cerrar" value={b.openQuotes ? `${money(b.openQuoted)} · ${b.openQuotes} abierta${b.openQuotes !== 1 ? "s" : ""}` : "—"} />
        <MiniRow label="Cotizaciones vencidas" value={b.lostQuotes || "—"} />
        <MiniRow label="Descuentos dados" value={b.discounts ? money(b.discounts) : "—"} />
        <MiniRow label="Devoluciones" value={b.returnsCount ? `${money(b.returned)} · ${b.returnsCount}` : "—"} />
        <MiniRow label="Saldo de pedidos especiales" value={b.pendingOrders ? `${money(b.pendingBalance)} por cobrar` : "—"} />
      </dl>
      {b.legacy.purchases > 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          Incluye el historial del sistema anterior: {b.legacy.purchases} compras por {money(b.legacy.spent)}. En Auto Stock: {b.nowCount} venta{b.nowCount !== 1 ? "s" : ""} por {money(b.nowSales)}.
        </p>
      )}
    </Card>
  );
}
function Stat({ label, value, note, valueClass = "" }) {
  return (
    <div className="rounded-xl bg-muted/60 px-4 py-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`mt-0.5 font-display text-xl font-bold tabular-nums ${valueClass}`}>{value}</dd>
      {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}
function MiniRow({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{value}</dd>
    </div>
  );
}

// Cotizaciones y ventas del cliente. Al tocar una se ve esa cotización completa.
function Documents({ c }) {
  const { state, productById } = useDemo();
  const { can } = useRole();
  const [params, setParams] = useSearchParams();
  const filter = params.get("ver") || "";
  const openId = params.get("doc");
  const all = state.sales.filter((s) => s.clientId === c.id).sort((a, b) => b.date.localeCompare(a.date));
  const isQuote = (s) => s.status !== "facturada";
  const docs = filter === "cotizaciones" ? all.filter(isQuote) : filter === "ventas" ? all.filter((s) => !isQuote(s)) : all;
  const set = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle title="Cotizaciones y ventas" subtitle="Toca una para ver la cotización completa" />
      <Segmented
        className="mt-4"
        value={filter}
        onChange={(v) => set("ver", v)}
        options={[
          { value: "", label: "Todas", count: all.length },
          { value: "cotizaciones", label: "Cotizaciones", count: all.filter(isQuote).length },
          { value: "ventas", label: "Ventas", count: all.filter((s) => !isQuote(s)).length },
        ]}
      />
      {docs.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          {all.length ? "Nada con ese filtro." : "Todavía no tiene cotizaciones ni compras en Auto Stock."}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border">
          {docs.map((s) => {
            const open = openId === s.id;
            const t = lineTotals(s.lines, s.discount);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`doc-${s.id}`}
                  onClick={() => set("doc", open ? "" : s.id)}
                  className={`flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left text-sm hover:bg-muted/50 ${open ? "bg-muted/50" : ""}`}
                >
                  <span className="code w-20 font-semibold">{s.id}</span>
                  <span className="min-w-0 flex-1 text-muted-foreground">
                    {isQuote(s) ? "Cotización" : "Venta"} · {fmtDateTime(s.date)} · {s.lines.length} pieza{s.lines.length !== 1 ? "s" : ""}
                  </span>
                  <StatusPill status={s.status} context="venta" />
                  <span className="w-24 text-right font-semibold tabular-nums">{money(t.total)}</span>
                  <ChevronDown size={16} className={`shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
                {open && <DocDetail s={s} t={t} productById={productById} canSales={can.page("ventas")} />}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function DocDetail({ s, t, productById, canSales }) {
  const quoteOpen = ["borrador", "enviada"].includes(s.status);
  return (
    <div id={`doc-${s.id}`} className="border-t border-border bg-muted/30 px-4 py-4">
      <p className="mb-3 text-xs text-muted-foreground">
        Atendió {s.seller || "—"} · {s.origin || "Mostrador"}{s.vehicle && <> · {s.vehicle}</>}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th scope="col" className="pb-2 font-medium">Llave</th>
              <th scope="col" className="pb-2 font-medium">Pieza</th>
              <th scope="col" className="pb-2 text-right font-medium">Cant.</th>
              <th scope="col" className="pb-2 text-right font-medium">Precio</th>
              <th scope="col" className="pb-2 text-right font-medium">Importe</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {s.lines.map((l, i) => {
              const p = productById[l.productId];
              const now = p && quoteOpen && p.price !== l.price ? p.price : null;
              return (
                <tr key={i}>
                  <td className="py-2 pr-3">{p ? <KeyLink p={p} /> : <span className="code text-xs text-muted-foreground">EXTERNA</span>}</td>
                  <td className="py-2 pr-3">
                    {p ? `${p.name} · ${p.brand}` : l.name || "Pieza externa"}
                    {now != null && (
                      <span className={`block text-xs ${now > l.price ? "text-amber-700" : "text-emerald-700"}`}>
                        Precio de hoy {money(now)} ({now > l.price ? "subió" : "bajó"})
                      </span>
                    )}
                  </td>
                  <td className="py-2 text-right tabular-nums">{l.qty}</td>
                  <td className="py-2 text-right tabular-nums">{money(l.price)}</td>
                  <td className="py-2 text-right font-medium tabular-nums">{money(l.qty * l.price)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <dl className="ml-auto mt-3 w-full max-w-xs space-y-1 text-sm">
        {t.discount > 0 && <MiniRow label="Descuento" value={`− ${money(t.discount)}`} />}
        <MiniRow label="Subtotal" value={money(t.subtotal)} />
        <MiniRow label="ITBMS" value={money(t.tax)} />
        <div className="flex items-baseline justify-between gap-3 border-t border-border pt-1 font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{money(t.total)}</dd>
        </div>
      </dl>
      {canSales && (
        <div className="mt-3 flex justify-end">
          <Link to={`/app/ventas?doc=${s.id}`} className={`${modalStyles.secondary} h-9 px-3`}>
            Abrir en Ventas <ArrowUpRight size={15} />
          </Link>
        </div>
      )}
    </div>
  );
}

function Vehicles({ c }) {
  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle title="Vehículos" subtitle="Para revisar compatibilidad al cotizar. No son obligatorios." />
      {c.vehicles.length ? (
        <ul className="mt-4 space-y-2">
          {c.vehicles.map((v) => (
            <li key={v} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3.5 py-2.5 text-sm">
              <span className="inline-flex min-w-0 items-center gap-2"><Car size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" /> <span className="truncate">{v.split(" · ")[0]}</span></span>
              {v.split(" · ")[1] && <span className="shrink-0 rounded-md border-2 border-ink/80 bg-white px-2 py-0.5 font-display text-sm font-bold tracking-wide text-ink">{v.split(" · ")[1]}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Sin vehículos. Se agregan al cotizar o al editar el cliente.</p>
      )}
    </Card>
  );
}

function TermsPill({ c }) {
  if (c.terms?.mode !== "credito") return <Pill tone="neutral">Contado</Pill>;
  return <Pill tone="blue">Crédito {c.terms.days} días</Pill>;
}

// Condición de pago: todos la ven (Caja la necesita al cobrar); el límite de
// crédito y el cambio de condición son de Administración.
function TermsCard({ c }) {
  const { can } = useRole();
  if (c.generic) return null;
  const credit = c.terms?.mode === "credito";
  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle title="Condición de pago" />
      <p className="mt-3 flex items-center gap-2 text-sm">
        <CreditCard size={15} className="text-muted-foreground" aria-hidden="true" />
        {credit ? <>Crédito a <strong>{c.terms.days} días</strong></> : "Contado: paga al recibir"}
      </p>
      {credit && can.balance && <p className="mt-1 text-sm text-muted-foreground">Límite de crédito {money(c.terms.limit || 0)}</p>}
      <p className="mt-2 text-xs text-muted-foreground">La condición y el límite los define Administración.</p>
    </Card>
  );
}

function OriginCard({ c }) {
  if (c.origin !== "taller")
    return (
      <Card className="p-5 sm:p-6">
        <SectionTitle title="Origen" />
        <p className="mt-3 text-sm text-muted-foreground">Cliente propio del autorepuesto. No está en AutoClient.</p>
      </Card>
    );
  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle title="Origen" />
      <p className="mt-3 text-sm text-muted-foreground">
        También es cliente del Taller (AutoClient <span className="code">{c.acId}</span>).
        {c.importedAt ? ` Sus datos se copiaron el ${fmtDate(c.importedAt)}` : " Sus datos se copiaron de AutoClient"}; desde entonces la ficha es del autorepuesto y se edita aquí.
      </p>
    </Card>
  );
}
