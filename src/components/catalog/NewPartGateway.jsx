// Pasarela de una pieza: primero se busca si ya existe (no se crean fichas
// duplicadas). Si existe, se compra más; si no, se crea su ficha y queda en 0
// hasta que una orden de compra aprobada y recibida la haga entrar a la bodega.
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Plus, ShoppingCart, ArrowLeft, FilePen } from "lucide-react";
import { useDemo, physical } from "@/store/DemoStore";
import { money } from "@/lib/format";
import { codeOf, searchCodes } from "@/lib/catalog";
import { SearchInput } from "@/components/ui/kit";
import Modal from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { useRole } from "@/lib/role";
import PartForm, { emptyPart, checkPart, toProduct } from "./PartForm";

const norm = (s) => String(s ?? "").toLowerCase().replace(/[\s\-./]/g, "");

/**
 * startAt="form" salta la búsqueda; onCreated(product) recibe la pieza creada en
 * lugar de mostrar el paso final (lo usa la orden de compra para agregarla).
 * preset = { catId, subId, system, name } abre el formulario ya ubicado (pruebas de aceptación).
 */
export default function NewPartGateway({ open, onClose, startAt = "search", onCreated, preset }) {
  const { state, dispatch, productById } = useDemo();
  const { can, user } = useRole();
  const navigate = useNavigate();
  const [step, setStep] = useState(startAt);
  const [q, setQ] = useState("");
  const [f, setF] = useState(() => emptyPart(state.catalog, preset));
  const [createdId, setCreatedId] = useState(null);

  useEffect(() => {
    if (!open) return;
    setStep(startAt);
    setQ("");
    setF(emptyPart(state.catalog, preset));
    setCreatedId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, startAt]);

  const check = useMemo(() => checkPart(f, { catalog: state.catalog, products: state.products, can }), [f, state.catalog, state.products, can]);

  const matches = useMemo(() => {
    const k = norm(q);
    if (k.length < 2) return [];
    return state.products.filter((p) => norm([p.name, p.brand, ...searchCodes(p)].join(" ")).includes(k)).slice(0, 6);
  }, [q, state.products]);

  const canBuy = can.page("compras");

  const startForm = () => {
    // Lo buscado se aprovecha: una sola palabra con números es un código, lo demás el nombre
    const text = q.trim();
    setF({ ...emptyPart(state.catalog, preset), ...(/\d/.test(text) && !/\s/.test(text) ? { oem: text } : { name: text }) });
    setStep("form");
  };

  const save = (draft) => {
    const { newCompat, ...data } = toProduct(f, { catalog: state.catalog, by: user, draft });
    const product = { id: `p${Date.now()}`, ...data, compat: newCompat };
    dispatch({ type: "addProduct", product, by: user });
    if (onCreated) {
      onCreated(product);
      onClose();
      return;
    }
    setCreatedId(product.id);
    setStep("done");
  };

  const created = productById[createdId];
  const go = (to) => {
    onClose();
    navigate(to);
  };

  const steps = {
    search: {
      title: "¿La pieza ya existe?",
      description: "Busca antes de crear: por código, OEM, alterno, código de barras o nombre.",
      footer: (
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button className={modalStyles.primary} disabled={norm(q).length < 2} onClick={startForm}>
            <Plus size={16} /> No está: crear pieza nueva
          </button>
        </>
      ),
    },
    form: {
      title: "Crear pieza nueva",
      description: "El formulario pide solo lo que corresponde a la categoría. La pieza queda en 0 unidades hasta que entre con una compra.",
      footer: (
        <>
          {startAt === "search" ? (
            <button className={modalStyles.secondary} onClick={() => setStep("search")}><ArrowLeft size={16} /> Volver</button>
          ) : (
            <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          )}
          <button className={modalStyles.secondary} disabled={check.blockers.length > 0} onClick={() => save(true)} title={check.blockers.join(" · ") || "Se completa después desde la ficha"}>
            <FilePen size={16} /> Guardar borrador
          </button>
          <button
            className={modalStyles.primary}
            disabled={check.blockers.length > 0 || check.missing.length > 0}
            onClick={() => save(false)}
            title={[...check.blockers, ...check.missing].join(" · ") || undefined}
          >
            {onCreated ? "Crear y agregar a la orden" : "Crear pieza"}
          </button>
        </>
      ),
    },
    done: {
      title: "Pieza creada",
      description: created && `${created.name} · ${created.sku}`,
      footer: (
        <>
          <button className={modalStyles.secondary} onClick={() => go(`/app/catalogo/${createdId}`)}>Ver ficha</button>
          {canBuy ? (
            <button className={modalStyles.primary} onClick={() => go(`/app/compras/nueva?add=${createdId}`)}>
              <ShoppingCart size={16} /> Crear orden de compra
            </button>
          ) : (
            <button className={modalStyles.primary} onClick={onClose}>Listo</button>
          )}
        </>
      ),
    },
  }[step];

  return (
    <Modal open={open} onClose={onClose} closeOnBackdrop={false} size={step === "form" ? "xl" : "lg"} title={steps.title} description={steps.description} footer={steps.footer}>
      {step === "search" && (
        <div className="space-y-4">
          <SearchInput value={q} onChange={setQ} placeholder="Ej.: BKR6E, bujía, aceite 5W-30" />
          {norm(q).length < 2 ? (
            <p className="text-sm text-muted-foreground">Escribe al menos 2 letras o números.</p>
          ) : matches.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              No hay ninguna pieza con «{q}» en el catálogo. Puedes crearla.
            </p>
          ) : (
            <div>
              <p className="mb-2 text-sm font-semibold">¿Es alguna de estas? Entonces no se crea de nuevo: se compra más.</p>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {matches.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                    <span className="min-w-40 flex-1">
                      <span className="block text-sm font-medium">{p.name} · {p.brand || "marca por identificar"}</span>
                      <span className="text-xs text-muted-foreground"><span className="code">{codeOf(p)}</span> · {physical(p)} en bodega · {p.sku}</span>
                    </span>
                    <button type="button" className={`${modalStyles.secondary} h-9 px-3`} onClick={() => go(`/app/catalogo/${p.id}`)}>Ver ficha</button>
                    {canBuy && (
                      <button type="button" className={`${modalStyles.primary} h-9 px-3`} onClick={() => go(`/app/compras/nueva?add=${p.id}`)}>
                        <ShoppingCart size={15} /> Comprar más
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {step === "form" && (
        <PartForm f={f} setF={setF} check={check} catalog={state.catalog} products={state.products} suppliers={state.suppliers} can={can} onNavigate={onClose} />
      )}

      {step === "done" && created && (
        <div className="space-y-3">
          <p className="flex items-start gap-2 text-sm">
            <CheckCircle2 size={18} className="shrink-0 text-emerald-700" aria-hidden="true" />
            <span>
              {created.status === "borrador" ? (
                <>
                  Quedó como <strong>borrador</strong> con 0 unidades. Complétala desde la ficha para activarla.
                </>
              ) : (
                <>
                  La pieza ya existe en el catálogo con <strong>0 unidades</strong>. {created.price > 0 ? `Se vende a ${money(created.price)} y su` : "Aún no tiene precio de venta: lo pone un Administrador. Su"} mínimo es {created.min}.
                </>
              )}
            </span>
          </p>
          <p className="text-sm text-muted-foreground">
            {canBuy
              ? "Para que entre a la bodega hay que comprarla: orden de compra → aprobación → recepción y ubicación."
              : "Para que entre a la bodega, un Administrador debe crear su orden de compra."}
          </p>
        </div>
      )}
    </Modal>
  );
}
