// Inicio de sesión. No hay registro: las cuentas las crea un Administrador o
// Soporte. En la demo se elige con qué persona entrar (Administrador,
// Secretaria o Mecánico) y la contraseña es la misma para todos.
import { useState } from "react";
import { API_MODE, login as apiLogin, verifyCode } from "@/lib/api";
import { useNavigate, Link, Navigate } from "react-router-dom";
import { ArrowRight, Boxes, ShieldCheck, Wallet, CircleAlert, MailCheck } from "lucide-react";
import { useDemo, useShop } from "@/store/DemoStore";
import { LogoMark, Wordmark } from "@/components/layout/Logo";
import { modalStyles } from "@/components/ui/modalStyles";
import { useRole, ROLES, ROLE_ORDER } from "@/lib/role";

const DEMO_PASSWORD = "demo-autostock";

function DemoLogin() {
  const navigate = useNavigate();
  const { state, dispatch } = useDemo();
  const { login } = useRole();
  const { shop } = useShop();
  const people = state.settings.users.filter((u) => u.active);
  const [email, setEmail] = useState(people[0]?.email || "");
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [error, setError] = useState("");

  const enter = (e) => {
    e.preventDefault();
    const u = people.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!u || password !== DEMO_PASSWORD) {
      setError("El correo o la contraseña no coinciden. Si no recuerdas tu contraseña, pídele a un Administrador que te la restablezca.");
      return;
    }
    login(u.id);
    dispatch({ type: "users/login", id: u.id });
    navigate("/app");
  };

  return (
    <main className="min-h-dvh grid lg:grid-cols-[1.1fr_1fr] bg-background">
      <BrandPanel shop={shop} />

      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <form onSubmit={enter} className="w-full max-w-sm animate-enter" noValidate>
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <LogoMark className="w-10 h-10" />
            <Wordmark />
          </div>
          <h1 className="text-3xl font-bold text-foreground">Iniciar sesión</h1>
          <p className="mt-1 text-sm text-muted-foreground">Entra con el correo que te dio Administración.</p>

          <div className="mt-8 space-y-4">
            <label className="block">
              <span className={modalStyles.label}>Correo</span>
              <input
                className={`${modalStyles.input} mt-1.5`}
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
                autoComplete="username"
                aria-invalid={!!error}
                aria-describedby={error ? "login-error" : undefined}
              />
            </label>
            <label className="block">
              <span className={modalStyles.label}>Contraseña</span>
              <input
                className={`${modalStyles.input} mt-1.5`}
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
                autoComplete="current-password"
                aria-invalid={!!error}
              />
            </label>
          </div>

          {error && (
            <p id="login-error" role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-destructive/10 px-3.5 py-3 text-sm text-destructive">
              <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {error}
            </p>
          )}

          <button type="submit" className={`${modalStyles.primary} mt-6 w-full h-11`}>
            Entrar
            <ArrowRight size={16} />
          </button>
          <p className="mt-3 text-center text-xs text-muted-foreground">¿Olvidaste tu contraseña? Pídele a un Administrador que te la restablezca.</p>

          {/* Solo en la demo: elegir con qué persona entrar */}
          <fieldset className="mt-8 rounded-xl border border-border bg-card p-4">
            <legend className="px-1 text-xs font-semibold text-muted-foreground">Demo · entra como</legend>
            <div className="space-y-3">
              {ROLE_ORDER.map((k) => {
                const list = people.filter((u) => u.role === k);
                if (!list.length) return null;
                return (
                  <div key={k}>
                    <p className="text-xs font-semibold text-foreground">{ROLES[k].label}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {list.map((u) => {
                        const on = u.email === email;
                        return (
                          <button
                            key={u.id}
                            type="button"
                            aria-pressed={on}
                            onClick={() => {
                              setEmail(u.email);
                              setPassword(DEMO_PASSWORD);
                              setError("");
                            }}
                            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${on ? "border-brand bg-brand text-brand-foreground" : "border-border hover:bg-muted"}`}
                          >
                            {u.name}
                            {u.title && <span className={on ? "text-brand-foreground/80" : "text-muted-foreground"}> · {u.title}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Datos ficticios; los cambios quedan solo en este navegador. Contraseña de la demo: <span className="code">{DEMO_PASSWORD}</span>.{" "}
              <Link to="/soporte" className="font-semibold text-brand underline-offset-4 hover:underline">Panel de soporte</Link>
            </p>
          </fieldset>
        </form>
      </section>
    </main>
  );
}

function BrandPanel({ shop }) {
  return (
    <>
      {/* Panel de marca */}
      <section className="relative hidden lg:flex flex-col justify-between overflow-hidden blueprint-surface p-12 text-white">
        <div className="absolute top-0 inset-x-0 h-1 bg-signal" />
        <div className="flex items-center gap-3">
          <LogoMark className="w-11 h-11" />
          <Wordmark light subtitle={shop.tradeName} />
        </div>

        <div className="max-w-lg">
          <h2 className="text-4xl xl:text-5xl font-bold leading-[1.05] text-white">
            Cada pieza, dónde está, cuánto vale y para qué carro sirve.
          </h2>
          <ul className="mt-8 space-y-4 text-white/75">
            <li className="flex gap-3">
              <Boxes className="mt-0.5 shrink-0 text-signal" size={20} />
              Catálogo único con todos los códigos y existencias por zona.
            </li>
            <li className="flex gap-3">
              <ShieldCheck className="mt-0.5 shrink-0 text-signal" size={20} />
              Compatibilidades con evidencia: solo se confirma lo aprobado.
            </li>
            <li className="flex gap-3">
              <Wallet className="mt-0.5 shrink-0 text-signal" size={20} />
              Ventas, compras, gastos y Caja con aprobaciones y cifras del día.
            </li>
          </ul>
        </div>

        <p className="text-sm text-white/40">Sistema hermano de AutoClient · Taller</p>
      </section>

    </>
  );
}

export default function Login() {
  return API_MODE ? <ApiLogin /> : <DemoLogin />;
}

/** Con servidor: correo y contraseña; los Administradores además ponen el código que les llega al correo. */
function ApiLogin() {
  const navigate = useNavigate();
  const { login, signedIn } = useRole();
  const { shop } = useShop();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (signedIn) return <Navigate to="/app" replace />;

  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const enter = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await apiLogin(email, password);
      if (r.mfaRequired) setChallenge(r.challengeId);
      else {
        login(r.me);
        navigate("/app");
      }
    });
  };

  const confirm = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await verifyCode(challenge, code, trust);
      login(r.me);
      navigate("/app");
    });
  };

  const field = (label, props) => (
    <label className="block">
      <span className={modalStyles.label}>{label}</span>
      <input className={`${modalStyles.input} mt-1.5`} aria-invalid={!!error} {...props} />
    </label>
  );

  return (
    <main className="min-h-dvh grid lg:grid-cols-[1.1fr_1fr] bg-background">
      <BrandPanel shop={shop} />
      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <form onSubmit={challenge ? confirm : enter} className="w-full max-w-sm animate-enter" noValidate>
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <LogoMark className="w-10 h-10" />
            <Wordmark />
          </div>
          {challenge ? (
            <>
              <h1 className="text-3xl font-bold text-foreground">Revisa tu correo</h1>
              <p className="mt-1 flex items-start gap-2 text-sm text-muted-foreground">
                <MailCheck size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                Te enviamos un código de 6 números a {email.trim()}. Vence en 10 minutos.
              </p>
              <div className="mt-8 space-y-4">
                {field("Código", {
                  value: code,
                  onChange: (e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6)),
                  inputMode: "numeric",
                  autoComplete: "one-time-code",
                  autoFocus: true,
                  className: `${modalStyles.input} mt-1.5 text-center text-lg tracking-[0.4em]`,
                })}
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={trust} onChange={(e) => setTrust(e.target.checked)} />
                  No pedir el código en este equipo por 30 días
                </label>
              </div>
            </>
          ) : (
            <>
              <h1 className="text-3xl font-bold text-foreground">Iniciar sesión</h1>
              <p className="mt-1 text-sm text-muted-foreground">Entra con el correo que te dio Administración.</p>
              <div className="mt-8 space-y-4">
                {field("Correo", { type: "email", value: email, onChange: (e) => setEmail(e.target.value), autoComplete: "username", autoFocus: true })}
                {field("Contraseña", { type: "password", value: password, onChange: (e) => setPassword(e.target.value), autoComplete: "current-password" })}
              </div>
            </>
          )}

          {error && (
            <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-destructive/10 px-3.5 py-3 text-sm text-destructive">
              <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {error}
            </p>
          )}

          <button type="submit" disabled={busy || (challenge ? code.length !== 6 : !email || !password)} className={`${modalStyles.primary} mt-6 w-full h-11`}>
            {busy ? "Un momento…" : challenge ? "Confirmar" : "Entrar"}
            {!busy && <ArrowRight size={16} />}
          </button>
          {challenge ? (
            <button type="button" className="mt-3 w-full text-center text-xs font-semibold text-brand hover:underline" onClick={() => { setChallenge(null); setCode(""); setError(""); }}>
              Volver
            </button>
          ) : (
            <p className="mt-3 text-center text-xs text-muted-foreground">¿Olvidaste tu contraseña? Pídele a un Administrador que te la restablezca.</p>
          )}
        </form>
      </section>
    </main>
  );
}
