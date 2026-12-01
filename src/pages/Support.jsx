// Panel de soporte: lo usa el desarrollador, con su propia cuenta y fuera del
// sistema del negocio. Sirve para crear usuarios, cambiar roles, activar o
// desactivar cuentas y restablecer contraseñas sin entrar a la cuenta de nadie.
// Todo lo que se hace aquí queda en el historial del negocio a nombre de Soporte.
import { useState } from "react";
import { Link } from "react-router-dom";
import { LifeBuoy, LogOut, Plus, KeyRound, ShieldCheck, ArrowRight, CircleAlert, Store } from "lucide-react";
import { useDemo } from "@/store/DemoStore";
import { Card, SearchInput } from "@/components/ui/kit";
import { modalStyles } from "@/components/ui/modalStyles";
import { ROLES, ROLE_ORDER, SUPPORT_ACTOR } from "@/lib/role";
import { NewUser, ResetPassword, AccessLog } from "@/pages/Profile";

const KEY = "autostock-soporte";
const SUPPORT_EMAIL = "soporte@autostock.dev";
const SUPPORT_PASSWORD = "demo-soporte";
const seen = (d) => (d == null ? "Nunca" : d === 0 ? "Hoy" : d === 1 ? "Ayer" : `Hace ${d} días`);

const readSession = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
const writeSession = (on) => {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    /* sin almacenamiento: la sesión dura mientras la pestaña esté abierta */
  }
};

export default function Support() {
  const [inside, setInside] = useState(readSession);
  if (!inside)
    return (
      <SupportLogin
        onEnter={() => {
          writeSession(true);
          setInside(true);
        }}
      />
    );
  return (
    <SupportPanel
      onLeave={() => {
        writeSession(false);
        setInside(false);
      }}
    />
  );
}

function SupportHeader({ children }) {
  return (
    <header className="border-b border-white/10 bg-[#0c1632] text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10">
          <LifeBuoy size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="font-semibold">Soporte Auto Stock</p>
          <p className="text-xs text-white/70">Acceso del desarrollador · separado de la cuenta del negocio</p>
        </div>
        {children}
      </div>
    </header>
  );
}

function SupportLogin({ onEnter }) {
  const [email, setEmail] = useState(SUPPORT_EMAIL);
  const [password, setPassword] = useState(SUPPORT_PASSWORD);
  const [error, setError] = useState(false);
  return (
    <div className="min-h-dvh bg-background">
      <SupportHeader />
      <main className="flex justify-center px-4 py-12">
        <form
          noValidate
          className="w-full max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim().toLowerCase() === SUPPORT_EMAIL && password === SUPPORT_PASSWORD) onEnter();
            else setError(true);
          }}
        >
          <h1 className="text-2xl font-bold">Entrar a soporte</h1>
          <p className="mt-1 text-sm text-muted-foreground">Solo para el desarrollador. Con doble factor en la versión final.</p>
          <div className="mt-6 space-y-4">
            <label className="block">
              <span className={modalStyles.label}>Correo</span>
              <input className={`${modalStyles.input} mt-1.5`} type="email" value={email} autoComplete="username" onChange={(e) => (setEmail(e.target.value), setError(false))} aria-invalid={error} />
            </label>
            <label className="block">
              <span className={modalStyles.label}>Contraseña</span>
              <input className={`${modalStyles.input} mt-1.5`} type="password" value={password} autoComplete="current-password" onChange={(e) => (setPassword(e.target.value), setError(false))} aria-invalid={error} />
            </label>
          </div>
          {error && (
            <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-destructive/10 px-3.5 py-3 text-sm text-destructive">
              <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> El correo o la contraseña no coinciden.
            </p>
          )}
          <button type="submit" className={`${modalStyles.primary} mt-6 h-11 w-full`}>
            Entrar <ArrowRight size={16} />
          </button>
          <p className="mt-4 text-xs text-muted-foreground">
            Demo: <span className="code">{SUPPORT_EMAIL}</span> · <span className="code">{SUPPORT_PASSWORD}</span>
          </p>
          <Link to="/" className="mt-6 inline-block text-sm font-semibold text-brand underline-offset-4 hover:underline">
            Volver al inicio de sesión del negocio
          </Link>
        </form>
      </main>
    </div>
  );
}

function SupportPanel({ onLeave }) {
  const { state, dispatch } = useDemo();
  const { shop, billing, users } = state.settings;
  const [adding, setAdding] = useState(false);
  const [resetFor, setResetFor] = useState(null);
  const [q, setQ] = useState("");
  const set = (id, patch) => dispatch({ type: "users/update", id, patch, by: SUPPORT_ACTOR });
  const active = users.filter((u) => u.active);
  const admins = active.filter((u) => u.role === "admin").length;
  const list = users.filter((u) => !q || `${u.name} ${u.email} ${ROLES[u.role]?.label}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="min-h-dvh bg-background">
      <SupportHeader>
        <button type="button" onClick={onLeave} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/20 px-3 text-sm font-medium hover:bg-white/10">
          <LogOut size={15} aria-hidden="true" /> Cerrar sesión
        </button>
      </SupportHeader>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        <h1 className="sr-only">Panel de soporte</h1>
        <Card className="p-5">
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-muted text-brand">
              <Store size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-muted-foreground">Negocio</p>
              <p className="truncate text-lg font-bold">{shop.tradeName}</p>
              <p className="text-sm text-muted-foreground">
                1 sucursal · {billing.ruc ? `RUC ${billing.ruc}` : "RUC por confirmar"}
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-6 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Activos</dt>
                <dd className="font-display text-2xl font-bold tabular-nums">{active.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Administradores</dt>
                <dd className="font-display text-2xl font-bold tabular-nums">{admins}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Inactivos</dt>
                <dd className="font-display text-2xl font-bold tabular-nums">{users.length - active.length}</dd>
              </div>
            </dl>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Usuarios</h2>
              <p className="text-sm text-muted-foreground">No hay registro abierto: las cuentas se crean aquí o desde el perfil de un Administrador.</p>
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <SearchInput value={q} onChange={setQ} placeholder="Nombre, correo o rol" className="w-full sm:w-56" />
              <button className={modalStyles.primary} onClick={() => setAdding(true)}>
                <Plus size={16} /> Crear usuario
              </button>
            </div>
          </div>

          <ul className="mt-5 divide-y divide-border rounded-xl border border-border">
            {list.map((u) => {
              const lastAdmin = u.role === "admin" && u.active && admins === 1;
              return (
                <li key={u.id} className={`flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center ${u.active ? "" : "bg-muted/30"}`}>
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-muted text-sm font-bold text-brand">{u.name.charAt(0)}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {u.name}
                        {u.title && <span className="font-normal text-muted-foreground"> · {u.title}</span>}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {u.email} · Último acceso: {seen(u.lastSeen)}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Rol de ${u.name}`}
                      className={`${modalStyles.input.replace("w-full ", "")} h-9 w-40`}
                      value={u.role}
                      disabled={lastAdmin}
                      title={lastAdmin ? "Es el único Administrador activo" : undefined}
                      onChange={(e) => set(u.id, { role: e.target.value })}
                    >
                      {ROLE_ORDER.map((k) => (
                        <option key={k} value={k}>{ROLES[k].label}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={`${modalStyles.secondary} h-9 px-3`}
                      disabled={lastAdmin}
                      title={lastAdmin ? "Es el único Administrador activo" : undefined}
                      onClick={() => set(u.id, { active: !u.active })}
                    >
                      {u.active ? "Desactivar" : "Activar"}
                    </button>
                    {u.active && (
                      <button type="button" className={`${modalStyles.secondary} h-9 px-3`} onClick={() => setResetFor(u)}>
                        <KeyRound size={15} /> Restablecer contraseña
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 inline-flex items-start gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck size={13} className="mt-px shrink-0" aria-hidden="true" /> Todo queda en el historial del negocio a nombre de «{SUPPORT_ACTOR}», y el Administrador lo puede ver. Las contraseñas nunca se ven: se envía un enlace.
          </p>
          <AccessLog limit={12} linkHistory={false} />
        </Card>
      </main>

      <NewUser open={adding} onClose={() => setAdding(false)} by={SUPPORT_ACTOR} />
      <ResetPassword user={resetFor} by={SUPPORT_ACTOR} onClose={() => setResetFor(null)} />
    </div>
  );
}
