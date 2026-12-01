// Piezas de UI compartidas por las páginas de Auto Stock. Mismo lenguaje que
// AutoClient: tarjetas rounded-2xl con borde, pastillas con ring, display font
// para cifras, tokens de marca (brand / signal / ink).
import { useEffect, useId, useRef, useState } from "react";
import { Search, ShieldCheck, ShieldAlert, ShieldQuestion, ShieldOff, ShieldX, Info, Filter, Disc, Zap, Cable, Cog, ArrowUpDown, BatteryFull, Droplet, Snowflake, Lightbulb, Package, CircleDot, Spline, Wrench, Camera } from "lucide-react";
import { cn } from "@/lib/utils";

// Ícono de ayuda junto al título: explica en lenguaje simple qué hace la página.
// Se abre al pasar el mouse, al enfocarlo con teclado o al tocarlo (móvil);
// se cierra con Esc, al salir o al tocar fuera.
export function InfoTip({ title, text, className = "" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!text) return null;
  return (
    <span
      ref={ref}
      className={cn("relative inline-flex", className)}
      onMouseEnter={(e) => e.nativeEvent.pointerType !== "touch" && setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`¿Qué es ${title}?`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className={cn(
          "pressable grid h-8 w-8 place-items-center rounded-full transition-colors",
          open ? "bg-brand-muted text-brand" : "text-muted-foreground hover:bg-brand-muted hover:text-brand",
        )}
      >
        <Info size={17} />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="animate-pop absolute left-0 top-full z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-border bg-popover p-3.5 text-left shadow-xl"
          style={{ transformOrigin: "top left" }}
        >
          <span className="block text-sm font-semibold text-foreground">{title}</span>
          <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{text}</span>
        </span>
      )}
    </span>
  );
}

export function Card({ className = "", children, ...props }) {
  return (
    <div className={cn("rounded-2xl border border-border bg-card shadow-sm", className)} {...props}>
      {children}
    </div>
  );
}

export function SectionTitle({ title, subtitle, action, className = "" }) {
  return (
    <div className={cn("flex items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-foreground">{title}</h2>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

// Encabezado de página: subtítulo + acciones (el título ya está en el header)
export function PageIntro({ text, phase, children }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2 min-w-0">
        {phase && <PhaseTag phase={phase} />}
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function PhaseTag({ phase }) {
  return (
    <span
      className="shrink-0 inline-flex items-center rounded-full border border-brand/20 bg-brand-muted px-2 py-0.5 text-xs font-semibold text-brand"
      title="Fase del plan de acción en la que se construye este módulo"
    >
      {phase}
    </span>
  );
}

const TONES = {
  neutral: "bg-muted text-foreground/70 ring-border",
  brand: "bg-brand-muted text-brand ring-brand/20",
  amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  red: "bg-destructive/5 text-destructive ring-destructive/30",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20",
};

const DOTS = {
  neutral: "bg-muted-foreground/50",
  brand: "bg-brand",
  amber: "bg-amber-500",
  green: "bg-emerald-500",
  red: "bg-destructive",
  blue: "bg-sky-500",
};

export function Pill({ tone = "neutral", dot = true, className = "", children }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONES[tone],
        className,
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", DOTS[tone])} />}
      {children}
    </span>
  );
}

// Estados de documento → tono + etiqueta
const STATUS = {
  // cotizaciones y ventas
  borrador: ["neutral", "Borrador"],
  enviada_venta: ["brand", "Enviada"],
  aprobada_venta: ["blue", "Aprobada"],
  facturada: ["green", "Facturada"],
  rechazada_venta: ["red", "Rechazada"],
  por_verificar: ["amber", "Pago por verificar"],
  entregada: ["green", "Entregada"],
  vencida: ["neutral", "Vencida"],
  anulada: ["red", "Anulada"],
  // compras
  sugerida: ["neutral", "Sugerida"],
  pendiente: ["amber", "Por aprobar"],
  aprobada: ["blue", "Aprobada"],
  enviada: ["brand", "Enviada al proveedor"],
  parcial: ["amber", "Recepción parcial"],
  recibida: ["green", "Recibida"],
  rechazada: ["red", "Rechazada"],
  // gastos
  solicitado: ["amber", "Por aprobar"],
  aprobado: ["blue", "Aprobado · por pagar"],
  pagado: ["green", "Pagado"],
  rechazado: ["red", "Rechazado"],
  // pedidos especiales
  por_autorizar: ["amber", "Anticipo por autorizar"],
  cotizado: ["neutral", "Cotizado"],
  abonado: ["brand", "Anticipo cobrado"],
  solicitado_prov: ["brand", "Pedido al proveedor"],
  recibido: ["blue", "Recibido · reservado"],
  entregado: ["green", "Entregado"],
  cancelado: ["red", "Cancelado"],
  // taller
  pendiente_aprobacion: ["amber", "Solicitada · requiere aprobación"],
  solicitada: ["neutral", "Solicitada · por reservar"],
  reservada: ["brand", "Reservada · por entregar"],
  // ventas
  precio_por_autorizar: ["amber", "Precio por autorizar"],
  // devoluciones
  por_inspeccionar: ["amber", "Por inspeccionar"],
  inspeccionada: ["green", "Inspeccionada"],
  reclamo_proveedor: ["brand", "Reclamo al proveedor"],
  dv_recibida: ["amber", "Por resolver"],
  dv_por_verificar: ["amber", "Por verificar"],
  dv_en_garantia: ["brand", "En garantía"],
  dv_cerrada: ["green", "Cerrada"],
  entregada_taller: ["blue", "Entregada"],
  instalada: ["green", "Instalada"],
  devuelta: ["neutral", "Devuelta"],
};

export function StatusPill({ status, context }) {
  // "solicitado" y "entregada" se repiten entre módulos con distinto sentido
  let key = status;
  if (context === "pedido" && status === "solicitado") key = "solicitado_prov";
  if (context === "taller" && status === "entregada") key = "entregada_taller";
  if (context === "venta" && STATUS[`${status}_venta`]) key = `${status}_venta`;
  const [tone, label] = STATUS[key] || ["neutral", status];
  return <Pill tone={tone}>{label}</Pill>;
}

// Estado de compatibilidad: nunca se muestra como confirmada si Administración no la aprobó
const COMPAT = {
  aprobada: { tone: "green", label: "Compatibilidad confirmada", short: "Confirmada", Icon: ShieldCheck },
  incompatible: { tone: "red", label: "Incompatible", short: "Incompatible", Icon: ShieldX },
  pendiente: { tone: "amber", label: "Compatibilidad pendiente", short: "Pendiente", Icon: ShieldQuestion },
  insuficiente: { tone: "red", label: "Información insuficiente", short: "Insuficiente", Icon: ShieldAlert },
  suspendida: { tone: "neutral", label: "Compatibilidad suspendida", short: "Suspendida", Icon: ShieldOff },
  universal: { tone: "neutral", label: "Uso general", short: "Uso general", Icon: ShieldCheck },
};

export function CompatPill({ status, short = false }) {
  const m = COMPAT[status] || COMPAT.pendiente;
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", TONES[m.tone])}>
      <m.Icon size={13} />
      {short ? m.short : m.label}
    </span>
  );
}

// Mejor estado entre las compatibilidades de un producto (para listados)
export function compatSummary(p) {
  if (!p.compat.length) return "universal";
  const order = ["aprobada", "pendiente", "insuficiente", "incompatible", "suspendida"];
  return order.find((s) => p.compat.some((c) => c.status === s)) || "pendiente";
}

// Zonas de la bodega. Internamente siguen siendo A, B y C; en pantalla llevan nombre.
export const ZONES = {
  A: { name: "Principal", text: "text-brand", soft: "bg-brand-muted/60", border: "border-brand", bar: "bg-brand", hint: "Se vende en mostrador y la usa el Taller", cls: "bg-brand-muted text-brand ring-brand/20", dot: "bg-brand" },
  B: { name: "Taller", text: "text-amber-700", soft: "bg-amber-50", border: "border-amber-500", bar: "bg-amber-500", hint: "Exclusiva del Taller", cls: "bg-amber-50 text-amber-700 ring-amber-600/20", dot: "bg-amber-500" },
  C: { name: "Cuarentena", text: "text-destructive", soft: "bg-destructive/5", border: "border-destructive", bar: "bg-destructive", hint: "Devoluciones y dañados: nunca se vende", cls: "bg-destructive/5 text-destructive ring-destructive/30", dot: "bg-destructive" },
};

export function ZonePill({ zone, short = false }) {
  const z = ZONES[zone];
  if (!z) return <span className="text-muted-foreground">—</span>;
  return (
    <span className={cn("inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-semibold ring-1 ring-inset", z.cls)} title={short ? z.hint : undefined}>
      {short ? z.name : `${z.name} · ${z.hint.split(":")[0]}`}
    </span>
  );
}

export function SearchInput({ value, onChange, placeholder = "Buscar…", className = "", autoFocus }) {
  return (
    <label className={cn("relative block", className)}>
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className="h-10 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm placeholder:text-muted-foreground/70 transition-[border-color,box-shadow] duration-150 focus:outline-none focus:border-brand/50 focus:ring-2 focus:ring-brand/20"
      />
    </label>
  );
}

// Control segmentado con conteo (igual que los filtros de Servicios en AutoClient)
export function Segmented({ options, value, onChange, className = "" }) {
  return (
    <div className={cn("inline-flex max-w-full overflow-x-auto scrollbar-none rounded-lg border border-border bg-card p-0.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "pressable inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium",
              active ? "bg-brand text-brand-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
            {o.count != null && (
              <span className={cn("rounded-full px-1.5 text-xs tabular-nums", active ? "bg-white text-brand" : "bg-muted")}>{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
      {Icon && (
        <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-muted text-muted-foreground">
          <Icon size={20} />
        </div>
      )}
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      {text && <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// Tabla responsive: en móvil se desplaza horizontalmente dentro de la tarjeta
export function Table({ head, children, className = "" }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-border bg-card shadow-sm", className)}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
              {head.map((h, i) => (
                <th key={i} className={cn("px-4 py-2.5 font-semibold whitespace-nowrap", h.className)}>
                  {h === "" ? <span className="sr-only">Abrir</span> : h.label ?? h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">{children}</tbody>
        </table>
      </div>
    </div>
  );
}

export function Td({ className = "", children, ...props }) {
  return (
    <td className={cn("px-4 py-3 align-middle", className)} {...props}>
      {children}
    </td>
  );
}

// Regla de negocio visible: recuadro informativo breve
export function RuleNote({ children, tone = "brand", className = "" }) {
  const cls = {
    brand: "border-brand/15 bg-brand-muted/60 text-accent-foreground",
    amber: "border-amber-600/20 bg-amber-50 text-amber-800",
    red: "border-destructive/20 bg-destructive/5 text-destructive",
  }[tone];
  return <div className={cn("rounded-xl border px-3.5 py-2.5 text-sm", cls, className)}>{children}</div>;
}

// Foto del repuesto. La demo no tiene fotografías reales: muestra un marcador
// por categoría para que se vea dónde irá la foto en cada pantalla.
const CAT_ICON = [
  [/filtro/i, Filter],
  [/pastilla|disco|freno|banda|tambor/i, Disc],
  [/buj[ií]a|el[eé]ctric|alternador|arranque|fusible|rel[eé]|bobina/i, Zap],
  [/correa/i, Cable],
  [/balinera|rodamiento/i, Cog],
  [/amortig|suspens/i, ArrowUpDown],
  [/bater/i, BatteryFull],
  [/aceite|lubric/i, Droplet],
  [/refrig|termost|radiad|enfriam/i, Snowflake],
  [/ilumin|bombillo/i, Lightbulb],
  [/retened|o-ring|sello/i, CircleDot],
  [/mangu/i, Spline],
  [/tornill|tuerca|perno/i, Wrench],
];

export function Thumb({ product, size = "sm", className = "" }) {
  // La subcategoría manda (más precisa); si no coincide, la categoría
  const pick = (text) => CAT_ICON.find(([re]) => re.test(text ?? ""))?.[1];
  const Icon = pick(product?.subcategory) ?? pick(product?.category) ?? Package;
  const big = size === "lg";
  return (
    <div
      role="img"
      aria-label={`Foto de ${product?.name ?? "repuesto"} (muestra)`}
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-gradient-to-br from-muted to-brand-muted/60 text-brand/70",
        big ? "aspect-[4/3] w-full" : "h-12 w-12",
        className,
      )}
    >
      <Icon size={big ? 56 : 20} strokeWidth={1.5} aria-hidden="true" />
      {big && (
        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-background/85 px-2 py-0.5 text-xs font-medium text-muted-foreground">
          <Camera size={12} aria-hidden="true" /> Foto de muestra
        </span>
      )}
    </div>
  );
}

// Estado de una referencia cruzada (OEM, sustitución o alterno)
const REF_STATUS = {
  verificada: { Icon: ShieldCheck, label: "Verificada", cls: "text-emerald-700 bg-emerald-50 ring-emerald-600/20" },
  pendiente: { Icon: ShieldQuestion, label: "Pendiente de evidencia", cls: "text-amber-800 bg-amber-50 ring-amber-600/30" },
  rechazada: { Icon: ShieldX, label: "Rechazada", cls: "text-destructive bg-destructive/5 ring-destructive/30" },
};

export function RefStatus({ status }) {
  const s = REF_STATUS[status] || REF_STATUS.pendiente;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${s.cls}`}>
      <s.Icon size={12} aria-hidden="true" />
      {s.label}
    </span>
  );
}
