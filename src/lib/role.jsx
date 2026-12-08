// Roles y sesión. El negocio es familiar y de una sola sucursal, así que hay
// solo tres roles fijos: Administrador (el dueño y su padre), Secretaria
// (mostrador, Caja y bodega) y Mecánico (Taller). Los permisos vienen del rol;
// no hay permisos sueltos por persona.
//
// No hay registro abierto: las cuentas las crea un Administrador o Soporte
// (el desarrollador, desde /soporte). En la demo, la sesión es la persona que
// se elige al iniciar sesión; en producción la da el servidor.
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { pageEnabled } from "@/lib/features";
import { useDemo } from "@/store/DemoStore";
import { API_MODE, refreshSession, logout as apiLogout } from "@/lib/api";

export const SESSION_KEY = "autostock-sesion";
// Nombre de quien tiene la sesión, para que el historial sepa quién hizo cada cosa
export const ACTOR_KEY = "autostock-actor";
// Así firma el desarrollador lo que hace desde el panel de soporte
export const SUPPORT_ACTOR = "Soporte (desarrollador)";

// pages: secciones del menú. costs: ve costos y utilidad. approve: decide en Aprobaciones
// (también lo que pidió él mismo; queda en el historial). parts: crea piezas en el catálogo.
// price: ajusta el precio dentro del límite. discount: descuentos especiales.
// balance: ve la rentabilidad del cliente y fija su condición. users: gestiona usuarios y configuración.
export const ROLES = {
  admin: {
    label: "Administrador",
    pages: ["panel", "busqueda", "ventas", "clientes", "catalogo", "inventario", "taller", "devoluciones", "compras", "proveedores", "caja", "aprobaciones", "historial"],
    costs: true,
    approve: true,
    balance: true,
    price: true,
    discount: true,
    parts: true,
    users: true,
    does: "Ve todo el negocio y decide: aprueba, da descuentos especiales, compra y maneja los usuarios.",
    allows: [
      "Ve costos, utilidad y el panel del negocio",
      "Aprueba compras, gastos, ajustes, precios y compatibilidades, también lo que pidió él mismo",
      "Da descuentos especiales a un cliente",
      "Crea órdenes de compra y maneja proveedores",
      "Crea usuarios, cambia roles y restablece contraseñas",
      "Cambia los datos del negocio y de facturación",
    ],
    denies: [],
  },
  secretaria: {
    label: "Secretaria",
    pages: ["busqueda", "ventas", "clientes", "catalogo", "inventario", "taller", "devoluciones", "caja"],
    costs: false,
    approve: false,
    price: true,
    parts: true,
    does: "Atiende el mostrador y la Caja, y lleva la bodega: cotiza, cobra, recibe compras, ubica piezas, cuenta y entrega al Taller.",
    allows: [
      "Cotiza, vende, cobra y factura",
      "Abre y cierra la Caja",
      "Atiende y registra clientes",
      "Ajusta el precio dentro del límite (15 % y B/.5 por unidad)",
      "Recibe compras, ubica piezas y hace los conteos",
      "Entrega piezas al Taller y recibe devoluciones",
    ],
    denies: [
      "No ve costos ni utilidad",
      "No aprueba: ajustes de stock, gastos y precios fuera del límite van a un Administrador",
      "No crea órdenes de compra",
    ],
  },
  mecanico: {
    label: "Mecánico",
    pages: ["busqueda", "catalogo", "taller"],
    costs: false,
    approve: false,
    does: "Busca piezas, ve si hay y dónde están, y las pide para su orden de trabajo.",
    allows: ["Busca piezas en el catálogo y ve si hay y dónde están", "Pide piezas para su orden de trabajo", "Marca la pieza como instalada o la devuelve sin usar"],
    denies: ["No ve costos, ventas, Caja ni clientes", "No cambia el inventario"],
  },
};

export const ROLE_ORDER = ["admin", "secretaria", "mecanico"];

const read = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    if (v == null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* sin almacenamiento: la sesión dura mientras la pestaña esté abierta */
  }
};

const Ctx = createContext(null);

// Permisos de pantalla según el rol (iguales en la demo y con el servidor)
function roleValue(role, me, login, logout, extra = {}) {
  const r = ROLES[role];
  return {
    role,
    userId: me.id,
    user: me.name,
    me,
    ...r,
    ...extra,
    login,
    logout,
    can: {
      costs: r.costs,
      approve: r.approve,
      balance: !!r.balance,
      price: !!r.price,
      discount: !!r.discount,
      parts: !!r.parts,
      users: !!r.users,
      page: (p) => p === "inicio" || (r.pages.includes(p) && pageEnabled(p)),
    },
  };
}

// La persona como la devuelve /api/auth/me, en la forma que usan las pantallas
const fromApi = (m) => ({ id: m.id, name: m.name, email: m.email, role: m.role, title: m.title, active: true, isSupport: m.isSupport, local: m.local });

export function RoleProvider({ children }) {
  return API_MODE ? <ApiRoleProvider>{children}</ApiRoleProvider> : <DemoRoleProvider>{children}</DemoRoleProvider>;
}

/** Con servidor: la sesión sale de la cookie (refresh) y la persona de /api/auth/me. */
function ApiRoleProvider({ children }) {
  const [me, setMe] = useState(undefined); // undefined: revisando la sesión; null: sin sesión

  useEffect(() => {
    let alive = true;
    // La sesión del superadmin es del panel de control (/control), no de un autorepuesto
    refreshSession().then((m) => alive && setMe(m && !m.isSupport ? fromApi(m) : null));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (me) write(ACTOR_KEY, me.name);
  }, [me]);

  const value = useMemo(() => {
    const login = (m) => setMe(fromApi(m));
    const logout = () => {
      apiLogout().catch(() => {});
      setMe(null);
    };
    if (!me) return { loading: me === undefined, signedIn: false, me: null, login, logout, can: { page: () => false } };
    return roleValue(ROLES[me.role] ? me.role : "admin", me, login, logout, { signedIn: true, loading: false });
  }, [me]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function DemoRoleProvider({ children }) {
  const { state } = useDemo();
  const users = state.settings.users;
  const [userId, setUserId] = useState(() => read(SESSION_KEY));
  // Sin sesión válida (o usuario desactivado) la demo entra como el primer Administrador activo
  const me = users.find((u) => u.id === userId && u.active) || users.find((u) => u.role === "admin" && u.active) || users[0];
  const role = ROLES[me.role] ? me.role : "secretaria";

  useEffect(() => {
    write(ACTOR_KEY, me.name);
  }, [me.name]);

  const value = useMemo(
    () =>
      roleValue(
        role,
        me,
        (id) => {
          write(SESSION_KEY, id);
          setUserId(id);
        },
        () => {
          write(SESSION_KEY, null);
          setUserId(null);
        },
        { signedIn: true, loading: false },
      ),
    [role, me],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useRole = () => useContext(Ctx);

/** Con servidor: sin sesión vuelve al inicio de sesión; mientras se revisa, una pantalla de espera. */
export function RequireSession({ children }) {
  const { loading, signedIn } = useRole();
  if (loading)
    return (
      <div className="grid min-h-dvh place-items-center bg-background text-sm text-muted-foreground" role="status">
        Revisando tu sesión…
      </div>
    );
  if (!signedIn) return <Navigate to="/" replace />;
  return children;
}

// Todos los roles entran por el Inicio (galería de áreas filtrada por su rol)
export function RoleHome() {
  return <Navigate to="/app/inicio" replace />;
}
