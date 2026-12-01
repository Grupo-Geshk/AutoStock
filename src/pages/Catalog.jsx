import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Plus, FileSpreadsheet, List, Search, Boxes, CheckCircle2, Settings2 } from "lucide-react";
import { useDemo, available } from "@/store/DemoStore";
import { money } from "@/lib/format";
import { Table, Td, SearchInput, CompatPill, compatSummary, Segmented, EmptyState, Pill } from "@/components/ui/kit";
import Modal from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import CatalogSearch from "@/components/catalog/CatalogSearch";
import NewPartGateway from "@/components/catalog/NewPartGateway";
import { useRole } from "@/lib/role";

import { searchCodes, keyOf, codeOf, brandOf, findSub, missingOf, pendingOf, PRODUCT_STATUS, specLine } from "@/lib/catalog";
const norm = (s) => String(s).toLowerCase().replace(/[\s\-./]/g, "");

// Catálogo del taller: lo que tenemos. Lo principal es el buscador; la lista
// completa es otra vista que se abre desde el encabezado.
export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const list = params.get("vista") === "lista";
  const toggleList = () => setParams(list ? {} : { vista: "lista" }, { replace: true });
  const [creating, setCreating] = useState(false);
  const { can } = useRole();
  const [importing, setImporting] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-end gap-2">
        <Link to="/app/catalogo/categorias" className={modalStyles.secondary}>
          <Settings2 size={16} />
          Categorías y campos
        </Link>
        <button className={modalStyles.secondary} onClick={toggleList} aria-pressed={list}>
          {list ? <Search size={16} /> : <List size={16} />}
          {list ? "Volver a la búsqueda" : "Lista completa"}
        </button>
        {can.parts && (
          <>
        <button className={modalStyles.secondary} onClick={() => setImporting(true)}>
          <FileSpreadsheet size={16} />
          Importar Excel
        </button>
        <button className={modalStyles.primary} onClick={() => setCreating(true)}>
          <Plus size={16} />
          Nuevo repuesto
        </button>
          </>
        )}
      </div>

      {list ? <CatalogList /> : <CatalogSearch />}

      <NewPartGateway open={creating} onClose={() => setCreating(false)} />
      <ImportModal open={importing} onClose={() => setImporting(false)} />
    </div>
  );
}

function CatalogList() {
  const { state } = useDemo();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [params] = useSearchParams();
  const [cat, setCat] = useState("");
  const [sub, setSub] = useState("");
  const [ficha, setFicha] = useState(params.get("ficha") || "");
  const [compat, setCompat] = useState("");
  const [brand, setBrand] = useState(params.get("marca") || "");
  const catalog = state.catalog;
  const brands = useMemo(() => [...new Set(state.products.map((p) => p.brand).filter(Boolean))].sort(), [state.products]);
  const brandCount = (p) => state.products.filter((x) => x.family === p.family).length;
  const curCat = catalog.categories.find((c) => c.id === cat);

  const fichaOf = (p) => (p.status === "borrador" ? "borrador" : p.status === "inactivo" ? "inactivo" : missingOf(catalog, p).length || pendingOf(p).length ? "pendientes" : "completa");

  const list = useMemo(() => {
    const k = norm(q);
    return state.products.filter((p) => {
      if (cat && p.catId !== cat) return false;
      if (sub && p.subId !== sub) return false;
      if (ficha && fichaOf(p) !== ficha) return false;
      if (compat && compatSummary(p) !== compat) return false;
      if (brand && p.brand !== brand) return false;
      if (!k) return true;
      return norm([p.name, p.brand, p.subcategory, ...searchCodes(p)].join(" ")).includes(k);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.products, q, cat, sub, ficha, compat, brand, catalog]);

  const counts = useMemo(() => {
    const c = { "": state.products.length };
    state.products.forEach((p) => (c[compatSummary(p)] = (c[compatSummary(p)] || 0) + 1));
    return c;
  }, [state.products]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="Buscar por nombre, marca o cualquier código" className="lg:w-96" />
        <select
          aria-label="Filtrar por categoría"
          className={`${modalStyles.input} lg:w-60`}
          value={cat}
          onChange={(e) => {
            setCat(e.target.value);
            setSub("");
          }}
        >
          <option value="">Todas las categorías</option>
          {catalog.categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        {curCat && (
          <select aria-label="Filtrar por subcategoría" className={`${modalStyles.input} lg:w-56`} value={sub} onChange={(e) => setSub(e.target.value)}>
            <option value="">Todas las subcategorías</option>
            {curCat.subs.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
        <select aria-label="Filtrar por marca" className={`${modalStyles.input} lg:w-52`} value={brand} onChange={(e) => setBrand(e.target.value)}>
          <option value="">Todas las marcas</option>
          {brands.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        <select aria-label="Filtrar por estado de la ficha" className={`${modalStyles.input} lg:w-52`} value={ficha} onChange={(e) => setFicha(e.target.value)}>
          <option value="">Todas las fichas</option>
          <option value="borrador">Borradores</option>
          <option value="pendientes">Con datos por identificar</option>
          <option value="completa">Completas</option>
          <option value="inactivo">Inactivas</option>
        </select>
      </div>

      <Segmented
        value={compat}
        onChange={setCompat}
        options={[
          { value: "", label: "Todos", count: counts[""] },
          { value: "aprobada", label: "Compatibilidad confirmada", count: counts.aprobada || 0 },
          { value: "pendiente", label: "Pendiente", count: counts.pendiente || 0 },
          { value: "insuficiente", label: "Insuficiente", count: counts.insuficiente || 0 },
          { value: "universal", label: "Uso general", count: counts.universal || 0 },
        ]}
      />

      {list.length === 0 ? (
        <EmptyState icon={Boxes} title="No hay repuestos con esos filtros" text="Cambia la búsqueda o crea un repuesto nuevo." />
      ) : (
        <>
        <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card sm:hidden">
          {list.map((p) => (
            <Link key={p.id} to={`/app/catalogo/${p.id}`} className="flex items-start gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {brandOf(p)} · <span className="code">{keyOf(p)}</span>
                </span>
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  <CompatPill status={compatSummary(p)} short />
                  <FichaPill p={p} state={fichaOf(p)} />
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-semibold tabular-nums">{money(p.price)}</span>
                <span className={`text-xs tabular-nums ${available(p) < p.min ? "text-destructive font-semibold" : "text-muted-foreground"}`}>{available(p)} disp.</span>
              </span>
            </Link>
          ))}
        </div>
        <Table
          className="hidden sm:block"
          head={["Llave", "Repuesto", "Categoría", "Compatibilidad", { label: "Disponible", className: "text-right" }, { label: "Precio", className: "text-right" }]}
        >
          {list.map((p) => (
            <tr key={p.id} className="cursor-pointer hover:bg-muted/40" onClick={() => navigate(`/app/catalogo/${p.id}`)}>
              <Td>
                <Link to={`/app/catalogo/${p.id}`} className="code font-semibold text-foreground hover:text-brand" onClick={(e) => e.stopPropagation()}>
                  {keyOf(p)}
                </Link>
                {p.oem.length > 0 && <div className="code text-xs text-muted-foreground">{codeOf(p)}</div>}
              </Td>
              <Td>
                <Link to={`/app/catalogo/${p.id}`} className="font-medium text-foreground hover:text-brand" onClick={(e) => e.stopPropagation()}>
                  {p.name}
                </Link>
                <div className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground/80">{brandOf(p)}</span>
                  {brandCount(p) > 1 && <> · {brandCount(p)} marcas</>}
                  {specLine(catalog, p) && <> · {specLine(catalog, p)}</>}
                  {p.alt.length > 0 && <> · Alt. {p.alt.join(", ")}</>}
                </div>
                <FichaPill p={p} state={fichaOf(p)} className="mt-1" />
              </Td>
              <Td className="text-muted-foreground">
                <div className="whitespace-nowrap">{p.category}</div>
                <div className="text-xs">{p.subcategory}</div>
              </Td>
              <Td>
                <CompatPill status={compatSummary(p)} short />
              </Td>
              <Td className="text-right">
                <span className={`font-display text-base font-bold tabular-nums ${available(p) < p.min ? "text-destructive" : ""}`}>{available(p)}</span>
                <span className="text-xs text-muted-foreground"> / mín. {p.min}</span>
              </Td>
              <Td className="text-right font-semibold tabular-nums whitespace-nowrap">{money(p.price)}</Td>
            </tr>
          ))}
        </Table>
        </>
      )}
    </div>
  );
}

// Estado de la ficha en listados: solo se marca lo que no está completo
function FichaPill({ p, state, className = "" }) {
  if (state === "completa") return null;
  const s = state === "pendientes" ? { tone: "neutral", label: `Por identificar: ${pendingOf(p).join(", ") || "datos"}` } : PRODUCT_STATUS[state];
  return <Pill tone={s.tone} className={className}>{s.label}</Pill>;
}

// Vista previa de una carga desde Excel (RF-CAT-03): se marcan duplicados antes de confirmar.
// Lo importado no trae datos técnicos: entra como borrador para completarlo.
const SAMPLE_ROWS = [
  { oem: "90915-YZZE1", name: "Filtro de aceite Toyota", brand: "Toyota", price: 6.5, sub: "filtro-aceite" },
  { oem: "04465-0K290", name: "Pastillas delanteras Hilux", brand: "Akebono", price: 46.0, sub: "frenos-pastillas" },
  { oem: "17220-RZA-Y00", name: "Filtro de aire Honda CR-V", brand: "Honda", price: 17.0, sub: "filtro-aire" },
  { oem: "MR968274", name: "Filtro de aire Mitsubishi L200", brand: "Mitsubishi", price: 15.5, sub: "filtro-aire" },
  { oem: "PH6811", name: "Filtro de aceite Fram", brand: "Fram", price: 5.5, sub: "filtro-aceite" },
  { oem: "8-98165071-0", name: "Filtro de aceite Isuzu D-Max 3.0", brand: "Isuzu", price: 9.75, sub: "filtro-aceite" },
];

function ImportModal({ open, onClose }) {
  const { state, dispatch } = useDemo();
  const rows = SAMPLE_ROWS.map((r) => {
    const dup = state.products.find((p) => [...p.oem, ...p.alt].some((c) => norm(c) === norm(r.oem)));
    return { ...r, dup };
  });
  const fresh = rows.filter((r) => !r.dup);

  const confirm = () => {
    fresh.forEach((r) => {
      const { cat, sub } = findSub(state.catalog, r.sub);
      dispatch({
        type: "addProduct",
        product: { name: r.name, brand: r.brand, oem: [r.oem], catId: cat.id, subId: sub.id, category: cat.name, subcategory: sub.name, status: "borrador", supplierPending: true, price: r.price, cost: +(r.price * 0.5).toFixed(2), min: 4 },
      });
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Importar desde Excel"
      description="inventario_proveedor.xlsx · 6 filas. Revisa antes de incorporar."
      size="xl"
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>
            Cancelar
          </button>
          <button className={modalStyles.primary} onClick={confirm} disabled={!fresh.length}>
            Incorporar {fresh.length} nuevos
          </button>
        </>
      }
    >
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Código</th>
              <th className="px-3 py-2">Descripción</th>
              <th className="px-3 py-2">Subcategoría</th>
              <th className="px-3 py-2 text-right">Precio</th>
              <th className="px-3 py-2">Revisión</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.oem} className={r.dup ? "bg-amber-50/50" : ""}>
                <td className="px-3 py-2 code">{r.oem}</td>
                <td className="px-3 py-2">{r.name}</td>
                <td className="px-3 py-2 text-muted-foreground">{findSub(state.catalog, r.sub).sub?.name}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(r.price)}</td>
                <td className="px-3 py-2">
                  {r.dup ? (
                    <Pill tone="amber">Ya existe: {r.dup.sku}</Pill>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <CheckCircle2 size={14} /> Nuevo
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Los duplicados no se sobrescriben. Si el precio cambió, se propone como cambio para que Administración lo apruebe. Lo
        nuevo entra como borrador: le faltan los datos técnicos y la ubicación.
      </p>
    </Modal>
  );
}
