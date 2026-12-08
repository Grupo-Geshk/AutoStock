import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ArrowUpRight, CornerDownLeft, FileText, MessageSquareText, Users, X } from "lucide-react";
import { useDemo, computeMetrics, buildApprovals, available } from "@/store/DemoStore";
import { useRole } from "@/lib/role";
import { API_MODE } from "@/lib/api";

// Con servidor, el Inicio no cuenta ni busca en los datos de la demo
const NO_DATA = { products: [], clients: [], sales: [], specialOrders: [], tallerRequests: [], returns: [], purchases: [] };
import { money } from "@/lib/format";
import { Thumb } from "@/components/ui/kit";
import { NAV, AREAS, SHORT, KEYWORDS, INTENTS } from "@/components/layout/nav";
import { cn } from "@/lib/utils";

import { codeOf, searchCodes } from "@/lib/catalog";
const fold = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const compact = (s) => fold(s).replace(/[\s\-./×]/g, "");

// Color del ícono usado como marca de agua (sin el recuadro)
const MARK = { brand: "text-brand", signal: "text-signal-foreground", ink: "text-ink dark:text-foreground" };

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

export default function Home() {
  const { user, can } = useRole();
  const sections = NAV.map((s) => ({ ...s, items: s.items.filter((i) => can.page(i.path)) })).filter((s) => s.items.length);
  // open: { title, from } — from es la tarjeta de origen, para que el área crezca desde ahí
  const [open, setOpen] = useState(null);
  const section = sections.find((s) => s.title === open?.title);

  return (
    <div className="mx-auto max-w-6xl space-y-10 pt-2 sm:pt-6">
      <section aria-labelledby="saludo" className="mx-auto max-w-3xl text-center">
        <h2 id="saludo" className="text-2xl font-bold text-foreground sm:text-3xl">
          {greeting()}, {user.split(" ")[0]}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Elige un área para empezar o escribe lo que necesitas.</p>
        <Ask className="mt-5 text-left" />
      </section>

      <section aria-labelledby="areas">
        <h2 id="areas" className="mb-4 text-center text-lg font-bold">
          Áreas del sistema
        </h2>
        <AreaGallery sections={sections} onOpen={(title, from) => setOpen({ title, from })} />
      </section>

      {section && (
        <AreaDialog
          section={section}
          sections={sections}
          from={open.from}
          onSwitch={(title) => setOpen({ title, from: document.querySelector(`[data-area="${title}"]`) })}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Galería de áreas: pocas palabras, tarjetas grandes
// ---------------------------------------------------------------------------
function AreaGallery({ sections, onOpen }) {
  return (
    <ul className="grid gap-5 md:grid-cols-3">
      {sections.map((s, i) => {
        const a = AREAS[s.title];
        return (
          <li key={s.title} className="animate-enter" style={{ "--i": i }}>
            <button
              type="button"
              aria-haspopup="dialog"
              data-area={s.title}
              onClick={(e) => onOpen(s.title, e.currentTarget)}
              className="pressable lift group relative isolate flex h-full min-h-64 w-full flex-col overflow-hidden rounded-3xl border border-border bg-card p-7 text-left shadow-sm hover:border-brand/30 sm:p-8"
            >
              {/* Marca de agua: el ícono del área, grande y flotando hacia la esquina inferior derecha */}
              <a.Icon
                aria-hidden="true"
                strokeWidth={1.25}
                className={cn(
                  "watermark pointer-events-none absolute -bottom-10 -right-10 -z-10 h-56 w-56 -rotate-12 opacity-[0.08] transition-transform duration-500 ease-[var(--ease-out)] group-hover:-translate-x-2 group-hover:-translate-y-2 group-hover:-rotate-6",
                  MARK[a.tone],
                )}
              />
              <span className="font-display text-3xl font-bold text-foreground">{s.title}</span>
              <span className="mt-2 max-w-[85%] text-sm text-muted-foreground">{a.text}</span>
              <span className="mt-auto flex items-center gap-1 pt-6 text-sm font-semibold text-brand">
                Ver {s.items.length} {s.items.length === 1 ? "módulo" : "módulos"}
                <ArrowRight size={15} className="transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// Área abierta: la tarjeta se agranda hasta ocupar casi toda la pantalla y tapa
// el resto, para enfocarse solo en sus módulos. Diálogo nativo: atrapa el foco,
// Esc cierra y el foco vuelve a la tarjeta.
function AreaDialog({ section, sections, from, onSwitch, onClose }) {
  const { state, productById } = useDemo();
  const ref = useRef(null);
  const closing = useRef(false);
  const a = AREAS[section.title];

  // Animación tipo FLIP: parte del tamaño y posición de la tarjeta tocada
  const flip = (el, rect, reverse) => {
    const end = el.getBoundingClientRect();
    const t = `translate(${rect.left - end.left}px, ${rect.top - end.top}px) scale(${rect.width / end.width}, ${rect.height / end.height})`;
    const frames = [{ transform: t, borderRadius: "1.5rem" }, { transform: "none" }];
    return el.animate(reverse ? frames.reverse() : frames, { duration: reverse ? 200 : 320, easing: EASE, fill: "both" });
  };

  useLayoutEffect(() => {
    const el = ref.current;
    el.showModal();
    el.focus({ preventScroll: true });
    if (reduceMotion()) return;
    if (from) flip(el, from.getBoundingClientRect(), false);
    else el.animate([{ opacity: 0, transform: "scale(0.97)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: EASE });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = async () => {
    if (closing.current) return;
    closing.current = true;
    const el = ref.current;
    if (from && !reduceMotion() && from.isConnected) {
      el.classList.add("is-closing");
      await flip(el, from.getBoundingClientRect(), true).finished.catch(() => {});
    }
    el.close();
    onClose();
    from?.focus({ preventScroll: true });
  };

  const pending = API_MODE ? {} : {
    aprobaciones: buildApprovals(state, productById).length,
    ventas: state.sales.filter((s) => s.status === "precio_por_autorizar" || (s.status === "aprobada" && s.payments.some((p) => !p.verified))).length,
    taller: state.tallerRequests.filter((r) => ["pendiente_aprobacion", "solicitada", "reservada"].includes(r.status)).length,
    devoluciones: state.returns.filter((r) => ["recibida", "por_verificar"].includes(r.status)).length,
    inventario: state.products.filter((p) => available(p) === 0).length,
  };
  const pendingLabel = { inventario: "sin stock en mostrador" };

  return (
    <dialog
      ref={ref}
      aria-labelledby="area-titulo"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="area-dialog m-auto max-h-[calc(100dvh-2rem)] w-[min(68rem,calc(100vw-2rem))] origin-top-left overflow-y-auto rounded-3xl border border-border bg-card p-0 text-foreground shadow-2xl outline-none"
    >
      <div key={section.title} className="area-dialog-body relative isolate overflow-hidden p-6 sm:p-10">
        {/* Marca de agua del área al fondo de la ventana */}
        <a.Icon
          aria-hidden="true"
          strokeWidth={1}
          className={cn("watermark pointer-events-none absolute -bottom-24 -right-24 -z-10 h-[28rem] w-[28rem] -rotate-12 opacity-[0.06]", MARK[a.tone])}
        />
        <div className="flex items-start gap-5">
          <div className="min-w-0 flex-1">
            <h2 id="area-titulo" className="font-display text-3xl font-bold sm:text-4xl">{section.title}</h2>
            <p className="mt-1.5 text-muted-foreground">{a.text} ¿A dónde quieres ir?</p>
          </div>
          <button type="button" onClick={close} className="pressable -mr-2 -mt-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {section.items.map((it, i) => (
            <li key={it.path} className="animate-enter" style={{ "--i": i + 2 }}>
              <Link
                to={`/app/${it.path}`}
                className="pressable group flex h-full items-start gap-4 rounded-2xl border border-border bg-background/80 p-5 backdrop-blur-[1px] transition-colors hover:border-brand/40 hover:bg-brand-muted/40 sm:p-6"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-muted text-brand sm:h-16 sm:w-16">
                  <it.Icon className="h-6 w-6 sm:h-8 sm:w-8" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-display text-xl font-bold text-foreground sm:text-2xl">{it.label}</span>
                    <ArrowUpRight size={18} className="text-muted-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100" aria-hidden="true" />
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">{SHORT[it.path]}</span>
                  {pending[it.path] > 0 && (
                    <span className="mt-2.5 inline-flex rounded-full bg-signal/20 px-2 py-0.5 text-xs font-semibold text-signal-foreground">
                      {pending[it.path]} {pendingLabel[it.path] ?? "por atender"}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>

        {sections.length > 1 && (
          <div className="mt-8 flex flex-wrap items-center justify-center gap-2 border-t border-border pt-6 text-sm">
            <span className="text-muted-foreground">Otras áreas:</span>
            {sections
              .filter((s) => s !== section)
              .map((s) => (
                <button key={s.title} type="button" onClick={() => onSwitch(s.title)} className="pressable rounded-full border border-border px-3 py-1 font-medium hover:border-brand/40 hover:text-brand">
                  {s.title}
                </button>
              ))}
          </div>
        )}
      </div>
    </dialog>
  );
}

// ---------------------------------------------------------------------------
// Panel rápido bajo el buscador (o los módulos del rol, si no ve el panel)
// ---------------------------------------------------------------------------
function QuickChips() {
  const { state, productById } = useDemo();
  const { can, pages } = useRole();
  const m = useMemo(() => computeMetrics(state, productById), [state, productById]);

  const chips = can.page("panel") && !API_MODE
    ? [
        { to: "/app/panel", Icon: INTENTS[0].Icon, label: "Hoy", value: money(m.salesToday) },
        { to: "/app/panel?vista=analisis", Icon: INTENTS[1].Icon, label: "Análisis", value: can.costs ? `margen ${(m.margin * 100).toFixed(1)} %` : money(m.salesMonth) },
        { to: "/app/panel?vista=operacion", Icon: INTENTS[2].Icon, label: "Operación", value: `${m.pendingApprovals + m.toVerify.length + m.toDeliver.length} por atender` },
      ]
    : NAV.flatMap((s) => s.items)
        .filter((i) => pages.includes(i.path))
        .slice(0, 3)
        .map((i) => ({ to: `/app/${i.path}`, Icon: i.Icon, label: i.label }));

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 border-t border-border px-4 py-3">
      <span className="text-xs font-medium text-muted-foreground">{can.page("panel") ? "Panel rápido" : "Tus accesos"}</span>
      {chips.map((c) => (
        <Link key={c.to} to={c.to} className="pressable inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-sm hover:border-brand/40 hover:text-brand">
          <c.Icon size={15} className="text-brand" aria-hidden="true" />
          <span className="font-semibold">{c.label}</span>
          {c.value && <span className="tabular-nums text-muted-foreground">· {c.value}</span>}
        </Link>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Buscador tipo chat: entiende palabras sueltas y propone a dónde ir
// ---------------------------------------------------------------------------
function useAnswer(q) {
  const { state: demo } = useDemo();
  const state = API_MODE ? NO_DATA : demo;
  const { can } = useRole();
  return useMemo(() => {
    const f = fold(q);
    if (f.length < 2) return [];
    const tokens = f.split(/\s+/).filter((t) => t.length >= 2);
    const hits = (keys) => {
      let score = 0;
      for (const k of keys) {
        if (f === k) score += 5;
        else if (f.includes(k) && k.length >= 3) score += 3;
        else if (tokens.some((t) => k.startsWith(t) || (t.length >= 4 && k.includes(t)))) score += 1;
      }
      return score;
    };
    const groups = [];

    // Secciones y atajos
    const go = [];
    for (const it of NAV.flatMap((s) => s.items)) {
      if (!can.page(it.path)) continue;
      const score = hits([fold(it.label), ...KEYWORDS[it.path]]);
      if (score) go.push({ id: `nav-${it.path}`, to: `/app/${it.path}`, label: it.label, hint: SHORT[it.path], Icon: it.Icon, score: score + 0.5 });
    }
    for (const it of INTENTS) {
      if (!can.page(it.page)) continue;
      const score = hits([fold(it.label), ...it.keys]);
      if (score) go.push({ id: `int-${it.to}`, to: it.to, label: it.label, hint: it.hint, Icon: it.Icon, score });
    }
    go.sort((a, b) => b.score - a.score);
    if (go.length) groups.push({ title: "Ir a", items: go.slice(0, 6) });

    // Repuestos por nombre o código
    const c = compact(q);
    if (c.length >= 3 && can.page("catalogo")) {
      const parts = state.products
        .filter((p) => compact([p.name, p.brand, ...searchCodes(p)].join(" ")).includes(c) || fold(p.name).includes(f))
        .slice(0, 4)
        .map((p) => ({
          id: `p-${p.id}`,
          to: `/app/catalogo/${p.id}`,
          label: p.name,
          hint: `${p.brand} · ${codeOf(p)} · ${available(p)} disponibles · ${money(p.price)}`,
          product: p,
        }));
      if (parts.length) groups.push({ title: "Repuestos", items: parts });
    }

    // Clientes por nombre, cédula, RUC o teléfono
    if (can.page("clientes") && c.length >= 3) {
      const cl = state.clients
        .filter((x) => compact([x.name, x.doc, ...(x.phones || [])].join(" ")).includes(c))
        .slice(0, 3)
        .map((x) => ({ id: `c-${x.id}`, to: `/app/clientes/${x.id}`, label: x.name, hint: [x.doc, x.phones?.[0]].filter(Boolean).join(" · "), Icon: Users }));
      if (cl.length) groups.push({ title: "Clientes", items: cl });
    }

    // Documentos por número
    if (/\d/.test(f)) {
      const docs = [];
      const add = (list, page, to, label) =>
        can.page(page) &&
        list.filter((x) => compact(x.id).includes(c)).slice(0, 3).forEach((x) => docs.push({ id: `d-${x.id}`, to: to(x), label: label(x), hint: page === "ventas" ? "Ventas y cotizaciones" : NAV.flatMap((s) => s.items).find((n) => n.path === page)?.label, Icon: FileText }));
      add(state.sales, "ventas", (x) => `/app/ventas?doc=${x.id}`, (x) => `${x.id.startsWith("C-") ? "Cotización" : "Venta"} ${x.id}`);
      add(state.specialOrders, "ventas", () => "/app/ventas?tab=pedidos", (x) => `Pedido especial ${x.id}`);
      add(state.tallerRequests, "taller", () => "/app/taller", (x) => `Solicitud ${x.id} · ${x.order}`);
      add(state.returns, "devoluciones", () => "/app/devoluciones", (x) => `Devolución ${x.id}`);
      add(state.purchases, "compras", () => "/app/compras", (x) => `Orden de compra ${x.id}`);
      if (docs.length) groups.push({ title: "Documentos", items: docs.slice(0, 4) });
    }

    // Último recurso: buscarlo como código en el catálogo del taller (o afuera, si la consulta externa está activa)
    if (!groups.some((g) => g.title !== "Ir a") && /\d/.test(f)) {
      const k = encodeURIComponent(q.trim());
      const items = [];
      if (can.page("catalogo")) items.push({ id: "q", to: `/app/catalogo?q=${k}`, label: `Buscar «${q.trim()}» en el catálogo del taller`, hint: "Interno, OEM, alterno o de barras", Icon: ArrowRight });
      if (can.page("busqueda")) items.push({ id: "qx", to: `/app/busqueda?q=${k}`, label: `Consultar «${q.trim()}» afuera`, hint: "Catálogo externo: costo y entrega en otras fuentes", Icon: ArrowRight });
      if (items.length) groups.push({ title: "Buscar", items });
    }

    return groups;
  }, [q, state, can]);
}

function Ask({ className }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const groups = useAnswer(q);
  const flat = groups.flatMap((g) => g.items);
  const asking = fold(q).length >= 2;
  const idx = Math.min(active, Math.max(0, flat.length - 1));

  const onKey = (e) => {
    if (e.key === "ArrowDown" && flat.length) {
      e.preventDefault();
      setActive((idx + 1) % flat.length);
    } else if (e.key === "ArrowUp" && flat.length) {
      e.preventDefault();
      setActive((idx - 1 + flat.length) % flat.length);
    } else if (e.key === "Enter" && flat[idx]) {
      e.preventDefault();
      navigate(flat[idx].to);
    } else if (e.key === "Escape" && q) {
      e.preventDefault();
      setQ("");
    }
  };

  return (
    <div className={cn("rounded-2xl border border-border bg-card shadow-sm", className)}>
      <div className="flex items-center gap-3 p-2 pl-4">
        <MessageSquareText size={20} className="shrink-0 text-brand" aria-hidden="true" />
        <input
          role="combobox"
          aria-expanded={asking && flat.length > 0}
          aria-controls="respuesta"
          aria-activedescendant={flat[idx] ? `op-${flat[idx].id}` : undefined}
          aria-autocomplete="list"
          aria-label="¿Qué necesitas? Escribe una palabra, un código o un cliente"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKey}
          placeholder="Piezas, cotizar, un código o un cliente…"
          className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground/80"
        />
        <kbd className="hidden shrink-0 items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-xs text-muted-foreground sm:inline-flex">
          <CornerDownLeft size={12} aria-hidden="true" /> Ir
        </kbd>
      </div>

      {!asking ? (
        <QuickChips />
      ) : (
        <div className="animate-fade space-y-3 border-t border-border p-4">
          <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-sm font-medium text-brand-foreground">{q.trim()}</p>
          <div className="max-w-[46rem] rounded-2xl rounded-bl-md bg-muted/60 p-3">
            <p className="px-1 text-sm text-foreground" aria-live="polite">
              {flat.length
                ? `Encontré ${flat.length} ${flat.length === 1 ? "opción" : "opciones"} para «${q.trim()}». ¿A dónde vamos?`
                : `No encontré nada para «${q.trim()}». Prueba con una palabra como “piezas”, “cotizar”, “caja”, un código o el nombre de un cliente.`}
            </p>
            {flat.length > 0 && (
              <div id="respuesta" role="listbox" aria-label="Opciones" className="mt-2 space-y-3">
                {groups.map((g) => (
                  <div key={g.title} role="group" aria-labelledby={`g-${g.title}`}>
                    <p id={`g-${g.title}`} className="px-1 pb-1 text-xs font-semibold text-muted-foreground">{g.title}</p>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {g.items.map((it) => {
                        const on = flat[idx]?.id === it.id;
                        return (
                          <div
                            key={it.id}
                            id={`op-${it.id}`}
                            role="option"
                            aria-selected={on}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              navigate(it.to);
                            }}
                            onMouseEnter={() => setActive(flat.indexOf(it))}
                            className={cn(
                              "flex cursor-pointer items-center gap-3 rounded-xl border bg-card p-2.5",
                              on ? "border-brand/50 ring-2 ring-brand/15" : "border-transparent",
                            )}
                          >
                            {it.product ? (
                              <Thumb product={it.product} className="h-10 w-10" />
                            ) : (
                              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-muted text-brand">
                                <it.Icon size={18} aria-hidden="true" />
                              </span>
                            )}
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-foreground">{it.label}</span>
                              <span className="block truncate text-xs text-muted-foreground">{it.hint}</span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {flat.length > 0 && <p className="px-1 text-xs text-muted-foreground">Usa ↑ ↓ para elegir y Enter para ir. Esc borra.</p>}
        </div>
      )}
    </div>
  );
}
