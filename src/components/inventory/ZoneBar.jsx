// Selector de zona de la Bodega: lo primero que se ve y siempre deja claro en
// qué zona estás mirando. "Toda la bodega" quita el filtro.
import { Warehouse } from "lucide-react";
import { ZONES } from "@/components/ui/kit";

export default function ZoneBar({ value, onChange, stats }) {
  const items = [
    { key: "", name: "Toda la bodega", hint: "Las tres zonas", dot: null, soft: "bg-muted/70", border: "border-foreground/60" },
    ...Object.entries(ZONES).map(([key, z]) => ({ key, ...z })),
  ];
  return (
    <div role="group" aria-label="Zona de la bodega" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((z) => {
        const on = value === z.key;
        const st = stats[z.key || "all"];
        return (
          <button
            key={z.key || "todas"}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(z.key)}
            className={`pressable relative flex flex-col overflow-hidden rounded-2xl border-2 p-4 text-left shadow-sm transition-colors duration-150 ${
              on ? `${z.soft} ${z.border}` : "border-border bg-card hover:border-foreground/20"
            }`}
          >
            <span className="flex items-center gap-2">
              {z.dot ? <span className={`h-3 w-3 rounded-full ${z.dot}`} aria-hidden="true" /> : <Warehouse size={15} className="text-muted-foreground" aria-hidden="true" />}
              <span className="font-display text-lg font-bold leading-tight">{z.name}</span>
            </span>
            <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{z.hint}</span>
            <span className="mt-3 flex items-baseline gap-3 text-sm">
              <span>
                <span className="font-display text-2xl font-bold tabular-nums">{st.pieces}</span> piezas
              </span>
              <span className="text-muted-foreground">
                <span className="font-semibold tabular-nums text-foreground">{st.units}</span> u.
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
