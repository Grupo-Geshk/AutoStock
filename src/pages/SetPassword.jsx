// Crear o restablecer la contraseña con el enlace que llega al correo (/clave?token=…).
// Lo usan las cuentas nuevas, el primer Administrador y los restablecimientos.
import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { ArrowRight, CircleAlert, CircleCheck } from "lucide-react";
import { LogoMark, Wordmark } from "@/components/layout/Logo";
import { modalStyles } from "@/components/ui/modalStyles";
import { API_MODE, setPassword } from "@/lib/api";

const MIN = 10;

export default function SetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (!API_MODE) return <Navigate to="/" replace />;

  const mismatch = again.length > 0 && again !== pass;
  const submit = async (e) => {
    e.preventDefault();
    if (pass.length < MIN) return setError(`Usa al menos ${MIN} caracteres.`);
    if (pass !== again) return setError("Las dos contraseñas no coinciden.");
    setBusy(true);
    setError("");
    try {
      await setPassword(token, pass);
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-12">
      <div className="w-full max-w-sm animate-enter">
        <div className="mb-8 flex items-center gap-3">
          <LogoMark className="h-10 w-10" />
          <Wordmark />
        </div>
        {done ? (
          <>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <CircleCheck className="text-emerald-600" aria-hidden="true" /> Contraseña lista
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">Ya puedes entrar con tu correo y la contraseña nueva.</p>
            <Link to="/" className={`${modalStyles.primary} mt-6 h-11 w-full`}>
              Ir a iniciar sesión <ArrowRight size={16} />
            </Link>
          </>
        ) : !token ? (
          <>
            <h1 className="text-2xl font-bold">Enlace incompleto</h1>
            <p className="mt-2 text-sm text-muted-foreground">Abre el enlace tal como llegó al correo. Si venció, pídele a un Administrador que te envíe otro.</p>
          </>
        ) : (
          <form onSubmit={submit} noValidate>
            <h1 className="text-2xl font-bold">Crea tu contraseña</h1>
            <p className="mt-1 text-sm text-muted-foreground">Al menos {MIN} caracteres. El enlace sirve una sola vez.</p>
            <div className="mt-8 space-y-4">
              <label className="block">
                <span className={modalStyles.label}>Contraseña nueva</span>
                <input className={`${modalStyles.input} mt-1.5`} type="password" autoComplete="new-password" autoFocus value={pass} onChange={(e) => { setPass(e.target.value); setError(""); }} />
              </label>
              <label className="block">
                <span className={modalStyles.label}>Repítela</span>
                <input className={`${modalStyles.input} mt-1.5`} type="password" autoComplete="new-password" value={again} aria-invalid={mismatch} onChange={(e) => { setAgain(e.target.value); setError(""); }} />
              </label>
            </div>
            {error && (
              <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-destructive/10 px-3.5 py-3 text-sm text-destructive">
                <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {error}
              </p>
            )}
            <button type="submit" disabled={busy || !pass || !again} className={`${modalStyles.primary} mt-6 h-11 w-full`}>
              {busy ? "Guardando…" : "Guardar contraseña"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
