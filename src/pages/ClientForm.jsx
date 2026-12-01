// Alta y edición de un cliente, en página propia. Obligatorio: nombre y un
// celular (hasta 3). Lo demás es opcional y cambia según el tipo: persona
// natural o comercial (empresa). La condición de pago la fija Administración.
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronRight, Plus, X, Save, TriangleAlert, Building2, User, Lock } from "lucide-react";
import { useDemo } from "@/store/DemoStore";
import { useRole } from "@/lib/role";
import { Card, SectionTitle, EmptyState } from "@/components/ui/kit";
import { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import DecimalInput from "@/components/ui/DecimalInput";
import { KINDS, RECEIVERS, CHANNELS, PROVINCES, MAX_PHONES, isCell, fmtCell, digits, duplicatesOf } from "@/lib/clients";

const blank = {
  name: "",
  kind: "natural",
  phones: [""],
  email: "",
  docType: "cedula",
  doc: "",
  dv: "",
  tradeName: "",
  contact: { name: "", role: "" },
  receiver: "consumidor_final",
  address: { province: "", district: "", corregimiento: "", line: "" },
  channel: "whatsapp",
  optIn: false,
  terms: { mode: "contado", days: 30, limit: 0 },
  notes: "",
  vehicles: [],
};

const fromClient = (c) => ({
  ...blank,
  ...c,
  phones: c.phones?.length ? [...c.phones] : [""],
  docType: c.docType || (c.kind === "comercial" ? "ruc" : "cedula"),
  contact: { ...blank.contact, ...(c.contact || {}) },
  address: { ...blank.address, ...(c.address || {}) },
  terms: { ...blank.terms, ...(c.terms || {}) },
});

const emailOk = (s) => !s || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

export default function ClientForm() {
  const { id } = useParams();
  const { state, dispatch, clientById } = useDemo();
  const { can } = useRole();
  const navigate = useNavigate();
  const editing = id ? clientById[id] : null;
  const [f, setF] = useState(() => (editing ? fromClient(editing) : blank));
  const [tried, setTried] = useState(false);
  const [vehicle, setVehicle] = useState("");

  if (id && !editing) return <EmptyState title="Cliente no encontrado" action={<Link className={modalStyles.secondary} to="/app/clientes">Volver a Clientes</Link>} />;

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setIn = (group, k) => (e) => setF((x) => ({ ...x, [group]: { ...x[group], [k]: e.target.value } }));
  const comercial = f.kind === "comercial";

  const phones = f.phones.map((p) => p.trim()).filter(Boolean);
  const badPhones = phones.filter((p) => !isCell(p));
  const errors = {
    name: !f.name.trim() && "Escribe el nombre o la razón social.",
    phones: (!phones.length && "Hace falta al menos un celular.") || (badPhones.length > 0 && `Revisa ${badPhones.join(", ")}: un celular de Panamá tiene 8 dígitos y empieza con 6.`),
    email: !emailOk(f.email.trim()) && "El correo no parece válido.",
    dv: comercial && f.docType === "ruc" && f.dv && !/^\d{1,2}$/.test(f.dv.trim()) && "El DV son 1 o 2 dígitos.",
  };
  const valid = !Object.values(errors).some(Boolean);
  const dups = duplicatesOf(state.clients, { phones, doc: f.doc }, editing?.id);

  const setKind = (kind) =>
    setF((x) => ({
      ...x,
      kind,
      docType: kind === "comercial" ? "ruc" : x.docType === "ruc" ? "cedula" : x.docType,
      receiver: kind === "comercial" ? (x.receiver === "consumidor_final" ? "contribuyente" : x.receiver) : x.receiver === "contribuyente" ? "consumidor_final" : x.receiver,
    }));

  const save = () => {
    setTried(true);
    if (!valid) return;
    const data = {
      name: f.name.trim(),
      kind: f.kind,
      phones: phones.map(fmtCell),
      email: f.email.trim(),
      docType: f.doc.trim() ? f.docType : "",
      doc: f.doc.trim(),
      receiver: f.receiver,
      address: { ...f.address, line: f.address.line.trim() },
      channel: f.channel,
      optIn: f.optIn,
      notes: f.notes.trim(),
      vehicles: vehicle.trim() && !f.vehicles.includes(vehicle.trim()) ? [...f.vehicles, vehicle.trim()] : f.vehicles,
      ...(comercial ? { dv: f.dv.trim(), tradeName: f.tradeName.trim(), contact: { name: f.contact.name.trim(), role: f.contact.role.trim() } } : {}),
      // Solo Administración cambia la condición de pago
      ...(can.balance ? { terms: f.terms.mode === "credito" ? { mode: "credito", days: +f.terms.days || 30, limit: +f.terms.limit || 0 } : { mode: "contado" } } : {}),
    };
    if (editing) {
      dispatch({ type: "updateClient", id: editing.id, patch: data });
      navigate(`/app/clientes/${editing.id}`);
    } else {
      const newId = `c${Math.max(0, ...state.clients.map((c) => parseInt(c.id.slice(1), 10) || 0)) + 1}`;
      dispatch({ type: "addClient", client: { ...data, id: newId } });
      navigate(`/app/clientes/${newId}`);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <nav aria-label="Ruta" className="flex items-center gap-1 text-sm text-muted-foreground">
        <Link to="/app/clientes" className="hover:text-brand">Clientes</Link>
        <ChevronRight size={14} aria-hidden="true" />
        {editing ? (
          <>
            <Link to={`/app/clientes/${editing.id}`} className="truncate hover:text-brand">{editing.name}</Link>
            <ChevronRight size={14} aria-hidden="true" />
            <span className="text-foreground">Editar</span>
          </>
        ) : (
          <span className="text-foreground">Nuevo cliente</span>
        )}
      </nav>

      <div>
        {editing && <h2 className="text-2xl font-bold text-foreground sm:text-3xl">Editar {editing.name}</h2>}
        <p className={`${editing ? "mt-1 " : ""}text-sm text-muted-foreground`}>
          Solo el nombre y un celular son obligatorios. Lo demás se puede completar después.
          {!editing && " Si ya es cliente del Taller, búscalo en «Traer del Taller» para copiar sus datos."}
        </p>
      </div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="space-y-6"
      >
        {/* Obligatorio */}
        <Card className="p-5 sm:p-6">
          <SectionTitle title="Quién es" subtitle="Obligatorio" />
          <fieldset className="mt-4">
            <legend className={modalStyles.label}>Tipo de cliente</legend>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {Object.entries(KINDS).map(([k, v]) => {
                const Icon = k === "comercial" ? Building2 : User;
                return (
                  <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${f.kind === k ? "border-brand bg-brand-muted/50" : "border-border hover:bg-muted/50"}`}>
                    <input type="radio" name="kind" value={k} checked={f.kind === k} onChange={() => setKind(k)} className="mt-1 accent-[var(--brand)]" />
                    <span>
                      <span className="flex items-center gap-1.5 font-semibold"><Icon size={15} aria-hidden="true" /> {v.label}</span>
                      <span className="block text-xs text-muted-foreground">
                        {k === "comercial" ? "Empresa, taller o flota. Factura con RUC y DV." : "Persona que compra para su carro. Cédula opcional."}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-4">
            <Field label={comercial ? "Razón social" : "Nombre completo"} error={tried && errors.name}>
              <input className={modalStyles.input} value={f.name} onChange={set("name")} autoComplete="off" aria-invalid={!!(tried && errors.name)} placeholder={comercial ? "Ej.: Transportes Herrera, S.A." : "Ej.: Carlos Mendoza"} />
            </Field>
          </div>

          <fieldset className="mt-4">
            <legend className={modalStyles.label}>Celulares <span className="font-normal text-muted-foreground">· el primero es el principal (hasta {MAX_PHONES})</span></legend>
            <div className="mt-1.5 space-y-2">
              {f.phones.map((p, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    className={`${modalStyles.input} code`}
                    inputMode="tel"
                    aria-label={i === 0 ? "Celular principal" : `Celular ${i + 1}`}
                    aria-invalid={!!(tried && p.trim() && !isCell(p))}
                    value={p}
                    onChange={(e) => setF((x) => ({ ...x, phones: x.phones.map((y, j) => (j === i ? e.target.value : y)) }))}
                    onBlur={() => setF((x) => ({ ...x, phones: x.phones.map((y, j) => (j === i && isCell(y) ? fmtCell(y) : y)) }))}
                    placeholder="6000-0000"
                  />
                  {f.phones.length > 1 && (
                    <button
                      type="button"
                      className="grid size-10 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-destructive"
                      aria-label={`Quitar el celular ${i + 1}`}
                      onClick={() => setF((x) => ({ ...x, phones: x.phones.filter((_, j) => j !== i) }))}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {f.phones.length < MAX_PHONES && (
              <button type="button" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline" onClick={() => setF((x) => ({ ...x, phones: [...x.phones, ""] }))}>
                <Plus size={15} /> Agregar otro celular
              </button>
            )}
            {tried && errors.phones && <p role="alert" className="mt-1 text-xs text-destructive">{errors.phones}</p>}
          </fieldset>

          {dups.length > 0 && (
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-600/20">
              <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                Ya hay un cliente con ese celular o documento:{" "}
                {dups.map((d, i) => (
                  <span key={d.id}>
                    {i > 0 && ", "}
                    <Link to={`/app/clientes/${d.id}`} className="font-semibold underline">{d.name}</Link>
                  </span>
                ))}
                . Revisa que no sea la misma persona antes de guardar.
              </span>
            </p>
          )}
        </Card>

        {/* Contacto opcional */}
        <Card className="p-5 sm:p-6">
          <SectionTitle title="Contacto" subtitle="Opcional" />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Correo electrónico" hint="Para enviarle la factura electrónica" error={tried && errors.email}>
              <input className={modalStyles.input} type="email" inputMode="email" value={f.email} onChange={set("email")} placeholder="nombre@correo.com" aria-invalid={!!(tried && errors.email)} />
            </Field>
            <ModalField label="Cómo prefiere que lo contacten">
              <select className={modalStyles.input} value={f.channel} onChange={set("channel")}>
                {Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </ModalField>
            <label className="flex items-start gap-3 text-sm sm:col-span-2">
              <input type="checkbox" className="mt-0.5 size-4 accent-[var(--brand)]" checked={f.optIn} onChange={(e) => setF((x) => ({ ...x, optIn: e.target.checked }))} />
              <span>
                Acepta recibir avisos y promociones por {f.channel === "whatsapp" ? "WhatsApp" : CHANNELS[f.channel]?.toLowerCase()}
                <span className="block text-xs text-muted-foreground">Los avisos de sus propios pedidos se envían igual. Pregúntale antes de marcarlo.</span>
              </span>
            </label>
          </div>
        </Card>

        {/* Facturación */}
        <Card className="p-5 sm:p-6">
          <SectionTitle title="Facturación" subtitle={comercial ? "Para la factura electrónica como contribuyente: RUC, DV, razón social y dirección" : "Opcional. Un consumidor final puede facturarse solo con el nombre."} />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {comercial ? (
              <>
                <ModalField label="RUC">
                  <input className={`${modalStyles.input} code`} value={f.doc} onChange={set("doc")} placeholder="155612-1-2019" />
                </ModalField>
                <Field label="DV (dígito verificador)" error={tried && errors.dv}>
                  <input className={`${modalStyles.input} code`} inputMode="numeric" maxLength={2} value={f.dv} onChange={(e) => setF((x) => ({ ...x, dv: digits(e.target.value) }))} placeholder="45" />
                </Field>
                <ModalField label="Nombre comercial" hint="Si es distinto de la razón social">
                  <input className={modalStyles.input} value={f.tradeName} onChange={set("tradeName")} />
                </ModalField>
                <ModalField label="Factura como">
                  <select className={modalStyles.input} value={f.receiver} onChange={set("receiver")}>
                    {["contribuyente", "gobierno", "extranjero"].map((k) => <option key={k} value={k}>{RECEIVERS[k].label}</option>)}
                  </select>
                </ModalField>
                <ModalField label="Persona de contacto">
                  <input className={modalStyles.input} value={f.contact.name} onChange={setIn("contact", "name")} placeholder="Quién compra o autoriza" />
                </ModalField>
                <ModalField label="Cargo">
                  <input className={modalStyles.input} value={f.contact.role} onChange={setIn("contact", "role")} placeholder="Ej.: Compras, jefe de flota" />
                </ModalField>
              </>
            ) : (
              <>
                <ModalField label="Documento">
                  <select className={modalStyles.input} value={f.docType} onChange={set("docType")}>
                    <option value="cedula">Cédula</option>
                    <option value="pasaporte">Pasaporte (extranjero)</option>
                  </select>
                </ModalField>
                <ModalField label={f.docType === "pasaporte" ? "Número de pasaporte" : "Número de cédula"}>
                  <input className={`${modalStyles.input} code`} value={f.doc} onChange={set("doc")} placeholder={f.docType === "pasaporte" ? "" : "8-765-1243"} />
                </ModalField>
                <ModalField label="Factura como" hint={RECEIVERS[f.receiver]?.hint}>
                  <select className={modalStyles.input} value={f.receiver} onChange={set("receiver")}>
                    {["consumidor_final", "contribuyente", "extranjero"].map((k) => <option key={k} value={k}>{RECEIVERS[k].label}</option>)}
                  </select>
                </ModalField>
              </>
            )}
          </div>

          <fieldset className="mt-5">
            <legend className={modalStyles.label}>Dirección {comercial && <span className="font-normal text-muted-foreground">· la pide la factura de contribuyente</span>}</legend>
            <div className="mt-1.5 grid gap-3 sm:grid-cols-3">
              <select className={modalStyles.input} aria-label="Provincia" value={f.address.province} onChange={setIn("address", "province")}>
                <option value="">Provincia…</option>
                {PROVINCES.map((p) => <option key={p}>{p}</option>)}
              </select>
              <input className={modalStyles.input} aria-label="Distrito" placeholder="Distrito" value={f.address.district} onChange={setIn("address", "district")} />
              <input className={modalStyles.input} aria-label="Corregimiento" placeholder="Corregimiento" value={f.address.corregimiento} onChange={setIn("address", "corregimiento")} />
              <input className={`${modalStyles.input} sm:col-span-3`} aria-label="Calle, edificio o referencia" placeholder="Calle, edificio, local o referencia" value={f.address.line} onChange={setIn("address", "line")} />
            </div>
          </fieldset>
        </Card>

        {/* Condición de pago: Administración */}
        <Card className="p-5 sm:p-6">
          <SectionTitle
            title="Condición de pago"
            subtitle={can.balance ? "Contado por defecto. El crédito lo autoriza Administración." : "La define Administración"}
            action={!can.balance && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Lock size={12} aria-hidden="true" /> Solo lectura</span>}
          />
          {can.balance ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <ModalField label="Condición">
                <select className={modalStyles.input} value={f.terms.mode} onChange={setIn("terms", "mode")}>
                  <option value="contado">Contado</option>
                  <option value="credito">Crédito</option>
                </select>
              </ModalField>
              {f.terms.mode === "credito" && (
                <>
                  <ModalField label="Días de crédito">
                    <select className={modalStyles.input} value={f.terms.days} onChange={(e) => setF((x) => ({ ...x, terms: { ...x.terms, days: +e.target.value } }))}>
                      {[8, 15, 30, 45, 60].map((d) => <option key={d} value={d}>{d} días</option>)}
                    </select>
                  </ModalField>
                  <ModalField label="Límite de crédito">
                    <DecimalInput className={modalStyles.input} value={f.terms.limit} onChange={(n) => setF((x) => ({ ...x, terms: { ...x.terms, limit: n || 0 } }))} />
                  </ModalField>
                </>
              )}
            </div>
          ) : (
            <p className="mt-3 text-sm">{f.terms.mode === "credito" ? `Crédito a ${f.terms.days} días` : "Contado"}</p>
          )}
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionTitle title="Vehículos y notas" subtitle="Opcional" />
          {f.vehicles.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {f.vehicles.map((v) => (
                <li key={v} className="inline-flex items-center gap-1 rounded-full bg-muted py-1 pl-3 pr-1 text-sm">
                  {v}
                  <button type="button" className="grid size-6 place-items-center rounded-full hover:bg-background" aria-label={`Quitar ${v}`} onClick={() => setF((x) => ({ ...x, vehicles: x.vehicles.filter((y) => y !== v) }))}>
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 grid gap-4">
            <ModalField label="Agregar vehículo" hint="Marca modelo año · placa">
              <input className={modalStyles.input} value={vehicle} onChange={(e) => setVehicle(e.target.value)} placeholder="Toyota Hilux 2020 · AB1234" />
            </ModalField>
            <ModalField label="Notas" hint="Preferencias o indicaciones para atenderlo">
              <textarea className={modalStyles.textarea} rows={3} value={f.notes} onChange={set("notes")} />
            </ModalField>
          </div>
        </Card>

        <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
          {tried && !valid && <p role="alert" className="mr-auto text-sm text-destructive">Revisa los campos marcados.</p>}
          <Link to={editing ? `/app/clientes/${editing.id}` : "/app/clientes"} className={modalStyles.secondary}>Cancelar</Link>
          <button type="submit" className={modalStyles.primary}>
            <Save size={16} /> {editing ? "Guardar cambios" : "Guardar cliente"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, hint, error, children }) {
  return (
    <label className="block">
      <span className={modalStyles.label}>{label}</span>
      <div className="mt-1.5">{children}</div>
      {error ? <p role="alert" className="mt-1 text-xs text-destructive">{error}</p> : hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </label>
  );
}
