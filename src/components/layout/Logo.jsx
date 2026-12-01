// Marca Auto Stock: caja isométrica (inventario) con los colores de AutoClient
export function LogoMark({ className = "w-10 h-10" }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="var(--ink)" />
      <path d="M14 24 32 14l18 10v18L32 52 14 42z" fill="none" stroke="var(--brand)" strokeWidth="5" strokeLinejoin="round" />
      <path d="M14 24l18 10 18-10M32 34v18" fill="none" stroke="var(--signal)" strokeWidth="5" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ light = false, subtitle = "Repuestos e inventario" }) {
  return (
    <div className="flex flex-col leading-none">
      <span className={`font-display font-extrabold text-xl tracking-tight ${light ? "text-white" : "text-brand"}`}>
        Auto<span className={light ? "text-signal" : "text-amber-700"}>stock</span>
      </span>
      {subtitle && (
        <span className={`mt-1 text-xs ${light ? "text-white/75" : "text-sidebar-foreground/80"}`}>{subtitle}</span>
      )}
    </div>
  );
}
