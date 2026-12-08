// Panel de control del superadmin (desarrollador): da de alta autorepuestos, crea sus usuarios con
// la contraseña que él elige, cambia roles y contraseñas y suspende locales. Usa su propia cuenta,
// separada de las de los negocios. Cada acción queda en el historial del local a nombre de Soporte.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  LifeBuoy, LogOut, Plus, KeyRound, ShieldCheck, ArrowRight, ArrowLeft, CircleAlert, Store, Users, Copy, Check, Pause, Play, Pencil, RefreshCw, Eye, EyeOff, Wand2, Trash2,
} from "lucide-react";
import Modal, { ModalField } from "@/components/ui/Modal";
import { Card, SearchInput } from "@/components/ui/kit";
import { modalStyles } from "@/components/ui/modalStyles";
import { ROLES, ROLE_ORDER } from "@/lib/role";
import { api, refreshSession, supportLogin, verifyCode, logout as apiLogout } from "@/lib/api";
import { fmtDate } from "@/lib/format";

const APP_URL = typeof window !== "undefined" ? window.location.origin : "";
const MIN = 10;

// Contraseña legible para dar por WhatsApp: sin letras que se confunden (l, 1, O, 0)
function newPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyz";
  const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ";
  const num = "23456789";
  const pick = (s, n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => s[x % s.length]).join("");
  return `${pick(ABC, 1)}${pick(abc, 4)}-${pick(num, 4)}-${pick(abc, 3)}`;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const ago = (d) => {
  if (!d) return "Sin actividad";
  const days = Math.floor((Date.now() - new Date(d)) / 864e5);
  return days <= 0 ? "Hoy" : days === 1 ? "Ayer" : `Hace ${days} días`;
};

export default function Control() {
  const [me, setMe] = useState(undefined); // undefined: revisando; null: sin sesión
  useEffect(() => {
    let alive = true;
    refreshSession().then((m) => alive && setMe(m?.isSupport ? m : null));
    return () => {
      alive = false;
    };
  }, []);

  if (me === undefined)
    return (
      <div className="grid min-h-dvh place-items-center bg-background text-sm text-muted-foreground" role="status">
        Revisando tu sesión…
      </div>
    );
  if (!me) return <ControlLogin onEnter={setMe} />;
  return (
    <Panel
      me={me}
      onLeave={() => {
        apiLogout().catch(() => {});
        setMe(null);
      }}
    />
  );
}

function Header({ children }) {
  return (
    <header className="border-b border-white/10 bg-[#0c1632] text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10">
          <LifeBuoy size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="font-semibold">Panel de control · Auto Stock</p>
          <p className="text-xs text-white/70">Superadmin · separado de las cuentas de los autorepuestos</p>
        </div>
        {children}
      </div>
    </header>
  );
}

function ErrorNote({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-destructive/10 px-3.5 py-3 text-sm text-destructive">
      <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {children}
    </p>
  );
}

function ControlLogin({ onEnter }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (challenge) {
        const r = await verifyCode(challenge, code, true);
        onEnter(r.me);
      } else {
        const r = await supportLogin(email, password);
        if (r.mfaRequired) setChallenge(r.challengeId);
        else onEnter(r.me);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-background">
      <Header />
      <main className="flex justify-center px-4 py-12">
        <form noValidate className="w-full max-w-sm" onSubmit={submit}>
          <h1 className="text-2xl font-bold">Entrar al panel de control</h1>
          <p className="mt-1 text-sm text-muted-foreground">Solo para el superadmin. Aquí se dan de alta los autorepuestos y sus cuentas.</p>
          <div className="mt-6 space-y-4">
            {challenge ? (
              <ModalField label="Código que llegó a tu correo" hint="Vence en 10 minutos.">
                <input className={modalStyles.input} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
              </ModalField>
            ) : (
              <>
                <ModalField label="Correo">
                  <input className={modalStyles.input} type="email" value={email} autoComplete="username" onChange={(e) => (setEmail(e.target.value), setError(""))} aria-invalid={!!error} />
                </ModalField>
                <ModalField label="Contraseña">
                  <input className={modalStyles.input} type="password" value={password} autoComplete="current-password" onChange={(e) => (setPassword(e.target.value), setError(""))} aria-invalid={!!error} />
                </ModalField>
              </>
            )}
          </div>
          <div className="mt-4">
            <ErrorNote>{error}</ErrorNote>
          </div>
          <button type="submit" disabled={busy || (!challenge && (!email || !password))} className={`${modalStyles.primary} mt-6 h-11 w-full`}>
            {busy ? "Entrando…" : "Entrar"} <ArrowRight size={16} />
          </button>
          <Link to="/" className="mt-6 inline-block text-sm font-semibold text-brand underline-offset-4 hover:underline">
            Ir al inicio de sesión de los autorepuestos
          </Link>
        </form>
      </main>
    </div>
  );
}

function StatusChip({ status }) {
  const on = status === "activo";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${on ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-emerald-500" : "bg-amber-500"}`} aria-hidden="true" />
      {on ? "Activo" : "Suspendido"}
    </span>
  );
}

function Panel({ me, onLeave }) {
  const [tenants, setTenants] = useState(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [issued, setIssued] = useState(null); // credenciales recién creadas para copiar

  const load = useCallback(async () => {
    try {
      setTenants(await api.get("/platform/tenants"));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const open = tenants?.find((t) => t.id === openId);
  const list = useMemo(
    () => (tenants || []).filter((t) => !q || `${t.name} ${t.adminEmail || ""}`.toLowerCase().includes(q.toLowerCase())),
    [tenants, q],
  );
  const totals = useMemo(
    () => ({
      active: (tenants || []).filter((t) => t.status === "activo").length,
      users: (tenants || []).reduce((s, t) => s + t.activeUsers, 0),
    }),
    [tenants],
  );

  return (
    <div className="min-h-dvh bg-background">
      <Header>
        <span className="hidden text-sm text-white/80 sm:inline">{me.email || me.name}</span>
        <button type="button" onClick={onLeave} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/20 px-3 text-sm font-medium hover:bg-white/10">
          <LogOut size={15} aria-hidden="true" /> Cerrar sesión
        </button>
      </Header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        <ErrorNote>{error}</ErrorNote>
        {open ? (
          <TenantDetail tenant={open} onBack={() => setOpenId(null)} onChanged={load} onIssued={setIssued} />
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold">Autorepuestos</h1>
                <p className="text-sm text-muted-foreground">
                  {tenants ? `${totals.active} activos · ${totals.users} personas con acceso` : "Cargando…"}
                </p>
              </div>
              <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                <SearchInput value={q} onChange={setQ} placeholder="Nombre o correo del admin" className="w-full sm:w-64" />
                <button type="button" className={`${modalStyles.secondary} h-10 px-3`} onClick={load} aria-label="Actualizar">
                  <RefreshCw size={16} />
                </button>
                <button type="button" className={modalStyles.primary} onClick={() => setAdding(true)}>
                  <Plus size={16} /> Nuevo autorepuesto
                </button>
              </div>
            </div>

            {tenants && list.length === 0 && (
              <Card className="p-8 text-center text-sm text-muted-foreground">{q ? "Ningún autorepuesto coincide con la búsqueda." : "Todavía no hay autorepuestos."}</Card>
            )}
            <ul className="grid gap-3 md:grid-cols-2">
              {list.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(t.id)}
                    className="group w-full rounded-2xl border border-border bg-card p-5 text-left shadow-sm transition hover:border-brand/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <div className="flex items-start gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-muted text-brand">
                        <Store size={20} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-bold">{t.name}</p>
                        <p className="truncate text-sm text-muted-foreground">{t.adminEmail || "Sin Administrador"}</p>
                      </div>
                      <StatusChip status={t.status} />
                    </div>
                    <dl className="mt-4 grid grid-cols-4 gap-3 text-sm">
                      <div>
                        <dt className="text-xs text-muted-foreground">Usuarios</dt>
                        <dd className="font-display text-xl font-bold tabular-nums">{t.activeUsers}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Piezas</dt>
                        <dd className="font-display text-xl font-bold tabular-nums">{t.products}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Ventas</dt>
                        <dd className="font-display text-xl font-bold tabular-nums">{t.sales}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Actividad</dt>
                        <dd className="pt-1 text-sm font-medium">{ago(t.lastActivity)}</dd>
                      </div>
                    </dl>
                    <p className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        Alta {fmtDate(t.createdAt)}
                        {t.isDefault ? " · Local principal" : ""}
                        {t.notes ? ` · ${t.notes}` : ""}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-brand opacity-0 transition group-hover:opacity-100">
                        Abrir <ArrowRight size={13} />
                      </span>
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>

      <NewTenant
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(t, creds) => {
          setAdding(false);
          load();
          setIssued({ ...creds, local: t.name });
        }}
      />
      <Credentials data={issued} onClose={() => setIssued(null)} />
    </div>
  );
}

// Campo de contraseña con su etiqueta propia (los botones quedan fuera de la etiqueta)
let fieldSeq = 0;
function PasswordField({ label = "Contraseña", hint, value, onChange }) {
  const [id] = useState(() => `clave-${++fieldSeq}`);
  const [show, setShow] = useState(true);
  return (
    <div>
      <label htmlFor={id} className={modalStyles.label}>
        {label}
      </label>
      <div className="mt-1.5 flex gap-2">
        <div className="relative flex-1">
          <input
            id={id}
            className={`${modalStyles.input} pr-10 font-mono`}
            type={show ? "text" : "password"}
            value={value}
            autoComplete="new-password"
            aria-describedby={hint ? `${id}-hint` : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground" aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}>
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        <button type="button" className={`${modalStyles.secondary} h-10 shrink-0 px-3`} onClick={() => onChange(newPassword())}>
          <Wand2 size={15} /> Generar
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

function NewTenant({ open, onClose, onCreated }) {
  const blank = () => ({ name: "", adminName: "", adminEmail: "", adminPassword: newPassword(), notes: "" });
  const [f, setF] = useState(blank);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setF(blank());
      setError("");
    }
  }, [open]);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: typeof v === "string" ? v : v.target.value }));
  const ok = f.name.trim() && f.adminName.trim() && f.adminEmail.includes("@") && f.adminPassword.length >= MIN;

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const t = await api.post("/platform/tenants", { ...f, notes: f.notes || null });
      onCreated(t, { name: f.adminName, email: f.adminEmail.trim().toLowerCase(), password: f.adminPassword, role: "admin" });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      title="Nuevo autorepuesto"
      description="Se crea con su configuración, zonas, categorías y numeración propias, vacío de datos. Su Administrador entra directo con este correo y contraseña."
      footer={
        <>
          <button type="button" className={modalStyles.secondary} onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className={modalStyles.primary} disabled={!ok || busy} onClick={save}>
            {busy ? "Creando…" : "Crear autorepuesto"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <ModalField label="Nombre del autorepuesto">
          <input className={modalStyles.input} value={f.name} onChange={set("name")} placeholder="Ej.: Repuestos El Dorado" autoFocus />
        </ModalField>
        <div className="grid gap-4 sm:grid-cols-2">
          <ModalField label="Nombre del Administrador">
            <input className={modalStyles.input} value={f.adminName} onChange={set("adminName")} autoComplete="off" />
          </ModalField>
          <ModalField label="Correo del Administrador">
            <input className={modalStyles.input} type="email" value={f.adminEmail} onChange={set("adminEmail")} autoComplete="off" />
          </ModalField>
        </div>
        <PasswordField hint={`Mínimo ${MIN} caracteres. Se la das tú; luego la puede cambiar desde su perfil.`} value={f.adminPassword} onChange={set("adminPassword")} />
        <ModalField label="Nota interna (opcional)" hint="Solo la ves tú. Ej.: demo hasta el 15 de enero.">
          <input className={modalStyles.input} value={f.notes} onChange={set("notes")} />
        </ModalField>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </Modal>
  );
}

function TenantDetail({ tenant, onBack, onChanged, onIssued }) {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [pwFor, setPwFor] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [renaming, setRenaming] = useState(false);
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const base = `/platform/tenants/${tenant.id}`;

  const load = useCallback(async () => {
    try {
      setUsers(await api.get(`${base}/users`));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [base]);
  useEffect(() => {
    load();
  }, [load]);

  const patchUser = async (u, patch) => {
    try {
      await api.patch(`${base}/users/${u.id}`, patch);
      await load();
      onChanged();
    } catch (e) {
      setError(e.message);
    }
  };
  const setStatus = async (status) => {
    try {
      await api.patch(base, { status });
      setConfirmSuspend(false);
      onChanged();
    } catch (e) {
      setError(e.message);
    }
  };

  const activeAdmins = (users || []).filter((u) => u.role === "admin" && u.isActive).length;
  const suspended = tenant.status !== "activo";

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand underline-offset-4 hover:underline">
        <ArrowLeft size={15} /> Todos los autorepuestos
      </button>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-muted text-brand">
            <Store size={22} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-bold">{tenant.name}</h1>
              <StatusChip status={tenant.status} />
            </div>
            <p className="text-sm text-muted-foreground">
              Alta {fmtDate(tenant.createdAt)} · {plural(tenant.products, "pieza")} · {plural(tenant.sales, "venta")} · {ago(tenant.lastActivity)}
              {tenant.notes ? ` · ${tenant.notes}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setRenaming(true)}>
              <Pencil size={15} /> Editar
            </button>
            {suspended ? (
              <button type="button" className={`${modalStyles.primary} h-9 px-3`} onClick={() => setStatus("activo")}>
                <Play size={15} /> Reactivar
              </button>
            ) : (
              <button type="button" className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setConfirmSuspend(true)}>
                <Pause size={15} /> Suspender
              </button>
            )}
          </div>
        </div>
        {suspended && (
          <p className="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">Suspendido: nadie de este autorepuesto puede entrar. Sus datos se conservan; al reactivarlo todo sigue igual.</p>
        )}
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Users size={17} aria-hidden="true" /> Usuarios
            </h2>
            <p className="text-sm text-muted-foreground">Entran en {APP_URL.replace(/^https?:\/\//, "")} con su correo y la contraseña que les asignes.</p>
          </div>
          <button type="button" className={modalStyles.primary} onClick={() => setAdding(true)}>
            <Plus size={16} /> Crear usuario
          </button>
        </div>
        <div className="mt-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
        {!users ? (
          <p className="mt-5 text-sm text-muted-foreground" role="status">
            Cargando usuarios…
          </p>
        ) : (
          <ul className="mt-5 divide-y divide-border rounded-xl border border-border">
            {users.map((u) => {
              const lastAdmin = u.role === "admin" && u.isActive && activeAdmins === 1;
              return (
                <li key={u.id} className={`flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center ${u.isActive ? "" : "bg-muted/30"}`}>
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-muted text-sm font-bold text-brand">{u.fullName.charAt(0)}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {u.fullName}
                        {!u.isActive && <span className="font-normal text-muted-foreground"> · Desactivado</span>}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {u.email} · {u.lastLoginAt ? `Último acceso ${ago(u.lastLoginAt).toLowerCase()}` : "Nunca ha entrado"}
                        {!u.hasPassword && <span className="font-semibold text-amber-700"> · Sin contraseña: asígnale una</span>}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Rol de ${u.fullName}`}
                      className={`${modalStyles.input.replace("w-full ", "")} h-9 w-40`}
                      value={u.role}
                      disabled={lastAdmin}
                      title={lastAdmin ? "Es el único Administrador activo" : undefined}
                      onChange={(e) => patchUser(u, { role: e.target.value })}
                    >
                      {ROLE_ORDER.map((k) => (
                        <option key={k} value={k}>
                          {ROLES[k].label}
                        </option>
                      ))}
                    </select>
                    <button type="button" className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setEditing(u)}>
                      <Pencil size={15} /> Editar
                    </button>
                    <button type="button" className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setPwFor(u)}>
                      <KeyRound size={15} /> Contraseña
                    </button>
                    <button
                      type="button"
                      className={`${modalStyles.secondary} h-9 px-3`}
                      disabled={lastAdmin}
                      title={lastAdmin ? "Es el único Administrador activo" : undefined}
                      onClick={() => patchUser(u, { active: !u.isActive })}
                    >
                      {u.isActive ? "Desactivar" : "Activar"}
                    </button>
                    <button
                      type="button"
                      className="pressable inline-grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-card text-red-600 hover:bg-red-50 disabled:opacity-50"
                      disabled={lastAdmin}
                      aria-label={`Eliminar a ${u.fullName}`}
                      title={lastAdmin ? "Es el único Administrador activo" : "Eliminar cuenta"}
                      onClick={() => setDeleting(u)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 inline-flex items-start gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck size={13} className="mt-px shrink-0" aria-hidden="true" /> Todo queda en el historial del autorepuesto a nombre de «Soporte (desarrollador)». El correo de cada cuenta es único en todo Auto Stock.
        </p>
      </Card>

      <NewUser
        open={adding}
        tenant={tenant}
        onClose={() => setAdding(false)}
        onCreated={(creds) => {
          setAdding(false);
          load();
          onChanged();
          onIssued({ ...creds, local: tenant.name });
        }}
      />
      <SetPassword
        user={pwFor}
        onClose={() => setPwFor(null)}
        onSave={async (password) => {
          await api.patch(`${base}/users/${pwFor.id}`, { password });
          onIssued({ name: pwFor.fullName, email: pwFor.email, password, role: pwFor.role, local: tenant.name });
          setPwFor(null);
          load();
        }}
      />
      <EditUser
        user={editing}
        onClose={() => setEditing(null)}
        onSave={async (patch) => {
          await api.patch(`${base}/users/${editing.id}`, patch);
          setEditing(null);
          await load();
          onChanged();
        }}
      />
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        size="sm"
        title={deleting ? `¿Eliminar a ${deleting.fullName}?` : ""}
        description="La cuenta se borra y ya no podrá entrar. Lo que hizo (ventas, movimientos, historial) se conserva con su nombre. Si solo quieres quitarle el acceso por un tiempo, usa Desactivar."
        footer={
          <>
            <button type="button" className={modalStyles.secondary} onClick={() => setDeleting(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className={modalStyles.danger}
              onClick={async () => {
                try {
                  await api.del(`${base}/users/${deleting.id}`);
                  setDeleting(null);
                  await load();
                  onChanged();
                } catch (e) {
                  setDeleting(null);
                  setError(e.message);
                }
              }}
            >
              Eliminar cuenta
            </button>
          </>
        }
      />
      <Rename
        open={renaming}
        tenant={tenant}
        onClose={() => setRenaming(false)}
        onSave={async (patch) => {
          await api.patch(base, patch);
          setRenaming(false);
          onChanged();
        }}
      />
      <Modal
        open={confirmSuspend}
        onClose={() => setConfirmSuspend(false)}
        size="sm"
        title={`¿Suspender ${tenant.name}?`}
        description="Se cierran sus sesiones y nadie del local puede entrar hasta que lo reactives. No se borra nada."
        footer={
          <>
            <button type="button" className={modalStyles.secondary} onClick={() => setConfirmSuspend(false)}>
              Cancelar
            </button>
            <button type="button" className={modalStyles.danger} onClick={() => setStatus("suspendido")}>
              Suspender
            </button>
          </>
        }
      />
    </div>
  );
}

function NewUser({ open, tenant, onClose, onCreated }) {
  const blank = () => ({ fullName: "", email: "", role: "secretaria", password: newPassword(), title: "" });
  const [f, setF] = useState(blank);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setF(blank());
      setError("");
    }
  }, [open]);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: typeof v === "string" ? v : v.target.value }));
  const ok = f.fullName.trim() && f.email.includes("@") && f.password.length >= MIN;

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await api.post(`/platform/tenants/${tenant.id}/users`, { ...f, title: f.title || null, phone: null });
      onCreated({ name: f.fullName, email: f.email.trim().toLowerCase(), password: f.password, role: f.role });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      title={`Crear usuario en ${tenant.name}`}
      description="Entra directo con este correo y contraseña."
      footer={
        <>
          <button type="button" className={modalStyles.secondary} onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className={modalStyles.primary} disabled={!ok || busy} onClick={save}>
            {busy ? "Creando…" : "Crear usuario"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <ModalField label="Nombre completo">
            <input className={modalStyles.input} value={f.fullName} onChange={set("fullName")} autoFocus autoComplete="off" />
          </ModalField>
          <ModalField label="Correo">
            <input className={modalStyles.input} type="email" value={f.email} onChange={set("email")} autoComplete="off" />
          </ModalField>
        </div>
        <fieldset>
          <legend className={modalStyles.label}>Rol</legend>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
            {ROLE_ORDER.map((k) => (
              <label key={k} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${f.role === k ? "border-brand bg-brand-muted/50 font-semibold" : "border-border"}`}>
                <input type="radio" name="rol" value={k} checked={f.role === k} onChange={() => set("role")(k)} className="accent-[var(--color-brand)]" />
                {ROLES[k].label}
              </label>
            ))}
          </div>
        </fieldset>
        <ModalField label="Cargo (opcional)">
          <input className={modalStyles.input} value={f.title} onChange={set("title")} placeholder="Ej.: Mostrador" />
        </ModalField>
        <PasswordField hint={`Mínimo ${MIN} caracteres.`} value={f.password} onChange={set("password")} />
        <ErrorNote>{error}</ErrorNote>
      </div>
    </Modal>
  );
}

function SetPassword({ user, onClose, onSave }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (user) {
      setPassword(newPassword());
      setError("");
    }
  }, [user]);
  return (
    <Modal
      open={!!user}
      onClose={onClose}
      closeOnBackdrop={false}
      size="sm"
      title={user ? `Contraseña nueva para ${user.fullName}` : ""}
      description={
        user
          ? `Las contraseñas se guardan cifradas: nadie, ni tú, puede ver la actual. Esta la reemplaza solo cuando presionas «Guardar contraseña»; si cancelas, sigue la de antes. Se cierran sus sesiones abiertas.`
          : ""
      }
      footer={
        <>
          <button type="button" className={modalStyles.secondary} onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className={modalStyles.primary}
            disabled={password.length < MIN || busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await onSave(password);
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Guardando…" : "Guardar contraseña"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <PasswordField label="Contraseña nueva" hint={`Mínimo ${MIN} caracteres.`} value={password} onChange={setPassword} />
        <ErrorNote>{error}</ErrorNote>
      </div>
    </Modal>
  );
}

function EditUser({ user, onClose, onSave }) {
  const [f, setF] = useState({ fullName: "", email: "", phone: "", title: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (user) {
      setF({ fullName: user.fullName, email: user.email, phone: user.phone || "", title: user.title || "" });
      setError("");
    }
  }, [user]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const ok = f.fullName.trim() && f.email.includes("@");
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await onSave({ fullName: f.fullName.trim(), email: f.email.trim(), phone: f.phone.trim(), title: f.title.trim() });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={!!user}
      onClose={onClose}
      title="Editar usuario"
      description="Si cambias el correo, desde ahora entra con el correo nuevo y la misma contraseña."
      footer={
        <>
          <button type="button" className={modalStyles.secondary} onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className={modalStyles.primary} disabled={!ok || busy} onClick={save}>
            {busy ? "Guardando…" : "Guardar cambios"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <ModalField label="Nombre completo">
          <input className={modalStyles.input} value={f.fullName} onChange={set("fullName")} />
        </ModalField>
        <ModalField label="Correo">
          <input className={modalStyles.input} type="email" value={f.email} onChange={set("email")} autoComplete="off" />
        </ModalField>
        <div className="grid gap-4 sm:grid-cols-2">
          <ModalField label="Teléfono (opcional)">
            <input className={modalStyles.input} value={f.phone} onChange={set("phone")} inputMode="tel" />
          </ModalField>
          <ModalField label="Cargo (opcional)">
            <input className={modalStyles.input} value={f.title} onChange={set("title")} />
          </ModalField>
        </div>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </Modal>
  );
}

function Rename({ open, tenant, onClose, onSave }) {
  const [name, setName] = useState(tenant.name);
  const [notes, setNotes] = useState(tenant.notes || "");
  const [error, setError] = useState("");
  useEffect(() => {
    if (open) {
      setName(tenant.name);
      setNotes(tenant.notes || "");
      setError("");
    }
  }, [open, tenant]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Editar autorepuesto"
      footer={
        <>
          <button type="button" className={modalStyles.secondary} onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className={modalStyles.primary}
            disabled={!name.trim()}
            onClick={() => onSave({ name, notes }).catch((e) => setError(e.message))}
          >
            Guardar
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <ModalField label="Nombre" hint="Es el nombre del panel de control. El nombre comercial de las facturas lo cambia el local en su Configuración.">
          <input className={modalStyles.input} value={name} onChange={(e) => setName(e.target.value)} />
        </ModalField>
        <ModalField label="Nota interna">
          <input className={modalStyles.input} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </ModalField>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </Modal>
  );
}

// Credenciales recién creadas, listas para copiar y mandar (solo se muestran esta vez)
function Credentials({ data, onClose }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [data]);
  if (!data) return null;
  const text = `Auto Stock · ${data.local}\nEntra en: ${APP_URL}\nCorreo: ${data.email}\nContraseña: ${data.password}\nRol: ${ROLES[data.role]?.label ?? data.role}`;
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Acceso listo"
      description="Cópialo y envíaselo. La contraseña no se vuelve a mostrar; si se pierde, asigna una nueva."
      footer={
        <>
          <button type="button" className={modalStyles.secondary} onClick={onClose}>
            Listo
          </button>
          <button
            type="button"
            className={modalStyles.primary}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copiado" : "Copiar acceso"}
          </button>
        </>
      }
    >
      <dl className="space-y-2 rounded-xl bg-muted/50 p-4 text-sm">
        {[
          ["Autorepuesto", data.local],
          ["Persona", `${data.name} · ${ROLES[data.role]?.label ?? data.role}`],
          ["Entra en", APP_URL],
          ["Correo", data.email],
          ["Contraseña", data.password],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className={`text-right font-medium ${k === "Contraseña" || k === "Correo" ? "font-mono" : ""}`}>{v}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
