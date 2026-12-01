import {
  LayoutDashboard,
  Globe,
  Receipt,
  Users,
  Boxes,
  Warehouse,
  Wrench,
  ShoppingCart,
  Truck,
  Wallet,
  CheckCheck,
  Undo2,
  House,
  Store,
  PackageSearch,
  Briefcase,
  CalendarDays,
  ChartColumn,
  Activity,
  FilePlus2,
  Ruler,
  Car,
  BadgeCheck,
  TriangleAlert,
  Bell,
  ClipboardCheck,
  Lightbulb,
  History,
} from "lucide-react";
import { pageEnabled } from "@/lib/features";

// Navegación principal. `phase` enlaza cada módulo con las fases del documento final:
// 1 Esencial, 2 Control, 3 Productividad, 4 Opcional.
const NAV_ALL = [
  {
    title: "Inventario",
    items: [
      { path: "catalogo", help: "Las piezas con las que trabajamos. Búscalas por cualquier código (interno, OEM, alterno o de barras), por el vehículo del cliente o por sus medidas. Cada repuesto tiene una ficha con sus códigos, fotos, medidas, proveedores y compatibilidades. Si no la tenemos, se anota como demanda perdida.", label: "Catálogo del taller", Icon: Boxes, phase: "Fase 1" },
      { path: "inventario", help: "Cuántas piezas hay y dónde: zona Principal (mostrador y Taller), zona Taller (solo el Taller) y Cuarentena (nunca se vende). Muestra físico, reservado y disponible, las alertas, los movimientos y los conteos. Se puede filtrar por ubicación.", label: "Bodega", Icon: Warehouse, phase: "Fase 1" },
      { path: "busqueda", help: "Catálogo externo (simulado): lo que se consigue afuera y cuánto cuesta en cada fuente, con existencia y tiempo de entrega. No es nuestro inventario. En producción se conecta a la API de un catálogo externo.", label: "Consulta de piezas", Icon: Globe, phase: "Fase 3" },
      { path: "taller", help: "Piezas que piden los mecánicos para sus órdenes: solicitada, reservada, entregada, instalada o devuelta. Bajo B/.100 acumulados por orden las entrega almacén; desde B/.100 o si la pieza es especial, aprueba Administración.", label: "Solicitudes del Taller", Icon: Wrench, phase: "Fase 2" },
      { path: "devoluciones", help: "Devoluciones y garantías en los dos sentidos. Del cliente: entra a Cuarentena, se resuelve con el cliente (nota de crédito, cambio o no procede) y luego Administración la verifica: garantía al proveedor, reintegro al stock si sirve o baja. Del local al proveedor: se envía la pieza y se registra si la repuso, dio crédito o la rechazó.", label: "Devoluciones y garantías", Icon: Undo2, phase: "Fase 2" },
    ],
  },
  {
    title: "Operación",
    items: [
      { path: "panel", help: "Resumen del negocio en tres pestañas. Hoy: ventas del día, cifras del mes y lo que necesita atención. Análisis: estado de resultados y margen por categoría. Operación: caja, inventario y Taller.", label: "Panel", Icon: LayoutDashboard, phase: "Fase 2" },
      { path: "ventas", help: "Cotizaciones de Borrador a Facturada. Enviar al cliente crea su enlace (ver o descargar) y la pasa a Enviada. Aprobada aparta el stock; se cobra con la caja abierta y sin pago confirmado no se entrega. Al entregar sale del inventario y se emite la factura. Rechazada lleva motivo; las enviadas vencen a los 7 días.", label: "Ventas y cotizaciones", Icon: Receipt, phase: "Fase 1" },
      { path: "clientes", help: "Los clientes del autorepuesto, naturales o comerciales: contacto, facturación, vehículos y sus cotizaciones y ventas. Cada uno tiene su página. Los que ya son del Taller se copian de AutoClient y desde ahí son nuestros. El balance de cada cliente solo lo ve Administración.", label: "Clientes", Icon: Users, phase: "Fase 1" },
    ],
  },
  {
    title: "Administración",
    items: [
      { path: "compras", help: "Órdenes de compra a proveedores y sugerencias de reposición por stock mínimo. Toda compra se aprueba antes de pedirla.", label: "Compras", Icon: ShoppingCart, phase: "Fase 2" },
      { path: "proveedores", help: "Empresas que abastecen: contacto, tiempos de entrega, condiciones de pago y órdenes abiertas.", label: "Proveedores", Icon: Truck, phase: "Fase 2" },
      { path: "caja", help: "La Caja general del día (cobros por medio de pago y por área, Taller o Repuestos, arqueo y cierre) y los gastos: se solicitan, Administración los aprueba y Caja los paga.", label: "Caja y gastos", Icon: Wallet, phase: "Fase 1" },
      { path: "aprobaciones", help: "Bandeja única de Administración: compras, gastos, ajustes de inventario, piezas del Taller, anticipos menores al 50 %, precios fuera de límite, notas de crédito y compatibilidades. Nadie aprueba lo que solicitó.", label: "Aprobaciones", Icon: CheckCheck, phase: "Fase 2" },
      { path: "historial", help: "Todo lo que se ha hecho, en orden: cuándo se creó, aprobó, usó o canceló cada orden, cotización, solicitud o gasto, y quién lo hizo. Filtra por área, período o persona; toca un documento para ver toda su historia.", label: "Historial", Icon: History, phase: "Fase 2" },
    ],
  },
];

// Los módulos apagados (lib/features) no forman parte de la estructura
export const NAV = NAV_ALL.map((s) => ({ ...s, items: s.items.filter((i) => pageEnabled(i.path)) }));
export const ALL_NAV = NAV.flatMap((s) => s.items);

// Subpáginas con su propia ayuda
export const SUB_HELP = {
  nuevaCompra: "Arma la orden: proveedor, piezas, presentación (unidad o paquete), cantidad y costo. Va a aprobación; una vez aprobada se pide, se recibe y se le asigna ubicación. Cada pieza recibida forma un grupo en la bodega.",
  nueva: "Arma una cotización: elige cliente y vehículo, agrega piezas y revisa sus advertencias de compatibilidad y existencia. Puedes ajustar el precio dentro del límite; un Administrador puede dar un descuento especial. Se guarda y luego se cobra desde Ventas.",
  externa: "Una pieza vista en el catálogo externo: cada fuente con su costo, existencia, tiempo de entrega y cuándo se actualizó, y cómo se compara con lo que tenemos en el taller.",
  categorias: "El catálogo de categorías del negocio: cada categoría con sus subcategorías y los campos que pide el formulario de alta (medidas con unidad, textos o listas, obligatorios u opcionales). Se puede ampliar sin reprogramar. Abajo, las pruebas de aceptación para comprobarlo.",
  cliente: "Todo sobre un cliente del autorepuesto: cómo contactarlo (hasta 3 celulares), cómo facturarle, su condición de pago, sus vehículos y cada cotización o venta que ha hecho (toca una para verla completa). Los Administradores ven además su balance: ventas, costo, utilidad y margen.",
  clienteForm: "Datos del cliente. Obligatorio: nombre y un celular. Lo demás es opcional y cambia según el tipo: persona natural (cédula o pasaporte) o comercial (RUC, DV, contacto y dirección para la factura electrónica). La condición de pago y el límite de crédito los define Administración.",
  ficha: "Todo sobre un repuesto: existencias por zona, compatibilidades aprobadas o pendientes, precio, códigos, medidas, proveedores e historial. Desde aquí se reserva, traslada o cotiza.",
};

export const MOBILE_TABS = ["inicio", "catalogo", "ventas", "inventario"];

// ---------------------------------------------------------------------------
// Inicio: galería de áreas, descripción corta de cada módulo y buscador
// ---------------------------------------------------------------------------
export const HOME = { path: "inicio", label: "Inicio", Icon: House };

export const AREAS = {
  Inventario: { Icon: PackageSearch, tone: "signal", text: "Las piezas: qué tenemos, dónde está, qué pide el Taller y qué se devuelve." },
  Operación: { Icon: Store, tone: "brand", text: "Atender al cliente: el panel, cotizar, cobrar y consultar clientes." },
  Administración: { Icon: Briefcase, tone: "ink", text: "Controlar el negocio: compras, proveedores, Caja, gastos y aprobaciones." },
};

// Una frase por módulo, para quien recién empieza a usar el sistema
export const SHORT = {
  panel: "Cómo va el negocio hoy, el análisis del mes y lo que necesita atención.",
  busqueda: "Catálogo externo: cuánto cuesta una pieza afuera, dónde y en cuánto tiempo llega.",
  ventas: "Cotiza, envía, aparta, cobra y factura. También los pedidos especiales con anticipo.",
  clientes: "Contacto, facturación, vehículos y cotizaciones de cada cliente.",
  catalogo: "Las piezas que tenemos: búscalas por código, por el carro del cliente o midiéndolas.",
  inventario: "Cuánto hay y en qué ubicación, alertas de reposición, movimientos y conteos.",
  taller: "Las piezas que piden los mecánicos para sus órdenes de trabajo.",
  devoluciones: "Lo que devuelven los clientes: inspección, garantías y notas de crédito.",
  compras: "Órdenes de compra a proveedores y sugerencias de reposición.",
  proveedores: "Quién nos vende, en cuánto tiempo entrega y qué órdenes tiene abiertas.",
  caja: "Cobros del día por medio de pago y por área, cierre de Caja y gastos.",
  aprobaciones: "Todo lo que espera la decisión de Administración, en una sola bandeja.",
  historial: "Todo lo que se ha hecho en el negocio, cuándo y quién lo hizo.",
};

// Palabras con las que la gente suele pedir cada cosa (sin tildes, en minúsculas)
export const KEYWORDS = {
  panel: ["panel", "resumen", "como vamos", "negocio", "reporte", "reportes", "indicadores"],
  busqueda: ["afuera", "externo", "externa", "consultar", "consulta", "cuanto cuesta", "precio afuera", "importar", "conseguir", "api"],
  ventas: ["venta", "ventas", "vender", "cotizacion", "cotizaciones", "cobrar", "cobro", "factura", "documento"],
  clientes: ["cliente", "clientes", "cedula", "ruc", "telefono", "contacto"],
  catalogo: ["catalogo", "pieza", "piezas", "repuesto", "repuestos", "buscar", "codigo", "oem", "alterno", "barras", "ficha", "producto", "productos", "foto"],
  inventario: ["inventario", "stock", "existencia", "existencias", "almacen", "bodega", "ubicacion", "estante", "zona"],
  taller: ["taller", "mecanico", "mecanicos", "orden", "ot", "solicitud", "solicitudes"],
  devoluciones: ["devolucion", "devoluciones", "devolver", "garantia", "garantias", "nota de credito", "reclamo"],
  compras: ["compra", "compras", "comprar", "orden de compra", "pedir al proveedor"],
  proveedores: ["proveedor", "proveedores", "distribuidor"],
  caja: ["caja", "cierre", "arqueo", "efectivo", "gasto", "gastos", "pagos del dia"],
  historial: ["historial", "historia", "auditoria", "bitacora", "registro", "quien hizo", "que paso", "trazabilidad"],
  aprobaciones: ["aprobar", "aprobacion", "aprobaciones", "autorizar", "autorizacion", "pendientes"],
};

// Atajos a una vista concreta dentro de un módulo
export const INTENTS = [
  { page: "panel", to: "/app/panel", label: "Panel · Hoy", hint: "Ventas del día y lo que necesita atención", Icon: CalendarDays, keys: ["hoy", "ventas de hoy", "ventas del dia", "dia"] },
  { page: "panel", to: "/app/panel?vista=analisis", label: "Panel · Análisis", hint: "Resultados del mes, margen por categoría, marca y vendedor", Icon: ChartColumn, keys: ["analisis", "utilidad", "ganancia", "margen", "resultados", "rentabilidad", "vendedor", "marca"] },
  { page: "panel", to: "/app/panel?vista=operacion", label: "Panel · Operación", hint: "Caja, inventario y Taller en un vistazo", Icon: Activity, keys: ["operacion", "que esta pasando", "pendiente"] },
  { page: "ventas", to: "/app/ventas/nueva", label: "Nueva cotización", hint: "Arma una cotización para un cliente", Icon: FilePlus2, keys: ["cotizar", "nueva cotizacion", "cotizacion", "presupuesto", "precio", "descuento"] },
  { page: "catalogo", to: "/app/catalogo?modo=medida", label: "Buscar por medida", hint: "Retenedoras, balineras, correas… midiendo la pieza", Icon: Ruler, keys: ["pieza", "piezas", "medida", "medidas", "medir", "diametro", "retenedora", "retenedoras", "balinera", "balineras", "mm", "tornillo", "tornilleria"] },
  { page: "catalogo", to: "/app/catalogo/categorias", label: "Categorías y campos", hint: "Qué datos pide el alta de cada tipo de pieza", Icon: Ruler, keys: ["categoria", "categorias", "subcategoria", "campos", "formulario", "alta", "atributos", "unidades"] },
  { page: "catalogo", to: "/app/catalogo?vista=lista&ficha=borrador", label: "Fichas en borrador", hint: "Repuestos con datos técnicos por completar", Icon: ClipboardCheck, keys: ["borrador", "borradores", "incompleta", "completar", "pendiente", "sin oem"] },
  { page: "catalogo", to: "/app/catalogo?modo=vehiculo", label: "Buscar por vehículo", hint: "Piezas registradas para el carro del cliente", Icon: Car, keys: ["pieza", "piezas", "vehiculo", "carro", "auto", "modelo", "ano", "hilux", "toyota", "nissan", "hyundai", "vin", "compatibilidad"] },
  { page: "ventas", to: "/app/caja", label: "Pagos por verificar", hint: "Yappy o transferencias que aún no se confirman", Icon: BadgeCheck, keys: ["verificar", "yappy", "transferencia", "pago", "pagos"] },
  { page: "ventas", to: "/app/ventas?tab=pedidos", label: "Pedidos especiales", hint: "Encargos con anticipo, seguimiento y aviso al cliente", Icon: Truck, keys: ["pedido especial", "pedidos", "encargo", "anticipo", "abono", "saldo"] },
  { page: "inventario", to: "/app/inventario?filtro=bajo", label: "Stock bajo mínimo", hint: "Piezas que se están acabando", Icon: TriangleAlert, keys: ["stock bajo", "bajo minimo", "minimo", "faltante", "faltantes", "se acaba", "reponer", "agotado"] },
  { page: "inventario", to: "/app/inventario?tab=alertas", label: "Alertas de inventario", hint: "Bajo mínimo, lento movimiento y lo que pidieron y no había", Icon: Bell, keys: ["alerta", "alertas", "lento", "sin movimiento", "demanda perdida", "no habia"] },
  { page: "inventario", to: "/app/inventario?tab=conteos", label: "Conteos y ajustes", hint: "Plan de conteo semanal y ajustes por aprobar", Icon: ClipboardCheck, keys: ["conteo", "conteos", "contar", "ajuste", "ajustes", "diferencia"] },
  { page: "compras", to: "/app/compras/nueva", label: "Nueva orden de compra", hint: "Compra piezas a un proveedor", Icon: ShoppingCart, keys: ["orden de compra", "nueva orden", "comprar", "pedir"] },
  { page: "compras", to: "/app/compras?tab=sugerencias", label: "Sugerencias de compra", hint: "Qué conviene reponer según el stock", Icon: Lightbulb, keys: ["sugerencia", "sugerencias", "reposicion", "que comprar"] },
  { page: "caja", to: "/app/caja?tab=gastos", label: "Gastos", hint: "Solicitar, aprobar y pagar gastos", Icon: Receipt, keys: ["gasto", "gastos", "luz", "alquiler"] },
];
