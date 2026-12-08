// Estado conectado al servidor. Entrega el mismo contexto que la demo ({ state, dispatch, …}),
// así las pantallas no cambian. Cada acción se muestra al instante (con las reglas de la demo)
// y se envía al servidor; luego se vuelve a leer todo, de modo que lo que queda en pantalla es
// siempre lo que guardó el servidor. Si el servidor la rechaza, se deshace y se explica por qué.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CircleAlert, X } from "lucide-react";
import { StoreCtx, reducer } from "@/store/DemoStore";
import { applySettings } from "@/lib/settings";
import { useRole } from "@/lib/role";
import { fetchAll, mapState, emptyState } from "@/store/apiMap";
import { runAction } from "@/store/apiActions";

export function ApiStoreProvider({ children }) {
  const { signedIn, me } = useRole();
  const [state, setState] = useState(emptyState);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const stateRef = useRef(state);
  stateRef.current = state;
  const queue = useRef(Promise.resolve());
  const pending = useRef(0);

  applySettings(state.settings);

  const reload = useCallback(async () => {
    try {
      const next = mapState(await fetchAll());
      // Si mientras tanto llegó otra acción, su recarga final trae lo último
      if (pending.current === 0) setState(next);
      setReady(true);
    } catch (e) {
      setError(e.message || "No se pudieron cargar los datos del servidor.");
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!signedIn) {
      setState(emptyState());
      setReady(false);
      return;
    }
    reload();
    // Lo que hacen otras personas aparece solo: se vuelve a leer cada minuto y al volver a la pestaña
    const t = setInterval(() => pending.current === 0 && document.visibilityState === "visible" && reload(), 60_000);
    const onFocus = () => pending.current === 0 && reload();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [signedIn, me?.id, reload]);

  const dispatch = useCallback(
    (action) => {
      const by = me?.name;
      const act = { by, ...action };
      // La acción se resuelve con los datos tal como estaban al hacer clic (la vista previa
      // puede renumerar, por ejemplo C-2303 → V-10501 al facturar)
      const before = stateRef.current;
      // Se ve al instante con las mismas reglas de la demo
      try {
        setState((s) => reducer(s, act));
      } catch {
        /* la vista previa es opcional: manda el servidor */
      }
      pending.current += 1;
      const job = queue.current.then(async () => {
        try {
          await runAction(act, pending.current > 1 ? stateRef.current : before);
        } catch (e) {
          setError(e.message || "No se pudo guardar.");
        } finally {
          pending.current -= 1;
          if (pending.current === 0) await reload();
        }
      });
      queue.current = job;
      return job;
    },
    [me?.name, reload],
  );

  // Solo en desarrollo: las pruebas automáticas disparan las mismas acciones que las pantallas
  if (import.meta.env.DEV) window.__autostock = { dispatch, reload, get state() { return stateRef.current; } };

  const value = useMemo(() => {
    const byId = (list) => Object.fromEntries(list.flatMap((x) => (x.uid && x.uid !== x.id ? [[x.id, x], [x.uid, x]] : [[x.id, x]])));
    return { state, dispatch, reload, productById: byId(state.products), clientById: byId(state.clients), supplierById: byId(state.suppliers) };
  }, [state, dispatch, reload]);

  return (
    <StoreCtx.Provider value={value}>
      {signedIn && !ready ? (
        <div className="grid min-h-dvh place-items-center bg-background text-sm text-muted-foreground" role="status">
          Cargando los datos del local…
        </div>
      ) : (
        children
      )}
      {error && (
        <div role="alert" className="fixed inset-x-4 bottom-4 z-[100] mx-auto flex max-w-lg items-start gap-3 rounded-xl border border-destructive/30 bg-background px-4 py-3 text-sm shadow-lg">
          <CircleAlert size={18} className="mt-0.5 shrink-0 text-destructive" aria-hidden="true" />
          <p className="flex-1">{error}</p>
          <button type="button" aria-label="Cerrar aviso" className="-m-1 rounded-md p-1 text-muted-foreground hover:text-foreground" onClick={() => setError("")}>
            <X size={16} />
          </button>
        </div>
      )}
    </StoreCtx.Provider>
  );
}
