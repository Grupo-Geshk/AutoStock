// Funciones que existen en el código pero están apagadas. Apagar una la quita
// del menú, de los permisos, de las rutas y de los botones que llevan a ella,
// sin borrar sus pantallas.
export const FEATURES = {
  // Consulta externa de piezas ("Consultar afuera"): catálogo de terceros con
  // costos y entrega. Descartada el 1-dic-2026; queda deshabilitada.
  consultaExterna: false,
};

// Páginas que dependen de una función apagada
const PAGE_FEATURE = { busqueda: "consultaExterna" };
export const pageEnabled = (page) => !PAGE_FEATURE[page] || FEATURES[PAGE_FEATURE[page]];
