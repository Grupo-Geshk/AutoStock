// Mi perfil. Cada usuario ve sus datos, lo que puede hacer y cierra su sesión. El
// Administrador también edita los datos del negocio y de facturación, los
// nombres de las zonas y estanterías, y los usuarios. Todo se aplica al instante.
import { useMemo, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { Building2, Receipt, Warehouse, Users, UserRound, Plus, RotateCcw, Check, Lock, LogOut, X, KeyRound, FlaskConical, History as HistoryIcon } from "lucide-react";
import { useDemo, locationsOf, shelfOf, defaultLocationLabel } from "@/store/DemoStore";
import { Card, Segmented, Pill, RuleNote, ZONES, SearchInput } from "@/components/ui/kit";
import Modal, { ModalField } from "@/components/ui/Modal";
import { modalStyles } from "@/components/ui/modalStyles";
import { useRole, ROLES, ROLE_ORDER } from "@/lib/role";
import { API_MODE } from "@/lib/api";
import { money, fmtDateTime } from "@/lib/format";

const TABS = [
  { value: "perfil", label: "Mis datos", icon: UserRound },
  { value: "taller", label: "Taller", icon: Building2, admin: true },
  { value: "facturacion", label: "Facturación", icon: Receipt, admin: true },
  { value: "bodegas", label: "Bodegas y estanterías", icon: Warehouse, admin: true },
  { value: "usuarios", label: "Usuarios", icon: Users, admin: true },
];

export default function Profile() {
  const { can } = useRole();
  const isAdmin = can.users;
  const [params, setParams] = useSearchParams();
  // Con servidor, por ahora solo "Mis datos": las demás pestañas aún no están conectadas
  const tabs = TABS.filter((t) => (!t.admin || isAdmin) && (!API_MODE || t.value === "perfil"));
  const tab = tabs.find((t) => t.value === params.get("tab"))?.value ?? "perfil";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Segmented value={tab} onChange={(v) => setParams(v === "perfil" ? {} : { tab: v }, { replace: true })} options={tabs.map((t) => ({ value: t.value, label: t.label }))} />
        {isAdmin && tab !== "perfil" && (
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Check size={14} className="text-emerald-600" aria-hidden="true" /> Los cambios se guardan solos y se ven al instante en toda la app
          </p>
        )}
      </div>
      {tab === "perfil" && <MyData isAdmin={isAdmin} />}
      {tab === "taller" && <ShopData />}
      {tab === "facturacion" && <Billing />}
      {tab === "bodegas" && <Places />}
      {tab === "usuarios" && <UsersList />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Campos que guardan al escribir
// ---------------------------------------------------------------------------
function Field({ section, k, label, hint, placeholder, className = "", type = "text", mono, options }) {
  const { state, dispatch } = useDemo();
  const value = state.settings[section][k];
  const set = (v) => dispatch({ type: "settings/set", section, key: k, value: type === "number" ? (v === "" ? "" : +v) : v });
  return (
    <ModalField label={label} hint={hint} className={className}>
      {options ? (
        <select className={modalStyles.input} value={value} onChange={(e) => set(e.target.value)}>
          {options.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      ) : (
        <input type={type} className={`${modalStyles.input} ${mono ? "code" : ""}`} value={value ?? ""} placeholder={placeholder} onChange={(e) => set(e.target.value)} />
      )}
    </ModalField>
  );
}

function Panel({ icon: Icon, title, text, children, aside }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {Icon && (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-muted text-brand">
              <Icon size={18} aria-hidden="true" />
            </span>
          )}
          <div>
            <h2 className="font-sans text-base font-semibold text-foreground">{title}</h2>
            {text && <p className="text-sm text-muted-foreground">{text}</p>}
          </div>
        </div>
        {aside}
      </div>
      <div className="mt-5">{children}</div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Mis datos
// ---------------------------------------------------------------------------
function MyData({ isAdmin }) {
  const { state, dispatch } = useDemo();
  const { user, me, label, does, allows: allowed, denies: cannot, logout } = useRole();
  const navigate = useNavigate();
  const [resetting, setResetting] = useState(false);
  const users = state.settings.users;
  const edit = (k, v) => dispatch({ type: "settings/users", users: users.map((u) => (u.id === me.id ? { ...u, [k]: v } : u)) });

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="p-5 sm:p-6 lg:row-span-2">
        <div className="flex items-center gap-4">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-brand text-2xl font-bold text-brand-foreground">{user.charAt(0)}</span>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold text-foreground">{user}</p>
            <p className="text-sm text-muted-foreground">
              {label}
              {me.title && ` · ${me.title}`}
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{does}</p>
        <h3 className="mt-5 text-xs font-semibold text-muted-foreground">Puedes</h3>
        <ul className="mt-2 space-y-1.5 text-sm">
          {allowed.map((p) => (
            <li key={p} className="flex items-start gap-2">
              <Check size={15} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" /> {p}
            </li>
          ))}
        </ul>
        {cannot.length > 0 && (
          <>
            <h3 className="mt-5 text-xs font-semibold text-muted-foreground">No puedes</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
              {cannot.map((p) => (
                <li key={p} className="flex items-start gap-2">
                  <X size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> {p}
                </li>
              ))}
            </ul>
          </>
        )}
        {!isAdmin && <p className="mt-5 text-xs text-muted-foreground">Tu rol lo asigna un Administrador.</p>}
      </Card>

      <Panel icon={UserRound} title="Contacto" text="Así te encuentran tus compañeros y te llegan los avisos.">
        <div className="grid gap-4">
          <ModalField label="Correo" hint={API_MODE ? "Es tu usuario para entrar. Lo cambia un Administrador." : "Es tu usuario para entrar."}>
            <input className={modalStyles.input} value={me.email ?? ""} readOnly={API_MODE} onChange={(e) => edit("email", e.target.value)} />
          </ModalField>
          {!API_MODE && (
            <ModalField label="Teléfono">
              <input className={modalStyles.input} value={me.phone} onChange={(e) => edit("phone", e.target.value)} />
            </ModalField>
          )}
        </div>
      </Panel>

      <Panel icon={KeyRound} title="Sesión" text="Tu contraseña y la salida del sistema.">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            ¿Olvidaste tu contraseña? Pídele a un Administrador que te la restablezca: te llega un enlace al correo para crear una nueva.
          </p>
          <button
            type="button"
            className={`${modalStyles.secondary} w-full sm:w-auto`}
            onClick={() => {
              logout();
              navigate("/");
            }}
          >
            <LogOut size={16} /> Cerrar sesión
          </button>
        </div>
      </Panel>

      {!API_MODE && (
      <Card className="p-5 sm:p-6 lg:col-span-2">
        <div className="flex flex-wrap items-center gap-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-signal/25 text-signal-foreground">
            <FlaskConical size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-sans text-base font-semibold text-foreground">Demo</h2>
            <p className="text-sm text-muted-foreground">Vuelve a los datos de ejemplo. Se borra lo que hiciste en este navegador; la configuración del taller se queda.</p>
          </div>
          <button type="button" className={modalStyles.secondary} onClick={() => setResetting(true)}>
            <RotateCcw size={16} /> Reiniciar demo
          </button>
        </div>
      </Card>
      )}

      <Modal
        open={resetting}
        onClose={() => setResetting(false)}
        title="¿Reiniciar la demo?"
        description="Se borran las ventas, compras, movimientos y demás cambios hechos en este navegador."
        footer={
          <>
            <button className={modalStyles.secondary} onClick={() => setResetting(false)}>Cancelar</button>
            <button
              className={modalStyles.danger}
              onClick={() => {
                dispatch({ type: "reset" });
                setResetting(false);
                navigate("/app/inicio");
              }}
            >
              Reiniciar
            </button>
          </>
        }
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Taller
// ---------------------------------------------------------------------------
function ShopData() {
  const { state, dispatch } = useDemo();
  const [confirm, setConfirm] = useState(false);
  const active = state.settings.users.filter((u) => u.active).length;
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Panel icon={Building2} title="Datos del negocio" text="Aparecen en el menú, en el inicio de sesión, en cotizaciones y en facturas.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field section="shop" k="tradeName" label="Nombre comercial" className="sm:col-span-2" />
            <Field section="shop" k="shortName" label="Nombre corto" hint="El que se ve junto a tu rol en el menú." />
            <Field section="shop" k="activity" label="Actividad" placeholder="Repuestos · Taller" />
            <Field section="shop" k="phone" label="Teléfono" />
            <Field section="shop" k="whatsapp" label="WhatsApp" hint="Desde aquí se envían las facturas a los clientes." />
            <Field section="shop" k="email" label="Correo" className="sm:col-span-2" />
            <Field section="shop" k="address" label="Dirección" className="sm:col-span-2" />
            <Field section="shop" k="district" label="Distrito" />
            <Field section="shop" k="province" label="Provincia" />
            <Field section="shop" k="hours" label="Horario" className="sm:col-span-2" />
          </div>
        </Panel>
      </div>
      <div className="space-y-5">
        <Panel title="Plan de Auto Stock" text="Lo que incluye tu suscripción (ilustrativo).">
          <dl className="space-y-2 text-sm">
            {[
              ["Plan", "Taller + Repuestos"],
              ["Usuarios activos", `${active} de 15`],
              ["Sucursales", "1"],
              ["Próximo cobro", `${money(89)} · día 1 del mes`],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Reiniciar la demo no borra esta configuración. Para volver a los nombres y datos originales:</p>
          <button className={`${modalStyles.secondary} mt-3`} onClick={() => setConfirm(true)}>
            <RotateCcw size={16} /> Restaurar valores originales
          </button>
        </Card>
      </div>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="¿Restaurar la configuración original?"
        description="Vuelven los nombres del taller, de las zonas y estanterías, los datos de facturación y la lista de usuarios de la demo."
        footer={
          <>
            <button className={modalStyles.secondary} onClick={() => setConfirm(false)}>Cancelar</button>
            <button
              className={modalStyles.danger}
              onClick={() => {
                dispatch({ type: "settings/reset" });
                setConfirm(false);
              }}
            >
              Restaurar
            </button>
          </>
        }
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Facturación
// ---------------------------------------------------------------------------
function Billing() {
  const { state } = useDemo();
  const { shop, billing } = state.settings;
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Panel icon={Receipt} title="Datos fiscales" text="Con estos datos se emite la factura electrónica (DGI).">
          <div className="grid gap-4 sm:grid-cols-6">
            <Field section="shop" k="legalName" label="Razón social" className="sm:col-span-6" />
            <Field section="billing" k="ruc" label="RUC" placeholder="Ej.: 155612345-2-2019" mono className="sm:col-span-3" />
            <Field section="billing" k="dv" label="DV" placeholder="Ej.: 45" mono className="sm:col-span-1" />
            <Field section="billing" k="taxpayer" label="Contribuyente" options={[["juridica", "Persona jurídica"], ["natural", "Persona natural"]]} className="sm:col-span-2" />
            <Field section="billing" k="pac" label="Proveedor de facturación (PAC)" placeholder="Nombre del PAC autorizado" className="sm:col-span-4" />
            <Field section="billing" k="itbms" label="ITBMS (%)" type="number" className="sm:col-span-2" />
          </div>
        </Panel>
        <Panel icon={Receipt} title="Numeración y documentos" text="Cómo se numeran las facturas y qué dicen las cotizaciones.">
          <div className="grid gap-4 sm:grid-cols-4">
            <Field section="billing" k="branch" label="Sucursal" mono />
            <Field section="billing" k="point" label="Punto de facturación" mono />
            <Field section="billing" k="invoiceSeries" label="Serie" mono />
            <Field section="billing" k="nextInvoice" label="Próximo número" type="number" mono />
            <Field section="billing" k="paymentTerms" label="Condición de pago" options={[["Contado", "Contado"], ["Crédito 15 días", "Crédito 15 días"], ["Crédito 30 días", "Crédito 30 días"]]} className="sm:col-span-2" />
            <Field section="billing" k="quoteDays" label="Validez de cotizaciones (días)" type="number" className="sm:col-span-2" />
            <Field section="billing" k="footer" label="Pie de factura" className="sm:col-span-4" />
          </div>
          {!billing.ruc && <RuleNote tone="amber" className="mt-4">Falta el RUC: la factura muestra "por confirmar con el contador" hasta que se llene.</RuleNote>}
        </Panel>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold text-muted-foreground">Así se ve el encabezado de la factura</p>
        <Card className="space-y-3 p-5">
          <div className="flex items-start gap-3">
            <img src="/favicon.svg" alt="" className="h-10 w-10 rounded-xl" />
            <div className="min-w-0">
              <p className="font-display font-bold leading-tight">{shop.tradeName || "Nombre comercial"}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {shop.legalName}
                <br />
                {billing.ruc ? `RUC ${billing.ruc}${billing.dv ? ` DV ${billing.dv}` : ""}` : "RUC: por confirmar con el contador"}
                <br />
                {[shop.address, shop.district].filter(Boolean).join(", ")}
              </p>
            </div>
          </div>
          <div className="flex justify-between border-t border-border pt-3 text-sm">
            <span className="text-muted-foreground">Factura</span>
            <span className="code font-semibold">
              {billing.invoiceSeries}-{billing.branch}-{billing.point}-{String(billing.nextInvoice || 1).padStart(8, "0")}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">ITBMS {billing.itbms}% · {billing.paymentTerms}</p>
          <p className="border-t border-border pt-3 text-center text-xs text-muted-foreground">{billing.footer}</p>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bodegas (zonas) y estanterías
// ---------------------------------------------------------------------------
function Places() {
  const { state, dispatch } = useDemo();
  const { zones, shelves: named } = state.settings;
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);

  // Estanterías que existen: las que tienen piezas más las que se crearon aquí
  const shelves = useMemo(() => {
    const map = {};
    for (const p of state.products)
      for (const l of locationsOf(p)) {
        const s = (map[shelfOf(l.code)] ??= { code: shelfOf(l.code), zone: l.zone, pieces: 0, units: 0, sample: l.code });
        s.pieces++;
        s.units += l.qty;
      }
    for (const code of Object.keys(named)) map[code] ??= { code, zone: code[0], pieces: 0, units: 0, sample: `${code}-1` };
    return Object.values(map).sort((a, b) => a.code.localeCompare(b.code));
  }, [state.products, named]);

  const zoneStats = (z) => state.products.reduce((a, p) => a + (p.stock[z] || 0), 0);

  return (
    <div className="space-y-5">
      <Panel icon={Warehouse} title="Bodegas (zonas)" text="Cambia cómo se llaman. Las reglas de cada zona no cambian: lo de Cuarentena nunca se vende.">
        <div className="grid gap-4 md:grid-cols-3">
          {Object.keys(ZONES).map((z) => (
            <div key={z} className="rounded-xl border border-border p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <span className={`h-2 w-2 rounded-full ${ZONES[z].dot}`} aria-hidden="true" />
                  <span className="code">Zona {z}</span>
                </span>
                <span className="text-xs text-muted-foreground">{zoneStats(z)} u.</span>
              </div>
              <div className="space-y-3">
                <ModalField label="Nombre">
                  <input className={modalStyles.input} value={zones[z].name} onChange={(e) => dispatch({ type: "settings/zone", zone: z, key: "name", value: e.target.value })} />
                </ModalField>
                <ModalField label="Para qué es">
                  <input className={modalStyles.input} value={zones[z].hint} onChange={(e) => dispatch({ type: "settings/zone", zone: z, key: "hint", value: e.target.value })} />
                </ModalField>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel
        icon={Warehouse}
        title="Estanterías"
        text="Ponle nombre a cada estante. El nombre aparece junto al código (A-01-2) en la ficha, en Bodega y en los conteos."
        aside={
          <div className="flex flex-wrap gap-2">
            <SearchInput value={q} onChange={setQ} placeholder="Código o nombre" className="w-full sm:w-56" />
            <button className={modalStyles.primary} onClick={() => setAdding(true)}>
              <Plus size={16} /> Agregar estante
            </button>
          </div>
        }
      >
        {Object.keys(ZONES).map((z) => {
          const list = shelves.filter((s) => s.zone === z && (!q || `${s.code} ${named[s.code] ?? defaultLocationLabel(s.sample)}`.toLowerCase().includes(q.toLowerCase())));
          if (!list.length) return null;
          return (
            <section key={z} className="mb-5 last:mb-0" aria-label={ZONES[z].name}>
              <h3 className={`mb-2 flex items-center gap-2 text-sm font-semibold ${ZONES[z].text}`}>
                <span className={`h-2 w-2 rounded-full ${ZONES[z].dot}`} aria-hidden="true" /> {ZONES[z].name}
              </h3>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {list.map((s) => (
                  <li key={s.code} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                    <span className="code w-14 shrink-0 font-semibold">{s.code}</span>
                    <input
                      aria-label={`Nombre del estante ${s.code}`}
                      className={`${modalStyles.input} h-9 min-w-48 flex-1`}
                      value={named[s.code] ?? ""}
                      placeholder={defaultLocationLabel(s.sample)}
                      onChange={(e) => dispatch({ type: "settings/shelf", shelf: s.code, value: e.target.value })}
                    />
                    <span className="w-36 text-right text-xs text-muted-foreground tabular-nums">
                      {s.pieces ? `${s.pieces} ${s.pieces === 1 ? "pieza" : "piezas"} · ${s.units} u.` : "Vacío"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <p className="text-xs text-muted-foreground">Si dejas un nombre vacío, se usa el de siempre (el texto gris).</p>
      </Panel>

      <NewShelf open={adding} onClose={() => setAdding(false)} exists={(c) => shelves.some((s) => s.code === c)} />
    </div>
  );
}

function NewShelf({ open, onClose, exists }) {
  const { dispatch } = useDemo();
  const [zone, setZone] = useState("A");
  const [num, setNum] = useState("");
  const [name, setName] = useState("");
  const code = `${zone}-${String(num).padStart(2, "0")}`;
  const valid = /^\d{1,2}$/.test(num) && +num > 0 && name.trim().length >= 2 && !exists(code);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Agregar estante"
      description="Queda listo para ubicar piezas en él (por ejemplo, al recibir una compra)."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={!valid}
            onClick={() => {
              dispatch({ type: "settings/shelf", shelf: code, value: name.trim() });
              setNum("");
              setName("");
              onClose();
            }}
          >
            Agregar {num && code}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ModalField label="Zona">
          <select className={modalStyles.input} value={zone} onChange={(e) => setZone(e.target.value)}>
            {Object.entries(ZONES).map(([k, z]) => (
              <option key={k} value={k}>{z.name}</option>
            ))}
          </select>
        </ModalField>
        <ModalField label="Número de estante" hint={num && exists(code) ? `${code} ya existe.` : "Ej.: 12 → A-12"}>
          <input inputMode="numeric" className={`${modalStyles.input} code`} value={num} onChange={(e) => setNum(e.target.value.replace(/\D/g, "").slice(0, 2))} />
        </ModalField>
        <ModalField label="Nombre" className="sm:col-span-2">
          <input className={modalStyles.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej.: Lubricantes, Bodega del fondo" />
        </ModalField>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Usuarios del taller
// ---------------------------------------------------------------------------
const seen = (d) => (d === 0 ? "Hoy" : d === 1 ? "Ayer" : `Hace ${d} días`);

function UsersList() {
  const { state, dispatch } = useDemo();
  const { user: me } = useRole();
  const users = state.settings.users;
  const [adding, setAdding] = useState(false);
  const [resetFor, setResetFor] = useState(null);
  const [q, setQ] = useState("");
  const set = (id, patch) => dispatch({ type: "users/update", id, patch, by: me });
  const list = users.filter((u) => !q || `${u.name} ${u.email} ${ROLES[u.role]?.label}`.toLowerCase().includes(q.toLowerCase()));
  const active = users.filter((u) => u.active).length;

  return (
    <Panel
      icon={Users}
      title="Usuarios del taller"
      text={`${active} activos de ${users.length}. Tres roles: Administrador, Secretaria y Mecánico. Los permisos vienen del rol.`}
      aside={
        <div className="flex flex-wrap gap-2">
          <SearchInput value={q} onChange={setQ} placeholder="Nombre, correo o rol" className="w-full sm:w-56" />
          <button className={modalStyles.primary} onClick={() => setAdding(true)}>
            <Plus size={16} /> Agregar usuario
          </button>
        </div>
      }
    >
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[760px] text-sm">
          <caption className="sr-only">Usuarios del taller</caption>
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
              <th className="px-4 py-2.5 font-semibold">Usuario</th>
              <th className="px-4 py-2.5 font-semibold">Rol</th>
              <th className="px-4 py-2.5 font-semibold">Teléfono</th>
              <th className="px-4 py-2.5 font-semibold">Último acceso</th>
              <th className="px-4 py-2.5 font-semibold">Estado</th>
              <th className="px-4 py-2.5 font-semibold"><span className="sr-only">Contraseña</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {list.map((u) => {
              const isMe = u.name === me;
              return (
                <tr key={u.id} className={u.active ? "" : "bg-muted/40"}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-muted text-xs font-bold text-brand">{u.name.charAt(0)}</span>
                      <span className="min-w-0">
                        <span className="block font-medium">
                          {u.name}
                          {isMe && <span className="ml-2 text-xs font-normal text-muted-foreground">(tú)</span>}
                          {u.title && <span className="ml-2 text-xs font-normal text-muted-foreground">· {u.title}</span>}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Rol de ${u.name}`}
                      disabled={isMe}
                      title={isMe ? "No puedes cambiar tu propio rol" : ROLES[u.role]?.does}
                      className={`${modalStyles.input.replace("w-full ", "")} h-9 w-44`}
                      value={u.role}
                      onChange={(e) => set(u.id, { role: e.target.value })}
                    >
                      {ROLE_ORDER.map((k) => (
                        <option key={k} value={k}>{ROLES[k].label}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{u.phone || "—"}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{u.lastSeen == null ? "Nunca" : seen(u.lastSeen)}</td>
                  <td className="px-4 py-3">
                    {isMe ? (
                      <Pill tone="green">Activo</Pill>
                    ) : (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={u.active}
                        aria-label={`${u.active ? "Desactivar" : "Activar"} a ${u.name}`}
                        onClick={() => set(u.id, { active: !u.active })}
                        className="inline-flex items-center gap-2 text-xs font-semibold"
                      >
                        <span className={`relative h-5 w-9 rounded-full transition-colors ${u.active ? "bg-emerald-500" : "bg-muted-foreground/30"}`}>
                          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${u.active ? "translate-x-4" : "translate-x-0.5"}`} />
                        </span>
                        {u.active ? "Activo" : "Inactivo"}
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {u.active && (
                      <button type="button" className={`${modalStyles.secondary} h-9 px-3 whitespace-nowrap`} onClick={() => setResetFor(u)}>
                        <KeyRound size={15} /> Restablecer contraseña
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <Lock size={12} aria-hidden="true" /> Un usuario inactivo no puede entrar, pero su historial se conserva.
      </p>
      <NewUser open={adding} onClose={() => setAdding(false)} />
      <ResetPassword user={resetFor} by={me} onClose={() => setResetFor(null)} />
      <AccessLog />
    </Panel>
  );
}

export function NewUser({ open, onClose, by }) {
  const { dispatch } = useDemo();
  const { user: me } = useRole();
  const [f, setF] = useState({ name: "", email: "", phone: "", role: "secretaria" });
  const valid = f.name.trim().length >= 3 && /.+@.+\..+/.test(f.email);
  const close = () => {
    setF({ name: "", email: "", phone: "", role: "secretaria" });
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      closeOnBackdrop={false}
      title="Agregar usuario"
      description="Le llega una invitación al correo para crear su contraseña (en la demo no se envía nada)."
      footer={
        <>
          <button className={modalStyles.secondary} onClick={close}>Cancelar</button>
          <button
            className={modalStyles.primary}
            disabled={!valid}
            onClick={() => {
              dispatch({ type: "users/create", user: { ...f, name: f.name.trim(), email: f.email.trim() }, by: by || me });
              close();
            }}
          >
            Invitar
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ModalField label="Nombre" className="sm:col-span-2">
          <input className={modalStyles.input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </ModalField>
        <ModalField label="Correo">
          <input type="email" className={modalStyles.input} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </ModalField>
        <ModalField label="Teléfono">
          <input className={modalStyles.input} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </ModalField>
        <RolePicker value={f.role} onChange={(role) => setF({ ...f, role })} />
      </div>
    </Modal>
  );
}

// Los tres roles como opciones grandes, con lo que hace cada uno
export function RolePicker({ value, onChange }) {
  return (
    <fieldset className="sm:col-span-2">
      <legend className={modalStyles.label}>Rol</legend>
      <div className="mt-1.5 grid gap-2">
        {ROLE_ORDER.map((k) => (
          <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors ${value === k ? "border-brand bg-brand-muted/60" : "border-border hover:bg-muted/50"}`}>
            <input type="radio" name="rol" value={k} checked={value === k} onChange={() => onChange(k)} className="mt-1 accent-brand" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">{ROLES[k].label}</span>
              <span className="block text-xs text-muted-foreground">{ROLES[k].does}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ResetPassword({ user, by, onClose }) {
  const { dispatch } = useDemo();
  return (
    <Modal
      open={!!user}
      onClose={onClose}
      title={`Restablecer la contraseña de ${user?.name ?? ""}`}
      description={`Le llega un enlace a ${user?.email ?? ""} para crear una contraseña nueva. Nadie más la ve y la anterior deja de servir.`}
      footer={
        <>
          <button className={modalStyles.secondary} onClick={onClose}>Cancelar</button>
          <button
            className={modalStyles.primary}
            onClick={() => {
              dispatch({ type: "users/resetPassword", id: user.id, by });
              onClose();
            }}
          >
            <KeyRound size={16} /> Enviar enlace
          </button>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">Queda registrado en el historial a nombre de {by}. En la demo no se envía ningún correo.</p>
    </Modal>
  );
}

// Últimos cambios de usuarios (del Administrador o de Soporte)
export function AccessLog({ limit = 5, linkHistory = true }) {
  const { state } = useDemo();
  const log = (state.accessLog || []).slice(0, limit);
  if (!log.length) return null;
  return (
    <section aria-labelledby="registro-usuarios" className="mt-6">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h3 id="registro-usuarios" className="text-sm font-semibold">Últimos cambios de usuarios</h3>
        {linkHistory && (
          <Link to="/app/historial?area=Usuarios" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand underline-offset-4 hover:underline">
            <HistoryIcon size={14} aria-hidden="true" /> Ver todo en Historial
          </Link>
        )}
      </div>
      <ol className="divide-y divide-border rounded-xl border border-border text-sm">
        {log.map((a) => (
          <li key={a.id} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:items-baseline sm:gap-3">
            <span className="min-w-0 flex-1">
              <span className="font-medium">{a.userName}</span> <span className="text-muted-foreground">· {a.detail}</span>
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {a.by} · {fmtDateTime(a.at)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
