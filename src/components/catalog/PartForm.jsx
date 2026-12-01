// Formulario de la ficha de un repuesto (alta y edición). El empleado elige
// categoría y subcategoría y el formulario pide solo sus campos. Lo general
// obligatorio: descripción, categoría, unidad de venta, costo, precio, estado y
// ubicación. Marca, proveedor y OEM se registran si se conocen o quedan "por
// identificar"; nunca se inventan. Si falta algo, se guarda como borrador.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Car, MapPin, Plus, Star, Trash2, Info } from "lucide-react";
import { ModalField } from "@/components/ui/Modal";
import Combobox from "@/components/ui/Combobox";
import DecimalInput from "@/components/ui/DecimalInput";
import { modalStyles } from "@/components/ui/modalStyles";
import { Segmented, RuleNote } from "@/components/ui/kit";
import CompatFields, { emptyCompat, compatMissing, toCompat } from "./CompatFields";
import { fieldsFor, findCat, unitsOf, isSystemField, parseNum, shelvesFor, knownShelves, validSlot, unitLabel, hasValue, codeOf } from "@/lib/catalog";

const norm = (s) => String(s ?? "").toLowerCase().replace(/[\s\-./]/g, "");
const list = (s) => String(s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

// ---------------------------------------------------------------------------
// Estado del formulario
// ---------------------------------------------------------------------------
export function emptyPart(catalog, preset = {}) {
  const cat = findCat(catalog, preset.catId) ?? catalog.categories[0];
  const subId = preset.subId && cat.subs.some((s) => s.id === preset.subId) ? preset.subId : cat.subs[0]?.id ?? "";
  return {
    name: "",
    catId: cat.id,
    subId,
    unit: catalog.saleUnits[0],
    status: "activo",
    system: preset.system || "mm",
    specs: {},
    brand: "",
    brandPending: false,
    supplier: "",
    oem: "",
    oemNA: false,
    alt: "",
    barcode: "",
    cost: "",
    price: "",
    min: "5",
    mode: "unidad",
    size: "8",
    slots: [],
    compat: [],
    ...preset,
  };
}

export function partFromProduct(p) {
  const specs = {};
  for (const [k, v] of Object.entries(p.specs || {})) specs[k] = v && typeof v === "object" ? { text: v.t ?? String(v.v), u: v.u } : v;
  return {
    name: p.name,
    catId: p.catId,
    subId: p.subId,
    unit: p.unit,
    status: p.status === "inactivo" ? "inactivo" : "activo",
    system: p.unitSystem || "mm",
    specs,
    brand: p.brandPending ? "" : p.brand ?? "",
    brandPending: !!p.brandPending,
    supplier: p.suppliers?.[0] ?? "",
    oem: p.oem.join(", "),
    oemNA: !!p.oemNA,
    alt: p.alt.join(", "),
    barcode: p.barcode ?? "",
    cost: p.cost ? String(p.cost) : "",
    price: p.price ? String(p.price) : "",
    min: String(p.min ?? 0),
    mode: p.packSize ? "paquete" : "unidad",
    size: String(p.packSize ?? 8),
    slots: p.slots ?? (p.location && p.location !== "Por asignar" ? [p.location] : []),
    compat: [],
  };
}

// Medida escrita → { v, u, t? } (la fracción se conserva tal como se escribió)
function measureOf(raw, field, system) {
  const text = String(raw?.text ?? "").trim();
  const n = parseNum(text);
  if (!Number.isFinite(n)) return null;
  const units = unitsOf(field, system);
  const u = units.includes(raw?.u) ? raw.u : units[0];
  return { v: n, u, ...(/\//.test(text) ? { t: text.replace(/\s+/, "-") } : {}) };
}

function specsOf(f, fields) {
  const out = {};
  for (const fd of fields) {
    const raw = f.specs[fd.key];
    if (fd.type === "measure") {
      const m = measureOf(raw, fd, f.system);
      if (m) out[fd.key] = m;
    } else if (String(raw ?? "").trim()) out[fd.key] = String(raw).trim();
  }
  return out;
}

// Validación: lo que impide guardar (bloqueos) y lo que falta para activar la ficha
export function checkPart(f, { catalog, products, editingId, can }) {
  const cat = findCat(catalog, f.catId);
  const fields = fieldsFor(catalog, f.catId, f.subId);
  const specs = specsOf(f, fields);
  const others = products.filter((p) => p.id !== editingId);
  const codes = [...list(f.oem), ...list(f.alt), f.barcode.trim()].filter(Boolean);

  const dup = codes
    .map((c) => ({ code: c, p: others.find((p) => [...p.oem, ...p.alt, p.barcode].some((x) => x && norm(x) === norm(c))) }))
    .find((x) => x.p);

  // Misma subcategoría y mismas medidas (en la misma unidad): posible ficha duplicada
  const measured = fields.filter((fd) => fd.type === "measure" && fd.req && specs[fd.key]);
  const similar =
    measured.length > 0 && measured.length === fields.filter((fd) => fd.type === "measure" && fd.req).length
      ? others.filter((p) => p.subId === f.subId && measured.every((fd) => p.specs?.[fd.key]?.u === specs[fd.key].u && p.specs[fd.key].v === specs[fd.key].v))
      : [];

  const badSpecs = fields.filter((fd) => fd.type === "measure" && String(f.specs[fd.key]?.text ?? "").trim() && !specs[fd.key]);

  const blockers = [
    !f.name.trim() && "Descripción",
    !cat && "Categoría",
    cat && !f.subId && "Subcategoría",
    dup && `El código ${dup.code} ya es de ${dup.p.name} (${dup.p.sku})`,
    ...badSpecs.map((fd) => `${fd.label}: escribe solo el número${fd.units === "system" && f.system === "in" ? " (acepta fracciones como 1-1/2)" : ""}`),
  ].filter(Boolean);

  // Quien no ve costos o precios no puede completarlos: cuentan los que ya tenga la ficha
  const base = products.find((p) => p.id === editingId);
  const missing = [
    !f.unit && "Unidad de venta",
    !(can.costs ? parseNum(f.cost) > 0 : base?.cost > 0) && (can.costs ? "Costo" : "Costo (lo pone un Administrador)"),
    !(can.price ? parseNum(f.price) > 0 : base?.price > 0) && (can.price ? "Precio de venta" : "Precio (lo pone un Administrador)"),
    !f.slots.length && "Ubicación en bodega",
    !f.brand.trim() && !f.brandPending && "Marca (o márcala por identificar)",
    ...fields.filter((fd) => fd.req && !hasValue(specs[fd.key])).map((fd) => fd.label),
    ...f.compat.flatMap((r, i) => compatMissing(r).map((x) => `Vehículo ${i + 1}: ${x}`)),
  ].filter(Boolean);

  return { blockers, missing, dup, similar, specs, fields, cat };
}

// Estado del formulario → ficha guardada
export function toProduct(f, { catalog, by, draft }) {
  const cat = findCat(catalog, f.catId);
  const sub = cat.subs.find((s) => s.id === f.subId);
  const fields = fieldsFor(catalog, f.catId, f.subId);
  const oem = list(f.oem);
  const size = +f.size || 1;
  return {
    name: f.name.trim(),
    catId: cat.id,
    subId: sub.id,
    category: cat.name,
    subcategory: sub.name,
    unit: f.unit,
    status: draft ? "borrador" : f.status,
    ...(cat.system ? { unitSystem: f.system } : {}),
    specs: specsOf(f, fields),
    brand: f.brandPending ? "" : f.brand.trim(),
    brandPending: f.brandPending,
    suppliers: f.supplier ? [f.supplier] : [],
    supplierPending: !f.supplier,
    oem,
    oemPending: !oem.length && !f.oemNA,
    oemNA: !oem.length && f.oemNA,
    alt: list(f.alt),
    barcode: f.barcode.trim(),
    cost: parseNum(f.cost) || 0,
    price: parseNum(f.price) || 0,
    min: parseInt(f.min, 10) || 0,
    location: f.slots[0] || "Por asignar",
    slots: f.slots,
    ...(f.mode === "paquete" && size > 1 ? { packSize: size } : { packSize: undefined }),
    newCompat: f.compat.map((r) => toCompat(r, by)),
  };
}

// ---------------------------------------------------------------------------
// Vista
// ---------------------------------------------------------------------------
function Section({ title, hint, children, action }) {
  return (
    <section className="space-y-3 border-t border-border pt-5 first:border-0 first:pt-0">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-foreground">{title}</h3>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const Req = () => (
  <span className="text-amber-700" aria-label="obligatorio">
    {" "}*
  </span>
);

export default function PartForm({ f, setF, check, catalog, products, suppliers, can, editing, onNavigate }) {
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setSpec = (k, v) => setF((x) => ({ ...x, specs: { ...x.specs, [k]: v } }));
  const cat = findCat(catalog, f.catId);
  const sub = cat?.subs.find((s) => s.id === f.subId);
  const { fields, dup, similar } = check;
  const missingSet = new Set(check.missing);

  // Ubicaciones: las sugeridas por la categoría y cualquier otra válida
  const shelves = useMemo(() => knownShelves(products), [products]);
  const suggested = useMemo(() => {
    const want = shelvesFor(catalog, f.catId, f.subId);
    const used = new Set();
    for (const p of products) {
      if (p.location) used.add(p.location);
      for (const lot of p.lots || []) for (const x of lot.places) used.add(x.code);
    }
    return want.flatMap((s) => [1, 2, 3, 4, 5, 6].map((n) => `${s}-${n}`)).filter((c) => used.has(c)).slice(0, 8);
  }, [catalog, f.catId, f.subId, products]);
  const [slotText, setSlotText] = useState("");
  const slotOk = validSlot(slotText.trim().toUpperCase(), shelves);
  const toggleSlot = (code) => setF((x) => ({ ...x, slots: x.slots.includes(code) ? x.slots.filter((c) => c !== code) : [...x.slots, code] }));
  const addSlot = () => {
    const code = slotText.trim().toUpperCase();
    if (!validSlot(code, shelves)) return;
    if (!f.slots.includes(code)) toggleSlot(code);
    setSlotText("");
  };
  const makeMain = (code) => setF((x) => ({ ...x, slots: [code, ...x.slots.filter((c) => c !== code)] }));

  const changeCat = (catId) => {
    const c = findCat(catalog, catId);
    setF((x) => ({ ...x, catId, subId: c.subs[0]?.id ?? "", specs: {}, slots: [] }));
  };
  const changeSub = (subId) => setF((x) => ({ ...x, subId, specs: {} }));
  // Subcategoría escrita: busca en todas las categorías; si es de otra, cambia también la categoría
  const pickSub = (key) => {
    const [catId, subId] = key.split("|");
    if (!subId) return;
    if (catId !== f.catId) setF((x) => ({ ...x, catId, subId, specs: {}, slots: [] }));
    else changeSub(subId);
  };
  const catItems = catalog.categories.map((c) => ({ value: c.id, label: c.name, sub: c.examples, keywords: c.subs.map((x) => x.name) }));
  const subItems = [...catalog.categories].sort((a, b) => (a.id === f.catId ? -1 : b.id === f.catId ? 1 : 0)).flatMap((c) => c.subs.map((x) => ({ value: `${c.id}|${x.id}`, label: x.name, sub: c.name, keywords: [c.name] })));
  const brands = useMemo(() => [...new Set(products.map((x) => x.brand).filter(Boolean))].sort(), [products]);

  const labelFor = (fd) => (
    <>
      {fd.label}
      {fd.req && <Req />}
    </>
  );

  return (
    <div className="space-y-6">
      <p className="text-xs text-muted-foreground">
        <span className="text-amber-700">*</span> obligatorio para activar la ficha. Si falta algo se puede guardar como borrador y completarlo después.
      </p>

      {/* 1. Qué es */}
      <Section title="Qué pieza es">
        <div className="grid gap-4 sm:grid-cols-2">
          <ModalField label={<>Descripción<Req /></>} className="sm:col-span-2">
            <input className={modalStyles.input} value={f.name} onChange={set("name")} placeholder="Ej.: Retenedora de eje trasero 35×52×7" />
          </ModalField>
          <Combobox
            label={<>Categoría<Req /></>}
            placeholder="Escribe: Fil…, Fren…, Lub…"
            items={catItems}
            value={f.catId}
            onChange={(v) => v && changeCat(v)}
            hint={cat?.examples}
            limit={20}
          />
          <Combobox
            label={<>Subcategoría<Req /></>}
            placeholder="Escribe para filtrar…"
            items={subItems}
            value={`${f.catId}|${f.subId}`}
            onChange={pickSub}
            hint={cat ? `Primero las de ${cat.name}; si eliges una de otra categoría, se cambia sola.` : undefined}
            limit={12}
          />
          <ModalField label={<>Unidad de venta<Req /></>}>
            <select className={modalStyles.input} value={f.unit} onChange={set("unit")}>
              {catalog.saleUnits.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </ModalField>
          <ModalField label={<>Estado<Req /></>} hint="Inactivo: no se ofrece en ventas, pero conserva su historial.">
            <select className={modalStyles.input} value={f.status} onChange={set("status")}>
              <option value="activo">Activo</option>
              <option value="inactivo">Inactivo</option>
            </select>
          </ModalField>
        </div>
      </Section>

      {/* 2. Datos técnicos de la subcategoría */}
      <Section
        title={`Datos técnicos · ${sub?.name ?? ""}`}
        hint={fields.length ? "Solo lo que corresponde a esta subcategoría. Cada medida guarda su número y su unidad." : "Esta subcategoría no pide datos técnicos."}
        action={
          cat?.system && (
            <Segmented
              value={f.system}
              onChange={(v) => setF((x) => ({ ...x, system: v }))}
              options={cat.system.map((s) => ({ value: s, label: catalog.systems[s] }))}
            />
          )
        }
      >
        {fields.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map((fd) => {
              if (fd.type === "select")
                return (
                  <ModalField key={fd.key} label={labelFor(fd)}>
                    <select className={modalStyles.input} value={f.specs[fd.key] ?? ""} onChange={(e) => setSpec(fd.key, e.target.value)}>
                      <option value="">{fd.req ? "Elegir…" : "No aplica / sin dato"}</option>
                      {fd.options.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </ModalField>
                );
              if (fd.type === "text")
                return (
                  <ModalField key={fd.key} label={labelFor(fd)}>
                    <input className={modalStyles.input} value={f.specs[fd.key] ?? ""} onChange={(e) => setSpec(fd.key, e.target.value)} placeholder={fd.placeholder} />
                  </ModalField>
                );
              const units = unitsOf(fd, f.system);
              const raw = f.specs[fd.key] ?? {};
              const u = units.includes(raw.u) ? raw.u : units[0];
              const frac = units[0] === "in";
              return (
                <ModalField key={fd.key} label={labelFor(fd)} hint={isSystemField(fd) && f.system === "in" && frac ? "Acepta fracciones: 1/2, 1-1/2" : undefined}>
                  <div className="flex">
                    <input
                      className={`${modalStyles.input} ${units.length > 1 || u ? "rounded-r-none" : ""}`}
                      inputMode={frac ? "text" : "decimal"}
                      value={raw.text ?? ""}
                      onChange={(e) => setSpec(fd.key, { text: e.target.value, u })}
                    />
                    {units.length > 1 ? (
                      <select
                        aria-label={`Unidad de ${fd.label}`}
                        className="h-10 rounded-r-lg border border-l-0 border-border bg-muted px-2 text-sm font-medium"
                        value={u}
                        onChange={(e) => setSpec(fd.key, { text: raw.text ?? "", u: e.target.value })}
                      >
                        {units.map((x) => (
                          <option key={x} value={x}>{unitLabel(x)}</option>
                        ))}
                      </select>
                    ) : (
                      u && <span className="grid h-10 shrink-0 place-items-center rounded-r-lg border border-l-0 border-border bg-muted px-3 text-sm text-muted-foreground">{unitLabel(u)}</span>
                    )}
                  </div>
                </ModalField>
              );
            })}
          </div>
        )}
        {similar.length > 0 && (
          <RuleNote tone="amber">
            <AlertTriangle size={14} className="-mt-0.5 mr-1.5 inline" aria-hidden="true" />
            Ya hay {similar.length === 1 ? "una pieza" : `${similar.length} piezas`} de {sub?.name.toLowerCase()} con esas medidas:{" "}
            {similar.slice(0, 3).map((p, i) => (
              <span key={p.id}>
                {i > 0 && ", "}
                <Link to={`/app/catalogo/${p.id}`} onClick={onNavigate} className="font-semibold underline">{p.name} · {p.brand || "marca por identificar"}</Link>
              </span>
            ))}
            . Si es la misma pieza, cómprala en esa ficha en lugar de crear otra. Coincidir en medidas no la hace equivalente.
          </RuleNote>
        )}
      </Section>

      {/* 3. Marca, proveedor y códigos */}
      <Section title="Marca, proveedor y códigos" hint="Registra lo que se conoce. Lo que no, queda por identificar y en seguimiento; nunca se inventa.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <ModalField label={<>Marca / fabricante<Req /></>}>
              <Combobox
                aria-label="Marca o fabricante"
                items={brands.map((b) => ({ value: b, label: b }))}
                value={f.brand}
                onChange={(v) => setF((x) => ({ ...x, brand: v }))}
                onCreate={(v) => setF((x) => ({ ...x, brand: v }))}
                createLabel={(t) => `Usar la marca «${t}»`}
                disabled={f.brandPending}
                placeholder={f.brandPending ? "Por identificar" : "Ej.: NOK, Bosch"}
              />
            </ModalField>
            <label className="mt-1.5 inline-flex items-center gap-2 text-xs text-foreground/80">
              <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={f.brandPending} onChange={(e) => setF((x) => ({ ...x, brandPending: e.target.checked, brand: e.target.checked ? "" : x.brand }))} />
              No se conoce todavía (por identificar)
            </label>
          </div>
          <ModalField label="Proveedor" hint={f.supplier ? "Se propone al comprarla." : "Queda por identificar, en seguimiento."}>
            <Combobox
              aria-label="Proveedor"
              placeholder="Escribe el proveedor…"
              items={[{ value: "", label: "Por identificar" }, ...suppliers.map((s) => ({ value: s.id, label: s.name, keywords: s.categories || [] }))]}
              value={f.supplier}
              onChange={(v) => setF((x) => ({ ...x, supplier: v }))}
            />
          </ModalField>
          <div>
            <ModalField label="Códigos OEM" hint="Si tiene varios, sepáralos con coma. El primero es el principal.">
              <input className={`${modalStyles.input} code`} value={f.oem} onChange={set("oem")} placeholder="Ej.: 90311-35052" />
            </ModalField>
            {!list(f.oem).length && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>Sin OEM:</span>
                <Segmented
                  value={f.oemNA ? "na" : "pend"}
                  onChange={(v) => setF((x) => ({ ...x, oemNA: v === "na" }))}
                  options={[
                    { value: "pend", label: "Pendiente" },
                    { value: "na", label: "No aplica" },
                  ]}
                />
              </div>
            )}
          </div>
          <ModalField label="Números alternos" hint="Separados por coma. Entran pendientes de verificar.">
            <input className={`${modalStyles.input} code`} value={f.alt} onChange={set("alt")} />
          </ModalField>
          <ModalField label="Código de barras">
            <input className={`${modalStyles.input} code`} inputMode="numeric" value={f.barcode} onChange={set("barcode")} />
          </ModalField>
          <p className="flex items-start gap-2 self-end text-xs text-muted-foreground">
            <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            Las fotos y documentos se agregan desde la ficha, una vez creada.
          </p>
          {dup && (
            <div className="rounded-xl border border-destructive/25 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive sm:col-span-2">
              <AlertTriangle size={14} className="-mt-0.5 mr-1.5 inline" aria-hidden="true" />
              El código <span className="code font-semibold">{dup.code}</span> ya pertenece a{" "}
              <Link to={`/app/catalogo/${dup.p.id}`} onClick={onNavigate} className="font-semibold underline">
                {dup.p.name} ({codeOf(dup.p)})
              </Link>
              . No se crean fichas duplicadas ni se suman existencias dos veces.
            </div>
          )}
        </div>
      </Section>

      {/* 4. Precio */}
      <Section title="Costo y precio">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {can.costs ? (
            <ModalField label={<>Costo por unidad (B/.)<Req /></>} hint={editing ? undefined : "Estimado; el real queda al recibir la compra."}>
              <DecimalInput className={modalStyles.input} value={f.cost} onChange={(n) => setF((x) => ({ ...x, cost: n || "" }))} />
            </ModalField>
          ) : null}
          {can.price ? (
            <ModalField label={<>Precio de venta (B/.)<Req /></>}>
              <DecimalInput className={modalStyles.input} value={f.price} onChange={(n) => setF((x) => ({ ...x, price: n || "" }))} />
            </ModalField>
          ) : null}
          {(!can.costs || !can.price) && (
            <p className="text-sm text-muted-foreground sm:col-span-2">
              {editing
                ? "El costo y el precio de esta ficha no se cambian aquí: el costo sale de las compras recibidas y el precio se cambia con autorización."
                : "Tu rol no ve costos o precios: la ficha queda como borrador y un Administrador los completa."}
            </p>
          )}
          <ModalField label="Stock mínimo">
            <input className={modalStyles.input} inputMode="numeric" value={f.min} onChange={set("min")} />
          </ModalField>
          <div className="grid grid-cols-[1fr_5rem] gap-2">
            <ModalField label="Se compra por">
              <select className={modalStyles.input} value={f.mode} onChange={set("mode")}>
                <option value="unidad">Unidad</option>
                <option value="paquete">Paquete</option>
              </select>
            </ModalField>
            {f.mode === "paquete" && (
              <ModalField label="Trae">
                <input className={modalStyles.input} inputMode="numeric" value={f.size} onChange={set("size")} aria-label="Unidades que trae cada paquete" />
              </ModalField>
            )}
          </div>
        </div>
      </Section>

      {/* 5. Ubicación */}
      <Section
        title={<>Ubicación en bodega<Req /></>}
        hint={`Sugeridas para ${sub?.name ?? cat?.name}. Puedes elegir otra válida y más de una; la primera es la principal.`}
      >
        <div className="flex flex-wrap gap-2">
          {suggested.map((code) => {
            const on = f.slots.includes(code);
            return (
              <button
                key={code}
                type="button"
                aria-pressed={on}
                onClick={() => toggleSlot(code)}
                className={`pressable code inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold ${on ? "border-brand bg-brand-muted text-brand" : "border-border bg-card text-foreground hover:bg-muted"}`}
              >
                <MapPin size={14} aria-hidden="true" /> {code}
              </button>
            );
          })}
          <span className="inline-flex items-center gap-1.5">
            <input
              aria-label="Otra ubicación"
              className={`${modalStyles.input} code h-9 w-28 uppercase`}
              value={slotText}
              onChange={(e) => setSlotText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSlot();
                }
              }}
              placeholder="A-11-3"
            />
            <button type="button" className={`${modalStyles.secondary} h-9 px-3`} disabled={!slotOk} onClick={addSlot}>
              Agregar
            </button>
          </span>
        </div>
        {slotText.trim() && !slotOk && <p className="text-xs text-amber-700">Formato estante-nivel de la zona Principal (A) o Taller (B), p. ej. A-11-3. La Cuarentena no recibe piezas nuevas.</p>}
        {f.slots.length > 0 && (
          <ul className="flex flex-wrap gap-2 text-sm">
            {f.slots.map((code, i) => (
              <li key={code} className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1">
                {i === 0 ? <Star size={13} className="fill-signal text-signal" aria-label="Principal" /> : null}
                <span className="code font-semibold">{code}</span>
                {i > 0 && (
                  <button type="button" className="text-xs font-medium text-brand underline-offset-2 hover:underline" onClick={() => makeMain(code)}>
                    hacer principal
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!editing && <p className="text-xs text-muted-foreground">Existencia inicial: 0 unidades. Entran solo con una compra recibida o un ajuste aprobado; crear la ficha no mueve el inventario.</p>}
      </Section>

      {/* 6. Aplicaciones vehiculares */}
      <Section
        title="Aplicaciones vehiculares"
        hint="Para piezas que dependen del vehículo. Una pieza puede servir a varios; cada uno entra pendiente hasta que Administración revise la evidencia."
        action={
          <button type="button" className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setF((x) => ({ ...x, compat: [...x.compat, emptyCompat()] }))}>
            <Plus size={15} /> Agregar vehículo
          </button>
        }
      >
        {f.compat.length === 0 ? (
          <p className="text-sm text-muted-foreground">{editing ? "Los vehículos que ya tiene se ven en la ficha. Aquí puedes proponer otros." : "Sin vehículos: la pieza queda como de uso general."}</p>
        ) : (
          <ol className="space-y-3">
            {f.compat.map((r, i) => (
              <li key={i} className="rounded-xl border border-border p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    <Car size={15} className="text-muted-foreground" aria-hidden="true" /> Vehículo {i + 1}
                  </span>
                  <button
                    type="button"
                    className="pressable inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-destructive hover:bg-destructive/5"
                    onClick={() => setF((x) => ({ ...x, compat: x.compat.filter((_, j) => j !== i) }))}
                  >
                    <Trash2 size={14} /> Quitar
                  </button>
                </div>
                <CompatFields value={r} onChange={(v) => setF((x) => ({ ...x, compat: x.compat.map((y, j) => (j === i ? v : y)) }))} />
              </li>
            ))}
          </ol>
        )}
      </Section>

      {missingSet.size > 0 && (
        <RuleNote tone="amber">
          <strong>Para activarla falta:</strong> {check.missing.join(" · ")}. Mientras tanto se puede guardar como borrador.
        </RuleNote>
      )}
    </div>
  );
}
