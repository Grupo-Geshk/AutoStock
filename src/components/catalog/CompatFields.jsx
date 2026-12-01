// Una aplicación vehicular: marca, modelo, años y motor siempre; versión,
// transmisión, mercado y posición cuando hace falta; VIN opcional. Nace
// pendiente: solo Administración la confirma, y solo con evidencia.
import { VEHICLES } from "@/data/db";
import { ModalField } from "@/components/ui/Modal";
import Combobox from "@/components/ui/Combobox";
import { modalStyles } from "@/components/ui/modalStyles";
import { yearsLabel } from "@/lib/catalog";

export const POSITIONS = ["No aplica", "Delantera", "Trasera", "Izquierda", "Derecha", "Delantera izquierda", "Delantera derecha", "Trasera izquierda", "Trasera derecha"];
const TRANS = ["Cualquiera", "Manual", "Automática"];

export const emptyCompat = () => ({ make: "Toyota", model: VEHICLES.Toyota[0], from: "", to: "", engine: "", version: "", trans: "Cualquiera", market: "", pos: "No aplica", vin: "", source: "" });

export const compatMissing = (r) => [!r.from && "año", !r.engine.trim() && "motor"].filter(Boolean);

// Fila del formulario → compatibilidad guardada (siempre pendiente)
export const toCompat = (r, by) => ({
  make: r.make,
  model: r.model,
  years: yearsLabel(r.from, r.to),
  engine: r.engine.trim(),
  ...(r.version.trim() && { version: r.version.trim() }),
  ...(r.trans !== "Cualquiera" && { trans: r.trans }),
  ...(r.market.trim() && { market: r.market.trim() }),
  ...(r.pos !== "No aplica" && { pos: r.pos }),
  ...(r.vin.trim() && { vin: r.vin.trim().toUpperCase() }),
  source: r.source.trim(),
  status: "pendiente",
  ...(by && { by }),
});

// Detalle de una compatibilidad en una línea
export const compatDetail = (c) =>
  [c.engine && `Motor ${c.engine}`, c.version, c.trans, c.pos, c.market && `Mercado ${c.market}`, c.vin && `VIN ${c.vin}`].filter(Boolean).join(" · ");

export default function CompatFields({ value: r, onChange }) {
  const set = (k) => (e) => onChange({ ...r, [k]: e.target.value });
  const year = (k) => (e) => onChange({ ...r, [k]: e.target.value.replace(/\D/g, "").slice(0, 4) });
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Combobox
        label="Marca"
        placeholder="Toyota, Hyundai…"
        items={Object.keys(VEHICLES).map((m) => ({ value: m, label: m, keywords: VEHICLES[m] }))}
        value={r.make}
        onChange={(m) => m && onChange({ ...r, make: m, model: VEHICLES[m][0] })}
        limit={20}
      />
      <Combobox
        label="Modelo"
        placeholder="Escribe el modelo…"
        items={(VEHICLES[r.make] ?? []).map((m) => ({ value: m, label: m }))}
        value={r.model}
        onChange={(m) => m && onChange({ ...r, model: m })}
        limit={20}
      />
      <ModalField label="Año desde">
        <input className={modalStyles.input} inputMode="numeric" value={r.from} onChange={year("from")} placeholder="2016" />
      </ModalField>
      <ModalField label="Hasta" hint="Vacío si es un solo año">
        <input className={modalStyles.input} inputMode="numeric" value={r.to} onChange={year("to")} placeholder="2024" />
      </ModalField>
      <ModalField label="Motor / cilindrada" className="col-span-2">
        <input className={modalStyles.input} value={r.engine} onChange={set("engine")} placeholder="Ej.: 2.4 2GD-FTV" />
      </ModalField>
      <ModalField label="Versión" hint="Si hace falta">
        <input className={modalStyles.input} value={r.version} onChange={set("version")} placeholder="SR, 4x4" />
      </ModalField>
      <ModalField label="Transmisión">
        <select className={modalStyles.input} value={r.trans} onChange={set("trans")}>
          {TRANS.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </ModalField>
      <ModalField label="Posición">
        <select className={modalStyles.input} value={r.pos} onChange={set("pos")}>
          {POSITIONS.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </ModalField>
      <ModalField label="Mercado" hint="Si hace falta">
        <input className={modalStyles.input} value={r.market} onChange={set("market")} placeholder="Latinoamérica" />
      </ModalField>
      <ModalField label="VIN" hint="Opcional" className="col-span-2">
        <input className={`${modalStyles.input} code`} value={r.vin} onChange={set("vin")} maxLength={17} />
      </ModalField>
      <ModalField label="Fuente y evidencia" hint="Catálogo OEM, ficha del fabricante, documento. Sin evidencia no se puede confirmar." className="col-span-2 sm:col-span-4">
        <input className={modalStyles.input} value={r.source} onChange={set("source")} />
      </ModalField>
    </div>
  );
}
