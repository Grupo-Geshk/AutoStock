// Un producto en varias marcas. Cada marca es un ítem propio, con su llave,
// precio, costo, existencias y códigos de proveedor; comparten nombre, OEM,
// datos técnicos y compatibilidad (el `family` del producto).
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { KeyRound, Plus, Pencil, Tags, X } from "lucide-react";
import { useDemo, available } from "@/store/DemoStore";
import { money } from "@/lib/format";
import { useRole } from "@/lib/role";
import { altCodesOf, brandsOf, keyOf, sharedAltCode } from "@/lib/catalog";
import { Card, SectionTitle } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import Combobox from "@/components/ui/Combobox";
import DecimalInput from "@/components/ui/DecimalInput";

// La llave del ítem: lleva directo a su ficha
export function KeyLink({ p, className = "" }) {
  if (!p) return null;
  return (
    <Link
      to={`/app/catalogo/${p.id}`}
      title={`Llave ${keyOf(p)}: ${p.name} · ${p.brand}. Abre la ficha con su precio de hoy.`}
      className={`code inline-flex items-center gap-1 rounded-md bg-brand-muted px-1.5 py-0.5 font-semibold text-brand hover:underline ${className}`}
    >
      <KeyRound size={11} aria-hidden="true" />
      {keyOf(p)}
    </Link>
  );
}

// Número de parte propio de la marca: un alterno que no sea de otro fabricante
const makerCode = (x) => {
  const code = x.alt?.[0];
  const ref = code && x.refs?.find((r) => r.code === code);
  return code && (!ref?.maker || ref.maker === x.brand) ? code : "";
};

export function BrandsCard({ p }) {
  const { state } = useDemo();
  const { can } = useRole();
  const [adding, setAdding] = useState(false);
  const items = brandsOf(state.products, p);
  const sorted = [items[0], ...items.slice(1).sort((a, b) => a.price - b.price)];

  return (
    <Card className="p-5 sm:p-6">
      <SectionTitle
        title="Marcas de este producto"
        subtitle={items.length > 1 ? `${items.length} marcas · cada una con su llave, su precio y sus existencias` : "Solo hay esta marca. Si se trae otra, se agrega aquí con su propio precio."}
        action={
          can.parts && (
            <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setAdding(true)}>
              <Plus size={15} /> Agregar marca
            </button>
          )
        }
      />
      <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
        {sorted.map((x) => {
          const self = x.id === p.id;
          return (
            <li key={x.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm ${self ? "bg-muted/50" : ""}`}>
              <span className="min-w-0 flex-1">
                {self ? (
                  <span className="font-semibold text-foreground">{x.brand}</span>
                ) : (
                  <Link to={`/app/catalogo/${x.id}`} className="font-semibold text-foreground hover:text-brand">{x.brand}</Link>
                )}
                {self && <span className="ml-2 text-xs text-muted-foreground">esta ficha</span>}
                <span className="block text-xs text-muted-foreground">
                  <span className="code">{keyOf(x)}</span>
                  {makerCode(x) && <> · fabricante <span className="code">{makerCode(x)}</span></>}
                </span>
              </span>
              <span className={`w-20 text-right tabular-nums ${available(x) < x.min ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{available(x)} disp.</span>
              {can.costs && <span className="hidden w-24 text-right text-xs tabular-nums text-muted-foreground sm:inline">Costo {money(x.cost)}</span>}
              <span className="w-20 text-right font-semibold tabular-nums">{x.price > 0 ? money(x.price) : "Por definir"}</span>
            </li>
          );
        })}
      </ul>
      <AddBrandModal open={adding} onClose={() => setAdding(false)} base={p} />
    </Card>
  );
}

function AddBrandModal({ open, onClose, base }) {
  const { state, dispatch, supplierById } = useDemo();
  const { can, user } = useRole();
  const navigate = useNavigate();
  const empty = { brand: "", maker: "", cost: "", price: "", min: "", supplierId: base.suppliers[0] || "", supplierCode: "" };
  const [f, setF] = useState(empty);
  const taken = brandsOf(state.products, base).map((x) => x.brand.toLowerCase());
  const brands = useMemo(() => [...new Set(state.products.map((x) => x.brand).filter(Boolean))].sort(), [state.products]);
  const dup = f.brand && taken.includes(f.brand.trim().toLowerCase());
  const close = () => {
    setF(empty);
    onClose();
  };

  const save = () => {
    const { id: _id, sku: _sku, lots: _lots, refs: _refs, created: _c, ...shared } = base;
    const id = `p${Date.now()}`;
    dispatch({
      type: "addProduct",
      by: user,
      product: {
        ...shared,
        id,
        brand: f.brand.trim(),
        brandPending: false,
        alt: f.maker.trim() ? [f.maker.trim()] : [],
        barcode: "",
        cost: can.costs ? +f.cost || 0 : 0,
        price: can.costs ? +f.price || 0 : 0,
        min: +f.min || 0,
        stock: { A: 0, B: 0, C: 0 },
        reserved: 0,
        reservedTaller: 0,
        sold30: 0,
        special: false,
        location: "Por asignar",
        slots: [],
        lots: [],
        suppliers: f.supplierId ? [f.supplierId] : [],
        supplierPending: !f.supplierId,
        altCodes: f.supplierId && f.supplierCode.trim() ? [{ code: f.supplierCode.trim(), supplierId: f.supplierId }] : [],
      },
    });
    close();
    navigate(`/app/catalogo/${id}`);
  };

  return (
    <Modal
      open={open}
      onClose={close}
      closeOnBackdrop={false}
      title="Agregar marca"
      description={`${base.name}${base.oem[0] ? ` · ${base.oem[0]}` : ""}. Comparte datos técnicos, OEM y compatibilidad; tendrá su propia llave, precio y existencias.`}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={close}>Cancelar</button>
          <button className={modalStyles.primary} disabled={!f.brand.trim() || dup} onClick={save}>
            <Tags size={16} /> Crear ítem
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ModalField label="Marca" className="sm:col-span-2" hint={dup ? "Este producto ya tiene esa marca." : undefined}>
          <Combobox
            aria-label="Marca"
            items={brands.filter((b) => !taken.includes(b.toLowerCase())).map((b) => ({ value: b, label: b }))}
            value={f.brand}
            onChange={(v) => setF((x) => ({ ...x, brand: v || "" }))}
            onCreate={(v) => setF((x) => ({ ...x, brand: v }))}
            createLabel={(t) => `Usar la marca «${t}»`}
            placeholder="Ej.: MANN-FILTER, FRAM"
          />
        </ModalField>
        <ModalField label="Código del fabricante" hint="El número de parte de esa marca, si se conoce">
          <input className={modalStyles.input} value={f.maker} onChange={(e) => setF((x) => ({ ...x, maker: e.target.value }))} placeholder="Ej.: W 68/3" />
        </ModalField>
        <ModalField label="Mínimo">
          <input className={modalStyles.input} inputMode="numeric" value={f.min} onChange={(e) => setF((x) => ({ ...x, min: e.target.value.replace(/\D/g, "") }))} />
        </ModalField>
        {can.costs && (
          <>
            <ModalField label="Costo">
              <DecimalInput className={modalStyles.input} value={f.cost} onChange={(n) => setF((x) => ({ ...x, cost: n || "" }))} />
            </ModalField>
            <ModalField label="Precio de venta" hint={base.price ? `${base.brand}: ${money(base.price)}` : undefined}>
              <DecimalInput className={modalStyles.input} value={f.price} onChange={(n) => setF((x) => ({ ...x, price: n || "" }))} />
            </ModalField>
          </>
        )}
        <ModalField label="Proveedor">
          <select className={modalStyles.input} value={f.supplierId} onChange={(e) => setF((x) => ({ ...x, supplierId: e.target.value }))}>
            <option value="">Por identificar</option>
            {state.suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </ModalField>
        <ModalField label="Código alterno de ese proveedor" hint={f.supplierId ? `Como lo llama ${supplierById[f.supplierId]?.name.split(",")[0]}. Se pueden agregar más después.` : undefined}>
          <input className={modalStyles.input} disabled={!f.supplierId} value={f.supplierCode} onChange={(e) => setF((x) => ({ ...x, supplierCode: e.target.value }))} />
        </ModalField>
      </div>
    </Modal>
  );
}

// Códigos alternos: los mandan los proveedores, a veces varios para el mismo
// ítem y a veces el mismo para ítems distintos. Se guardan todos para poder
// buscar con ellos, pero no identifican el ítem: eso lo hace la llave.
export function AltCodesModal({ open, onClose, p }) {
  const { state, dispatch } = useDemo();
  const [draft, setDraft] = useState(null);
  const [supplierId, setSupplierId] = useState(null);
  const [code, setCode] = useState("");
  const list = draft ?? altCodesOf(p);
  const name = (sid) => (sid ? state.suppliers.find((s) => s.id === sid)?.name.split(",")[0] : "Sin proveedor");
  const sid = supplierId ?? (p.suppliers[0] || "");
  const clean = code.trim();
  const repeated = clean && list.some((a) => a.code === clean && a.supplierId === (sid || null));
  const shared = clean ? sharedAltCode(state.products, p, clean) : [];
  const close = () => {
    setDraft(null);
    setCode("");
    setSupplierId(null);
    onClose();
  };
  const add = () => {
    if (!clean || repeated) return;
    setDraft([...list, { code: clean, supplierId: sid || null }]);
    setCode("");
  };
  const save = () => {
    const before = altCodesOf(p);
    const key = (a) => `${a.supplierId}|${a.code}`;
    const now = new Set(list.map(key));
    const was = new Set(before.map(key));
    for (const a of before) if (!now.has(key(a))) dispatch({ type: "removeAltCode", id: p.id, code: a.code, supplierId: a.supplierId });
    for (const a of list) if (!was.has(key(a))) dispatch({ type: "addAltCode", id: p.id, code: a.code, supplierId: a.supplierId });
    close();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      closeOnBackdrop={false}
      title="Códigos alternos"
      description={`${p.name} · ${p.brand} · llave ${keyOf(p)}. Los proveedores pueden mandar varios códigos para este ítem y repetir códigos de otros. Se guardan para buscar; el ítem lo identifica su llave.`}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={close}>Cancelar</button>
          <button className={modalStyles.primary} onClick={save}>Guardar</button>
        </>
      }
    >
      <div className="space-y-4">
        {list.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no tiene códigos alternos.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {list.map((a) => {
              const others = sharedAltCode(state.products, p, a.code);
              return (
                <li key={`${a.supplierId}|${a.code}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="code font-semibold text-foreground">{a.code}</span>
                    <span className="block text-xs text-muted-foreground">
                      {name(a.supplierId)}
                      {others.length > 0 && <span className="text-amber-700"> · también en {others.map(keyOf).join(", ")}</span>}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                    aria-label={`Quitar el código ${a.code} de ${name(a.supplierId)}`}
                    onClick={() => setDraft(list.filter((x) => x !== a))}
                  >
                    <X size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
          <ModalField label="Proveedor">
            <select className={modalStyles.input} value={sid} onChange={(e) => setSupplierId(e.target.value)}>
              {state.suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
              <option value="">Sin proveedor</option>
            </select>
          </ModalField>
          <ModalField label="Código que manda">
            <input
              className={`${modalStyles.input} code`}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
              placeholder="Ej.: 12312414"
            />
          </ModalField>
          <button type="button" className={`${modalStyles.secondary} h-10`} disabled={!clean || repeated} onClick={add}>
            <Plus size={15} /> Agregar
          </button>
        </div>
        {repeated && <p className="text-xs text-muted-foreground">Ese proveedor ya tiene ese código en este ítem.</p>}
        {!repeated && shared.length > 0 && (
          <p className="text-xs text-amber-800">
            Ese código también está en {shared.map((x) => `${keyOf(x)} (${x.brand})`).join(", ")}. Se puede guardar igual; al buscarlo saldrán todos y se distinguen por la llave.
          </p>
        )}
      </div>
    </Modal>
  );
}

export function AltCodesEdit({ p }) {
  const { can } = useRole();
  const [open, setOpen] = useState(false);
  if (!can.parts) return null;
  return (
    <>
      <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setOpen(true)}>
        <Pencil size={14} /> Alternos
      </button>
      <AltCodesModal open={open} onClose={() => setOpen(false)} p={p} />
    </>
  );
}
