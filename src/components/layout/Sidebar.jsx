import { NavLink, Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { NAV, HOME } from "./nav";
import { LogoMark, Wordmark } from "./Logo";
import { useDemo, buildApprovals } from "@/store/DemoStore";
import { useRole } from "@/lib/role";
import { API_MODE } from "@/lib/api";

// rail: menú colapsado (solo íconos). Se despliega al pasar el mouse o al
// recibir foco con el teclado; el contenedor (AppLayout) controla el ancho.
export default function Sidebar({ onLinkClick, rail = false }) {
  const { state, productById } = useDemo();
  const approvals = API_MODE ? 0 : buildApprovals(state, productById).length;
  const badges = { aprobaciones: approvals };
  const { user, label: roleLabel, can } = useRole();
  const sections = NAV.map((s) => ({ ...s, items: s.items.filter((i) => can.page(i.path)) })).filter((s) => s.items.length);
  // Texto que se oculta en el riel y aparece al desplegarlo
  const hide = rail ? "opacity-0 transition-opacity duration-150 group-hover/side:opacity-100 group-focus-within/side:opacity-100" : "";

  const item = ({ path, label, Icon }) => (
    <li key={path}>
      <NavLink
        to={`/app/${path}`}
        onClick={onLinkClick}
        title={rail ? label : undefined}
        className={({ isActive }) =>
          [
            "group relative flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 lg:py-2 text-[15px] lg:text-sm transition-colors duration-150",
            isActive
              ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
              : "text-sidebar-foreground/75 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground",
          ].join(" ")
        }
      >
        {({ isActive }) => (
          <>
            <span
              className={`absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-signal origin-left transition-[opacity,transform] duration-200 ${
                isActive ? "opacity-100 scale-y-100" : "opacity-0 scale-y-50 group-hover:opacity-40 group-hover:scale-y-75"
              }`}
            />
            <span className="relative grid place-items-center w-7 h-7 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5">
              <Icon className="w-4 h-4" />
              {rail && badges[path] > 0 && (
                <span className="absolute right-0 top-0 h-2 w-2 rounded-full bg-signal ring-2 ring-sidebar transition-opacity duration-150 group-hover/side:opacity-0" aria-hidden="true" />
              )}
            </span>
            <span className={`truncate ${hide}`}>{label}</span>
            {badges[path] > 0 && (
              <span className={`ml-auto rounded-full bg-signal px-1.5 text-xs font-bold text-signal-foreground tabular-nums ${hide}`}>
                {badges[path]}
              </span>
            )}
          </>
        )}
      </NavLink>
    </li>
  );

  return (
    <div className={`${rail ? "w-72" : "w-full"} h-full bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col`}>
      <div className="px-5 py-5 border-b border-sidebar-border shrink-0">
        <Link to="/app/inicio" onClick={onLinkClick} className="flex items-center gap-3" aria-label="Auto Stock · Inicio">
          <LogoMark className={`shrink-0 ${rail ? "w-9 h-9 -ml-0.5" : "w-10 h-10"}`} />
          <span className={hide}>
            <Wordmark />
          </span>
        </Link>
      </div>

      <nav aria-label="Secciones" className="px-3 py-4 overflow-y-auto overflow-x-hidden flex-1 min-h-0 space-y-5">
        <ul>{item(HOME)}</ul>
        {sections.map((section) => (
          <div key={section.title}>
            <div className="relative px-3 pb-2 text-xs font-semibold text-sidebar-foreground/80">
              <span className={hide}>{section.title}</span>
              {rail && <span className="absolute left-3 right-[13.5rem] top-1.5 h-px bg-sidebar-border transition-opacity duration-150 group-hover/side:opacity-0" aria-hidden="true" />}
            </div>
            <ul className="space-y-0.5">{section.items.map(item)}</ul>
          </div>
        ))}
      </nav>

      {/* Solo la persona: cerrar sesión y lo demás está en Mi perfil */}
      <div className="border-t border-sidebar-border px-3 py-3 shrink-0">
        <Link
          to="/app/perfil"
          onClick={onLinkClick}
          title={rail ? `${user} · Mi perfil` : "Mi perfil: tus datos, la sesión y la configuración"}
          className="group/me flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-sidebar-accent/50 transition-colors"
        >
          <span className="w-9 h-9 rounded-full bg-brand text-brand-foreground grid place-items-center font-bold text-sm shrink-0">
            {user.charAt(0)}
          </span>
          <span className={`flex flex-col min-w-0 flex-1 leading-tight ${hide}`}>
            <span className="text-sm font-semibold truncate">{user}</span>
            <span className="text-xs text-sidebar-foreground/80 truncate">{roleLabel} · Mi perfil</span>
          </span>
          <ChevronRight className={`w-4 h-4 shrink-0 text-sidebar-foreground/60 transition-transform group-hover/me:translate-x-0.5 ${hide}`} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
