import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Car, Users, RefreshCw, Wrench, Store, Download } from "lucide-react";
import { useDemo } from "@/store/DemoStore";
import { useRole } from "@/lib/role";
import { money, fmtDate } from "@/lib/format";
import { SearchInput, Segmented, EmptyState, RuleNote } from "@/components/ui/kit";
import Modal from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { kindLabel, phoneOf, missingOf, balanceOf, digits } from "@/lib/clients";

export default function Clients() {
  const { state, productById } = useDemo();
  const { can } = useRole();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [origin, setOrigin] = useState("");
  const [importing, setImporting] = useState(false);
  const pendingTaller = state.autoclientClients || [];

  const list = state.clients.filter((c) => {
    if (kind && (c.generic || c.kind !== kind)) return false;
    if (origin && c.origin !== origin) return false;
    if (q) {
      const hay = `${c.name} ${c.tradeName || ""} ${c.doc} ${(c.phones || []).join(" ")} ${(c.phones || []).map(digits).join(" ")} ${c.vehicles.join(" ")}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="Nombre, cédula/RUC, celular o placa" className="lg:w-80" />
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: "", label: "Todos", count: state.clients.length },
            { value: "natural", label: "Naturales" },
            { value: "comercial", label: "Comerciales" },
          ]}
        />
        <Segmented
          value={origin}
          onChange={setOrigin}
          options={[
            { value: "", label: "Todos los orígenes" },
            { value: "taller", label: "También del Taller", count: state.clients.filter((c) => c.origin === "taller").length },
            { value: "repuestos", label: "Solo repuestos", count: state.clients.filter((c) => c.origin !== "taller").length },
          ]}
        />
        <div className="flex flex-wrap gap-2 lg:ml-auto">
          <button className={modalStyles.secondary} onClick={() => setImporting(true)}>
            <Download size={16} /> Traer del Taller{pendingTaller.length > 0 && <span className="tabular-nums text-muted-foreground"> ({pendingTaller.length})</span>}
          </button>
          <Link to="/app/clientes/nuevo" className={modalStyles.primary}>
            <Plus size={16} /> Nuevo cliente
          </Link>
        </div>
      </div>

      <RuleNote>
        <RefreshCw size={14} className="mr-1.5 inline -mt-0.5" />
        Los clientes son del autorepuesto. Si alguien ya es cliente del Taller, sus datos se copian de AutoClient para no
        escribirlos de nuevo; desde ese momento la ficha es nuestra y se edita aquí.
      </RuleNote>

      {list.length === 0 ? (
        <EmptyState icon={Users} title="Sin clientes con ese filtro" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c, i) => {
            const missing = missingOf(c);
            const last = state.sales.filter((s) => s.clientId === c.id).map((s) => s.date).sort().pop();
            return (
              <Link key={c.id} to={`/app/clientes/${c.id}`} className="animate-enter lift min-w-0 rounded-2xl border border-border bg-card p-5 text-left shadow-sm" style={{ "--i": i }}>
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-muted font-display text-lg font-bold text-brand" aria-hidden="true">
                    {c.name.charAt(0)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-foreground">{c.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {kindLabel(c)}{phoneOf(c) && <> · {phoneOf(c)}</>}
                    </span>
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      <OriginTag c={c} />
                      {c.terms?.mode === "credito" && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-700">Crédito {c.terms.days} días</span>}
                      {missing.length > 0 && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">Falta {missing[0]}</span>}
                    </span>
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 text-sm">
                  <span className="text-muted-foreground">
                    <Car size={14} className="mr-1 inline -mt-0.5" aria-hidden="true" />
                    {c.vehicles.length} vehículo{c.vehicles.length !== 1 ? "s" : ""}
                  </span>
                  {can.balance && !c.generic ? (
                    <span className="font-semibold tabular-nums" title="Vendido en total, sin ITBMS">{money(balanceOf(state, c, productById).sales)}</span>
                  ) : (
                    <span className="text-xs text-muted-foreground">{last ? `Último documento ${fmtDate(last)}` : "Sin documentos"}</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <ImportClientsModal open={importing} onClose={() => setImporting(false)} />
    </div>
  );
}

// De dónde viene el cliente: del Taller (AutoClient) o solo del autorepuesto
function OriginTag({ c, className = "" }) {
  const taller = c.origin === "taller";
  const Icon = taller ? Wrench : Store;
  return (
    <span className={`inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${className} ${taller ? "bg-brand-muted text-brand" : "bg-muted text-foreground/80"}`}>
      <Icon size={12} aria-hidden="true" /> {taller ? "También del Taller" : "Solo repuestos"}
    </span>
  );
}

// Clientes que existen en AutoClient y aún no se han usado aquí
function ImportClientsModal({ open, onClose }) {
  const { state, dispatch } = useDemo();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const list = (state.autoclientClients || []).filter((c) => !q || `${c.name} ${c.phone} ${c.email} ${c.vehicles.join(" ")}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Traer clientes del Taller"
      description="Clientes de AutoClient que todavía no están aquí. Se copian nombre, celular, correo, dirección y vehículos; la cédula o el RUC y el tipo de cliente se completan aquí, porque AutoClient no los guarda."
      footer={<button className={modalStyles.secondary} onClick={onClose}>Cerrar</button>}
    >
      <div className="space-y-3">
        <SearchInput value={q} onChange={setQ} placeholder="Nombre, celular, correo o placa" />
        {list.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            {q ? "Nadie en AutoClient con esa búsqueda." : "Todos los clientes del Taller ya están aquí."}
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {list.map((c) => (
              <li key={c.acId} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{c.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    <span className="code">{c.acId}</span> · {c.phone} · {c.vehicles.length} vehículo{c.vehicles.length !== 1 ? "s" : ""}
                  </span>
                </span>
                <button className={`${modalStyles.secondary} h-9 px-3`} onClick={() => {
                    const id = `c${Math.max(0, ...state.clients.map((x) => parseInt(x.id.slice(1), 10) || 0)) + 1}`;
                    dispatch({ type: "importClient", acId: c.acId, id });
                    onClose();
                    navigate(`/app/clientes/${id}/editar`);
                  }}>
                  <Download size={15} /> Copiar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
