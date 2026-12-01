import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { useDemo } from "@/store/DemoStore";
import { useRole } from "@/lib/role";
import { money, fmtDate } from "@/lib/format";
import { Table, Td, Segmented, StatusPill, RuleNote } from "@/components/ui/kit";
import { CashToday, CashClosings } from "@/components/cash/CashDesk";
import { openSession } from "@/lib/cash";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";

export default function CashExpenses() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "caja";
  return (
    <div className="space-y-5">
      <Segmented
        value={tab}
        onChange={(v) => setParams({ tab: v }, { replace: true })}
        options={[
          { value: "caja", label: "Caja del día" },
          { value: "cierres", label: "Cierres" },
          { value: "gastos", label: "Gastos" },
        ]}
      />
      {tab === "caja" ? <CashToday /> : tab === "cierres" ? <CashClosings /> : <Expenses />}
    </div>
  );
}

function Expenses() {
  const { state, dispatch } = useDemo();
  const { user } = useRole();
  const cashOpen = !!openSession(state);
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState("");
  const list = state.expenses.filter((e) => !status || e.status === status);
  const count = (s) => state.expenses.filter((e) => e.status === s).length;

  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Segmented
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "Todos" },
            { value: "solicitado", label: "Por aprobar", count: count("solicitado") },
            { value: "aprobado", label: "Por pagar", count: count("aprobado") },
            { value: "pagado", label: "Pagados", count: count("pagado") },
          ]}
        />
        <button className={modalStyles.primary} onClick={() => setCreating(true)}>
          <Plus size={16} /> Solicitar gasto
        </button>
      </div>
      <RuleNote>Solicitud → aprobación de Administración → pago en efectivo desde la caja abierta. Aprobar no es pagar. Los gastos compartidos se reparten por porcentaje entre Taller y Repuestos.</RuleNote>

      <Table head={["Gasto", "Categoría", "Área", { label: "Monto", className: "text-right" }, { label: "Repuestos", className: "text-right" }, "Estado", ""]}>
        {list.map((e) => (
          <tr key={e.id}>
            <Td>
              <div className="font-medium">{e.concept}</div>
              <div className="text-xs text-muted-foreground">
                <span className="code">{e.id}</span> · {fmtDate(e.date)} · {e.requestedBy}
              </div>
            </Td>
            <Td className="text-muted-foreground">{e.category}</Td>
            <Td className="whitespace-nowrap">{e.area}{e.area === "Compartido" && <span className="text-muted-foreground"> · {e.share} %</span>}</Td>
            <Td className="text-right tabular-nums">{money(e.amount)}</Td>
            <Td className="text-right font-semibold tabular-nums">{money((e.amount * e.share) / 100)}</Td>
            <Td><StatusPill status={e.status} /></Td>
            <Td className="text-right">
              {e.status === "aprobado" && (
                <button
                  className={`${modalStyles.secondary} h-8 px-3`}
                  disabled={!cashOpen}
                  title={cashOpen ? "Se paga en efectivo desde la caja abierta" : "Abre la caja para pagar"}
                  onClick={() => dispatch({ type: "payExpense", id: e.id, by: user })}
                >
                  Pagar
                </button>
              )}
              {e.status === "solicitado" && (
                <Link to="/app/aprobaciones" className="text-sm font-semibold text-brand hover:underline">Aprobar</Link>
              )}
            </Td>
          </tr>
        ))}
      </Table>

      <NewExpense open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function NewExpense({ open, onClose }) {
  const { dispatch } = useDemo();
  const [f, setF] = useState({ concept: "", category: "Mantenimiento", area: "Repuestos", share: "100", amount: "" });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      title="Solicitar gasto"
      description="Adjunta el soporte (factura o cotización). Queda pendiente hasta que Administración lo apruebe."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={!f.concept || !f.amount}
            onClick={() => {
              dispatch({ type: "addExpense", expense: { concept: f.concept, category: f.category, area: f.area, share: f.area === "Repuestos" ? 100 : f.area === "Taller" ? 0 : +f.share, amount: +f.amount } });
              onClose();
            }}
          >
            Enviar a aprobación
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ModalField label="Concepto" className="sm:col-span-2">
          <input className={modalStyles.input} value={f.concept} onChange={set("concept")} />
        </ModalField>
        <ModalField label="Categoría">
          <select className={modalStyles.input} value={f.category} onChange={set("category")}>
            {["Mantenimiento", "Servicios", "Insumos", "Fletes", "Alquiler", "Planilla", "Otros"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </ModalField>
        <ModalField label="Monto (B/.)">
          <input className={modalStyles.input} inputMode="decimal" value={f.amount} onChange={set("amount")} />
        </ModalField>
        <ModalField label="Área">
          <select className={modalStyles.input} value={f.area} onChange={set("area")}>
            <option>Repuestos</option>
            <option>Taller</option>
            <option>Compartido</option>
          </select>
        </ModalField>
        {f.area === "Compartido" && (
          <ModalField label="% que corresponde a Repuestos" hint={`Taller: ${100 - (+f.share || 0)} %`}>
            <input className={modalStyles.input} inputMode="numeric" value={f.share} onChange={set("share")} />
          </ModalField>
        )}
        <ModalField label="Soporte" className="sm:col-span-2">
          <input type="file" className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-brand-muted file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand" />
        </ModalField>
      </div>
    </Modal>
  );
}

