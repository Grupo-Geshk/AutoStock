import { useEffect, useState } from "react";
import { Outlet, useLocation, NavLink } from "react-router-dom";
import { Menu as MenuIcon, Plug, FlaskConical, UserRound, Lock, House, PanelLeftClose, PanelLeftOpen, ArrowLeft } from "lucide-react";
import { useScrollMemory, useGoBack } from "@/lib/scroll";
import { Link } from "react-router-dom";
import { useRole } from "@/lib/role";
import { API_MODE, isConnected } from "@/lib/api";
import Sidebar from "./Sidebar";
import { ALL_NAV, MOBILE_TABS, SUB_HELP, HOME } from "./nav";
import { PhaseTag, InfoTip } from "@/components/ui/kit";

const EXTRA_TITLES = { nueva: "Nueva cotización", categorias: "Categorías y campos", nuevo: "Nuevo cliente" };
const UNIT_HELP = "Una pieza física concreta: de qué grupo y compra viene, cuándo llegó, dónde está o a quién se entregó, y todo lo que le pasó. Desde aquí se separa solo esa unidad (cuarentena o reclamo al proveedor) sin tocar el resto del grupo.";
const GROUP_HELP = "Todas las piezas que entraron juntas en una misma compra: de dónde vino el grupo, quién lo entregó y cómo está cada pieza (dónde está, caja cerrada o abierta, vendida o en cuarentena). Toca una pieza para ver su perfil.";
const PROFILE_HELP = "Tus datos y, si administras el taller, los datos del negocio y de facturación, los nombres de las zonas y estanterías, y los usuarios. Los cambios se ven al instante en toda la app.";
const HOME_HELP = "El punto de partida: elige un área (Inventario, Operación o Administración) para ver sus módulos, entra rápido al panel o escribe lo que necesitas en el buscador.";
const RAIL_KEY = "autostock-sidebar";

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Menú lateral colapsado por defecto en escritorio (solo íconos, se despliega
  // al pasar el mouse). Si alguien lo fija abierto, se recuerda en este navegador.
  const [rail, setRail] = useState(() => {
    try {
      return localStorage.getItem(RAIL_KEY) !== "open";
    } catch {
      return true;
    }
  });
  const toggleRail = () =>
    setRail((r) => {
      try {
        localStorage.setItem(RAIL_KEY, r ? "open" : "rail");
      } catch {
        /* sin almacenamiento: dura la sesión */
      }
      return !r;
    });
  const location = useLocation();
  const { can, label: roleLabel, does } = useRole();

  const segments = location.pathname.split("/").filter(Boolean); // [app, seccion, ...]
  const section = ALL_NAV.find((n) => n.path === segments[1]);
  const atHome = segments[1] === HOME.path;
  const isNewPO = segments[1] === "compras" && segments[2] === "nueva";
  const atUnit = segments[1] === "unidad";
  const atGroup = segments[1] === "grupo";
  const atProfile = segments[1] === "perfil";
  const pageTitle = atProfile ? "Mi perfil" : atGroup ? "Grupo" : atUnit ? "Unidad" : atHome ? HOME.label : isNewPO ? "Nueva orden" : EXTRA_TITLES[segments[2]] || section?.label || "Auto Stock";
  const help = atProfile ? PROFILE_HELP : atGroup ? GROUP_HELP : atUnit ? UNIT_HELP : atHome ? HOME_HELP : isNewPO ? SUB_HELP.nuevaCompra : segments[2] === "nueva" ? SUB_HELP.nueva : segments[2] === "categorias" ? SUB_HELP.categorias : segments[1] === "catalogo" && segments[2] ? SUB_HELP.ficha : segments[1] === "busqueda" && segments[2] ? SUB_HELP.externa : segments[1] === "clientes" && segments[2] ? (segments[2] === "nuevo" || segments[3] === "editar" ? SUB_HELP.clienteForm : SUB_HELP.cliente) : section?.help;

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e) => e.key === "Escape" && setSidebarOpen(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [sidebarOpen]);

  // Al volver a una página se recupera el scroll que tenía
  useScrollMemory();
  const isDetail = atUnit || atGroup || (segments.length > 2 && !isNewPO);
  const goBack = useGoBack(`/app/${segments[1] === "unidad" || segments[1] === "grupo" ? "catalogo" : segments[1] || "inicio"}`);

  return (
    <div className="min-h-screen flex bg-background">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-foreground"
      >
        Saltar al contenido
      </a>
      <aside
        className={`relative z-40 hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ease-[var(--ease-out)] ${rail ? "w-[4.75rem]" : "w-72"}`}
        aria-label="Menú principal"
      >
        <div
          className={
            rail
              ? "group/side absolute inset-y-0 left-0 w-[4.75rem] overflow-hidden transition-[width,box-shadow] duration-200 ease-[var(--ease-out)] delay-0 hover:w-72 hover:shadow-2xl hover:delay-100 focus-within:w-72 focus-within:shadow-2xl"
              : "h-full"
          }
        >
          <Sidebar rail={rail} />
        </div>
      </aside>

      <div
        className={`lg:hidden fixed inset-0 z-40 bg-ink/60 backdrop-blur-sm transition-opacity duration-300 ${
          sidebarOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />
      <aside
        className={`lg:hidden fixed left-0 top-0 z-50 h-full w-[min(18rem,85vw)] shadow-2xl transition-transform duration-300 ease-[var(--ease-out)] ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Menú de navegación"
        inert={!sidebarOpen}
      >
        <Sidebar onLinkClick={() => setSidebarOpen(false)} />
      </aside>

      <main id="contenido" tabIndex={-1} className="flex-1 min-h-screen min-w-0 outline-none">
        <header className="sticky top-0 z-30 bg-background/85 backdrop-blur border-b border-border px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={toggleRail}
              className="hidden lg:inline-flex pressable items-center justify-center rounded-lg w-9 h-9 -ml-2 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={rail ? "Fijar el menú lateral abierto" : "Colapsar el menú lateral"}
              title={rail ? "Fijar menú" : "Colapsar menú"}
            >
              {rail ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
            <button
              className="lg:hidden pressable inline-flex items-center justify-center rounded-lg border border-border bg-card w-10 h-10 shadow-sm hover:bg-muted"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menú"
              aria-expanded={sidebarOpen}
            >
              <MenuIcon size={18} />
            </button>
            {isDetail && (
              <button
                type="button"
                onClick={goBack}
                className="pressable inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-brand/30 hover:text-brand"
                title="Volver a la página anterior, donde estabas"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Volver</span>
                <span className="sr-only sm:hidden">Volver</span>
              </button>
            )}
            <h1 key={pageTitle} className="animate-fade text-xl sm:text-2xl font-bold text-foreground truncate">
              {pageTitle}
            </h1>
            <InfoTip key={location.pathname} title={pageTitle} text={help} className="-ml-1.5" />
            {section?.phase && (
              <span className="hidden md:inline-flex">
                <PhaseTag phase={section.phase} />
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!atHome && (
              <Link
                to="/app/inicio"
                className="pressable inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-brand/30 hover:text-brand"
                title="Volver al inicio: áreas, panel rápido y buscador"
              >
                <House size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Inicio</span>
                <span className="sr-only sm:hidden">Inicio</span>
              </Link>
            )}
            {!API_MODE && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-signal/40 bg-signal/15 px-2.5 py-1.5 text-xs font-semibold text-signal-foreground"
              title="Versión de demostración: datos ficticios guardados solo en este navegador"
            >
              <FlaskConical size={14} />
              <span className="hidden sm:inline">Demo · datos ficticios</span>
            </span>
            )}
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold rounded-full border border-brand/20 bg-brand-muted text-brand px-3 py-1.5" title={does}>
              <UserRound size={14} />
              {roleLabel}
            </span>
          </div>
        </header>

        <div key={location.pathname} className="animate-route mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6 pb-28 lg:pb-10">
          {section && !can.page(section.path) ? (
            <div className="mx-auto max-w-lg rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
              <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-muted text-muted-foreground">
                <Lock size={20} aria-hidden="true" />
              </div>
              <h2 className="text-lg font-bold">Esta sección no es para el rol {roleLabel}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{does}</p>
              <Link to="/app/inicio" className="mt-4 inline-flex text-sm font-semibold text-brand hover:underline">
                Ir a mi inicio
              </Link>
            </div>
          ) : section && !isConnected(section.path) ? (
            <div className="mx-auto max-w-lg rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
              <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-muted text-muted-foreground">
                <Plug size={20} aria-hidden="true" />
              </div>
              <h2 className="text-lg font-bold">{section.label}: en conexión</h2>
              <p className="mt-1 text-sm text-muted-foreground">Esta sección se está conectando con la base de datos. Mientras tanto no muestra datos para no confundir con información de prueba.</p>
              <Link to="/app/inicio" className="mt-4 inline-flex text-sm font-semibold text-brand hover:underline">
                Ir a mi inicio
              </Link>
            </div>
          ) : (
            <Outlet />
          )}
        </div>
      </main>

      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
        aria-label="Navegación principal"
      >
        <ul className="grid grid-cols-5">
          {MOBILE_TABS.filter((path) => can.page(path)).map((path) => {
            const item = path === HOME.path ? HOME : ALL_NAV.find((n) => n.path === path);
            const short = { catalogo: "Catálogo", ventas: "Ventas", inventario: "Bodega" }[path] || item.label;
            return (
              <li key={path}>
                <NavLink
                  to={`/app/${path}`}
                  className={({ isActive }) =>
                    `pressable relative flex flex-col items-center justify-center gap-1 h-16 text-xs font-medium ${
                      isActive ? "text-brand" : "text-muted-foreground"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`absolute top-0 h-0.5 w-8 rounded-b-full bg-signal transition-opacity duration-200 ${
                          isActive ? "opacity-100" : "opacity-0"
                        }`}
                      />
                      <item.Icon className="w-5 h-5" />
                      {short}
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
          <li>
            <button
              onClick={() => setSidebarOpen(true)}
              className="pressable w-full flex flex-col items-center justify-center gap-1 h-16 text-xs font-medium text-muted-foreground"
              aria-label="Más secciones"
            >
              <MenuIcon className="w-5 h-5" />
              Más
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
