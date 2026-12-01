// Completar o corregir una ficha existente (sobre todo los borradores). Usa el
// mismo formulario que el alta. Los vehículos nuevos entran pendientes; los
// códigos nuevos, por verificar. El precio de una ficha activa no se cambia
// aquí: eso pasa por el límite y la aprobación de siempre.
import { useEffect, useMemo, useState } from "react";
import { FilePen } from "lucide-react";
import { useDemo } from "@/store/DemoStore";
import Modal from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { useRole } from "@/lib/role";
import PartForm, { checkPart, partFromProduct, toProduct } from "./PartForm";

export default function PartEditModal({ open, onClose, p }) {
  const { state, dispatch } = useDemo();
  const { can, user } = useRole();
  const [f, setF] = useState(() => partFromProduct(p));
  useEffect(() => {
    if (open) setF(partFromProduct(p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // En una ficha activa el precio solo cambia con autorización: aquí no se toca
  const lockedPrice = p.status === "activo" && p.price > 0;
  const formCan = useMemo(() => ({ ...can, price: can.price && !lockedPrice, costs: can.costs && !lockedPrice }), [can, lockedPrice]);
  const check = useMemo(() => checkPart(f, { catalog: state.catalog, products: state.products, editingId: p.id, can: formCan }), [f, state.catalog, state.products, p.id, formCan]);

  const save = (draft) => {
    const { newCompat, ...data } = toProduct(f, { catalog: state.catalog, by: user, draft });
    if (!formCan.costs) delete data.cost;
    if (!formCan.price) delete data.price;
    dispatch({ type: "updateProduct", id: p.id, by: user, patch: { ...data, compat: [...p.compat, ...newCompat] } });
    onClose();
  };

  const wasDraft = p.status === "borrador";
  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      size="xl"
      title={wasDraft ? "Completar ficha" : "Editar ficha"}
      description={`${p.sku} · ${p.category} › ${p.subcategory}${lockedPrice ? " · El precio de una ficha activa se cambia con autorización, no aquí." : ""}`}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          {wasDraft && (
            <button className={modalStyles.secondary} disabled={check.blockers.length > 0} onClick={() => save(true)}>
              <FilePen size={16} /> Seguir como borrador
            </button>
          )}
          <button
            className={modalStyles.primary}
            disabled={check.blockers.length > 0 || check.missing.length > 0}
            onClick={() => save(false)}
            title={[...check.blockers, ...check.missing].join(" · ") || undefined}
          >
            {wasDraft ? "Guardar y activar" : "Guardar cambios"}
          </button>
        </>
      }
    >
      <PartForm f={f} setF={setF} check={check} catalog={state.catalog} products={state.products} suppliers={state.suppliers} can={formCan} editing onNavigate={onClose} />
    </Modal>
  );
}
