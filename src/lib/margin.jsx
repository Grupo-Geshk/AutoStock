// Semáforo de margen para cotizaciones internas.
// Margen = (precio de venta − costo) / precio de venta.
import { CircleCheck, CircleAlert, TrendingDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";

// Umbrales (a validar con el cliente): verde desde 20 %, amarillo de 0 a 20 %, rojo con pérdida
export const MARGIN_GOOD = 0.2;

export const marginOf = (price, cost) => (price > 0 ? (price - cost) / price : cost > 0 ? -1 : 0);

export function marginTone(m) {
  if (m < 0) return "red";
  if (m < MARGIN_GOOD) return "amber";
  return "green";
}

const TONE = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/25",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/30",
  red: "bg-destructive/10 text-destructive ring-destructive/30",
};

export const MARGIN_LABEL = { green: "Buena ganancia", amber: "Poca o ninguna ganancia", red: "Pérdida" };
export const MARGIN_SHORT = { green: "Buena", amber: "Baja", red: "Pérdida" };
const ICON = { green: CircleCheck, amber: CircleAlert, red: TrendingDown };
const ICON_TXT = { green: "text-emerald-700", amber: "text-amber-700", red: "text-destructive" };

// Ícono con forma distinta por estado, para no depender del color
export function MarginIcon({ tone, size = 14, className = "" }) {
  const Icon = ICON[tone];
  return <Icon size={size} aria-hidden="true" className={cn("shrink-0", ICON_TXT[tone], className)} />;
}

export function MarginPill({ price, cost, qty = 1, showProfit = true, className = "" }) {
  const m = marginOf(price, cost);
  const tone = marginTone(m);
  return (
    <span
      className={cn("inline-flex flex-col items-end rounded-lg px-2 py-1 text-right ring-1 ring-inset tabular-nums", TONE[tone], className)}
      title={MARGIN_LABEL[tone]}
    >
      <span className="inline-flex items-center gap-1 text-sm font-bold leading-tight">
        <MarginIcon tone={tone} size={13} />
        {(m * 100).toFixed(1)} %<span className="sr-only">, {MARGIN_LABEL[tone]}</span>
      </span>
      {showProfit && <span className="text-xs leading-tight">{money((price - cost) * qty)}</span>}
    </span>
  );
}

export function MarginLegend({ className = "" }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground", className)}>
      <span className="inline-flex items-center gap-1.5"><MarginIcon tone="green" />Buena: {MARGIN_GOOD * 100} % o más</span>
      <span className="inline-flex items-center gap-1.5"><MarginIcon tone="amber" />Baja: de 0 a {MARGIN_GOOD * 100} %</span>
      <span className="inline-flex items-center gap-1.5"><MarginIcon tone="red" />Pérdida: menos de 0 %</span>
    </div>
  );
}
