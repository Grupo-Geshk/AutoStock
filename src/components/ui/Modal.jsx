// Cascarón único para todos los modales de la app.
// - Desktop: diálogo centrado que entra con fade + leve escala.
// - Móvil: hoja que sube desde abajo (bottom-sheet), con el pie fijo.
// - Esc siempre cierra. El clic afuera solo cierra si `closeOnBackdrop`
//   (los formularios lo desactivan para no perder datos por accidente).
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle, Description } from "@headlessui/react";
import { X } from "lucide-react";
import { modalStyles } from "./modalStyles";

const SIZES = {
  sm: "sm:max-w-md",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
  "2xl": "sm:max-w-5xl",
};

export default function Modal({
  open,
  onClose,
  title,
  description,
  headerExtra,
  // Encabezado con color propio (p. ej. el estado de un servicio) y un elemento
  // pegado a su borde inferior (barra de avance). Con headerBottom no hay borde.
  headerClassName = "",
  headerBottom,
  footer,
  size = "md",
  closeOnBackdrop = true,
  bodyClassName = "",
  children,
}) {
  const close = () => onClose?.();

  return (
    <Dialog
      open={!!open}
      onClose={closeOnBackdrop ? close : () => {}}
      className="relative z-[90]"
    >
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-ink/50 backdrop-blur-[2px] transition-opacity duration-300 ease-[var(--ease-out)] data-closed:opacity-0 data-leave:duration-200"
      />

      <div className="fixed inset-0 flex items-end sm:items-center justify-center sm:p-6">
        <DialogPanel
          transition
          onKeyDown={(e) => {
            if (e.key === "Escape" && !closeOnBackdrop) {
              e.stopPropagation();
              close();
            }
          }}
          className={`relative flex w-full ${SIZES[size] || SIZES.md} max-h-[92dvh] sm:max-h-[88vh] flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-card text-card-foreground shadow-2xl ring-1 ring-ink/5 transition duration-300 ease-[var(--ease-out)] data-closed:translate-y-full sm:data-closed:translate-y-3 sm:data-closed:scale-[0.98] sm:data-closed:opacity-0 data-leave:duration-200`}
        >
          <div className={headerClassName}>
          {/* Asa de la hoja en móvil (decorativa) */}
          <div className="sm:hidden flex justify-center pt-2.5" aria-hidden="true">
            <span className="h-1 w-10 rounded-full bg-current opacity-20" />
          </div>

          {(title || headerExtra) && (
            <header
              className={`flex items-start justify-between gap-3 px-5 sm:px-6 pt-3 sm:pt-5 pb-4 ${
                headerBottom ? "" : "border-b border-border"
              }`}
            >
              <div className="min-w-0">
                {title && (
                  <DialogTitle className="font-display text-xl font-bold leading-tight text-foreground">
                    {title}
                  </DialogTitle>
                )}
                {description && (
                  <Description
                    className={`mt-1 text-sm ${headerClassName ? "opacity-85" : "text-muted-foreground"}`}
                  >
                    {description}
                  </Description>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {headerExtra}
                <button
                  type="button"
                  onClick={close}
                  aria-label="Cerrar"
                  className="pressable grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X size={18} />
                </button>
              </div>
            </header>
          )}
          {headerBottom}
          </div>

          {/* Sin contenido (confirmaciones): solo título, descripción y botones */}
          {children != null && (
            <div className={`flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 ${bodyClassName}`}>
              {children}
            </div>
          )}

          {footer && (
            <footer className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 border-t border-border bg-card px-5 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              {footer}
            </footer>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
}

export function ModalField({ label, hint, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className={modalStyles.label}>{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </label>
  );
}
