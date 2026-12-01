// Catálogo editable: categorías → subcategorías → campos. Cada campo es de
// medida (valor + unidad), texto o lista. Los campos de la categoría aplican a
// todas sus subcategorías; una subcategoría puede agregar los suyos o cambiar
// uno de la categoría usando la misma clave.
//
// Las medidas se guardan como { v: número, u: unidad, t?: como se escribió }.
// Nunca se convierten entre unidades: 1/2 in no se compara con 12.7 mm.

export const SYSTEM_UNITS = { mm: { length: "mm", pitch: "mm" }, in: { length: "in", pitch: "hilos/pulg" } };
const UNIT_LABEL = { in: "pulg" };
export const unitLabel = (u) => UNIT_LABEL[u] ?? u;

// Unidades que se ofrecen al crear un campo nuevo
export const KNOWN_UNITS = ["mm", "in", "ml", "L", "gal", "V", "A", "Ah", "W", "kW", "°C", "%", "pines", "canales", "dientes", "estrías", "agujeros"];

export const PRODUCT_STATUS = {
  activo: { label: "Activo", tone: "green" },
  borrador: { label: "Borrador", tone: "amber" },
  inactivo: { label: "Inactivo", tone: "neutral" },
};

// Código que se muestra junto al nombre: el OEM principal o, si no hay, el interno
export const codeOf = (p) => p?.oem?.[0] || p?.sku || "";
export const brandOf = (p) => (p?.brandPending ? "Marca por identificar" : p?.brand || "Sin marca");

// Llave: el código del sistema para un ítem (un producto en una marca). Es lo
// único que sale en cotizaciones y facturas: identifica el ítem sin regalar el
// código OEM ni el del proveedor.
export const keyOf = (p) => p?.sku || "";
// Las otras marcas del mismo producto (mismo `family`), la propia primero
export const brandsOf = (products, p) => (p ? [p, ...products.filter((x) => x.family && x.family === p.family && x.id !== p.id)] : []);
// Códigos alternos: los que mandan los proveedores en facturas y listas. Un
// ítem puede tener varios, incluso varios del mismo proveedor, y el mismo
// código puede aparecer en otro ítem. No son confiables: se guardan para
// encontrar el ítem, pero lo que lo identifica es la llave.
export const altCodesOf = (p) => p?.altCodes || [];
export const altCodesFrom = (p, supplierId) => altCodesOf(p).filter((a) => a.supplierId === supplierId).map((a) => a.code);
// Para mostrar en una línea: "ICR-10455 / 10455-TY"
export const supplierCodeOf = (p, supplierId) => altCodesFrom(p, supplierId).join(" / ");
// Otros ítems que tienen el mismo código alterno (por eso no es confiable)
const normCode = (c) => String(c || "").toLowerCase().replace(/[\s.\-/]/g, "");
export const sharedAltCode = (products, p, code) => products.filter((x) => x.id !== p.id && altCodesOf(x).some((a) => normCode(a.code) === normCode(code)));
// Todo lo que se puede escribir para encontrar un ítem
export const searchCodes = (p) => [p.sku, p.barcode, ...(p.oem || []), ...(p.alt || []), ...altCodesOf(p).map((a) => a.code)].filter(Boolean);

export const findCat = (catalog, catId) => catalog.categories.find((c) => c.id === catId);
export function findSub(catalog, subId) {
  for (const cat of catalog.categories) {
    const sub = cat.subs.find((s) => s.id === subId);
    if (sub) return { cat, sub };
  }
  return { cat: null, sub: null };
}

// Campos que pide el formulario para una subcategoría (los de la categoría primero)
export function fieldsFor(catalog, catId, subId) {
  const cat = findCat(catalog, catId);
  if (!cat) return [];
  const sub = cat.subs.find((s) => s.id === subId);
  const own = sub?.fields ?? [];
  const merged = cat.fields.map((f) => own.find((o) => o.key === f.key) ?? f);
  return [...merged, ...own.filter((o) => !cat.fields.some((f) => f.key === o.key))];
}

// Unidades posibles de un campo de medida según el sistema elegido (mm / in)
export function unitsOf(field, system = "mm") {
  if (Array.isArray(field.units)) return field.units;
  if (field.units === "system") return [SYSTEM_UNITS[system].length];
  if (field.units && typeof field.units === "object") return [field.units[system]];
  return [""];
}
export const isSystemField = (f) => f.type === "measure" && !Array.isArray(f.units);

export const shelvesFor = (catalog, catId, subId) => {
  const { sub } = findSub(catalog, subId);
  return sub?.shelves ?? findCat(catalog, catId)?.shelves ?? [];
};

// "1-1/2", "1 1/2", "1/2", "0,5", "35" → número
export function parseNum(text) {
  const s = String(text ?? "").trim().replace(",", ".");
  if (!s) return NaN;
  const mixed = s.match(/^(\d+)[\s-]+(\d+)\/(\d+)$/);
  if (mixed) return +mixed[1] + +mixed[2] / +mixed[3];
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) return +frac[1] / +frac[2];
  return /^-?\d*\.?\d+$/.test(s) ? Number(s) : NaN;
}

const fmtNum = (n) => (Number.isInteger(n) ? String(n) : String(+n.toFixed(3)));

export function fmtMeasure(val) {
  if (val == null) return "";
  if (typeof val !== "object") return String(val);
  const n = val.t ?? fmtNum(val.v);
  return val.u ? `${n} ${unitLabel(val.u)}` : n;
}

export const hasValue = (val) => (val && typeof val === "object" ? Number.isFinite(val.v) : String(val ?? "").trim() !== "");

// Medidas principales en una línea: "35 × 52 × 7 mm"
export function specLine(catalog, p, max = 3) {
  const ms = fieldsFor(catalog, p.catId, p.subId)
    .filter((f) => f.type === "measure" && hasValue(p.specs?.[f.key]))
    .slice(0, max)
    .map((f) => p.specs[f.key]);
  if (!ms.length) return "";
  const u = ms[0].u;
  return ms.every((m) => m.u === u) ? `${ms.map((m) => m.t ?? fmtNum(m.v)).join(" × ")} ${unitLabel(u)}` : ms.map(fmtMeasure).join(" · ");
}

// Lo que falta para que la ficha quede completa (activa). Lo pendiente
// declarado (marca, proveedor u OEM "por identificar") no impide activarla:
// queda en seguimiento.
export function missingOf(catalog, p) {
  const out = [];
  if (!p.unit) out.push("Unidad de venta");
  if (!(p.cost > 0)) out.push("Costo");
  if (!(p.price > 0)) out.push("Precio de venta");
  if (!p.location || p.location === "Por asignar") out.push("Ubicación en bodega");
  if (!p.brand && !p.brandPending) out.push("Marca o fabricante");
  for (const f of fieldsFor(catalog, p.catId, p.subId)) if (f.req && !hasValue(p.specs?.[f.key])) out.push(f.label);
  return out;
}

export function pendingOf(p) {
  const out = [];
  if (p.brandPending) out.push("Marca");
  if (p.supplierPending || !p.suppliers?.length) out.push("Proveedor");
  if (p.oemPending) out.push("OEM");
  return out;
}

export const slug = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 24) || "campo";

// Estantes conocidos de la bodega (para validar una ubicación escrita a mano)
export function knownShelves(products) {
  const set = new Set();
  for (const p of products) {
    if (p.location?.match(/^[ABC]-\d{2}-\d$/)) set.add(p.location.slice(0, 4));
    for (const lot of p.lots || []) for (const x of lot.places) set.add(x.code.slice(0, 4));
  }
  return set;
}
// Una ubicación válida para guardar piezas nuevas: zona Principal o Taller, estante existente, nivel 1–6
export const validSlot = (code, shelves) => /^[AB]-\d{2}-[1-6]$/.test(code) && shelves.has(code.slice(0, 4));

// Años "2016–2024" a partir de desde/hasta
export const yearsLabel = (from, to) => (from && to && to !== from ? `${from}–${to}` : `${from || to || ""}`);
