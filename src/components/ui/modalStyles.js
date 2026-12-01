// Estilos compartidos para los controles dentro de los modales
export const modalStyles = {
  input:
    "w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground/70 transition-[border-color,box-shadow] duration-150 focus:outline-none focus:border-brand/50 focus:ring-2 focus:ring-brand/20 disabled:opacity-60",
  textarea:
    "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-[border-color,box-shadow] duration-150 focus:outline-none focus:border-brand/50 focus:ring-2 focus:ring-brand/20",
  label: "text-sm font-medium text-foreground/80",
  primary:
    "pressable inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-foreground shadow-sm hover:bg-brand/90 disabled:opacity-50 disabled:cursor-not-allowed",
  secondary:
    "pressable inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-border bg-card px-4 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50",
  danger:
    "pressable inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-destructive px-4 text-sm font-semibold text-white hover:bg-destructive/90 disabled:opacity-50",
};
