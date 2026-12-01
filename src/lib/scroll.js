// Volver a donde estaba: guarda el scroll de cada página visitada (por entrada del
// historial) y lo recupera al regresar con "Volver" o con el botón atrás del navegador.
import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";

const STORE = "autostock-scroll";
try {
  window.history.scrollRestoration = "manual";
} catch {
  /* navegador sin soporte */
}
const mem = (() => {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) || "{}");
  } catch {
    return {};
  }
})();
const save = (key, y) => {
  mem[key] = Math.round(y);
  try {
    sessionStorage.setItem(STORE, JSON.stringify(mem));
  } catch {
    /* sin almacenamiento: dura mientras la pestaña esté abierta */
  }
};

// Reintenta hasta que la página tenga altura suficiente (las listas pintan después)
function restore(y) {
  const start = performance.now();
  const step = () => {
    window.scrollTo({ top: y });
    if (Math.abs(window.scrollY - y) > 2 && performance.now() - start < 1200) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function useScrollMemory() {
  const location = useLocation();
  const navType = useNavigationType();
  const keyRef = useRef(location.key);
  const pathRef = useRef(location.pathname);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => save(keyRef.current, window.scrollY));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  useLayoutEffect(() => {
    const samePath = pathRef.current === location.pathname;
    const y = window.scrollY;
    keyRef.current = location.key;
    pathRef.current = location.pathname;
    if (navType === "POP" && mem[location.key] != null) return restore(mem[location.key]);
    // Cambiar un filtro o una pestaña reemplaza la entrada: se conserva la posición
    if (samePath) return save(location.key, y);
    window.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);
}

// "Volver": a la página anterior (con su scroll) o, si se entró directo, a la de arriba
export function useGoBack(fallback) {
  const navigate = useNavigate();
  return () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback));
}
