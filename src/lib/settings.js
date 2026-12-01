// Configuración del taller que AutoClient deja editar: datos del negocio, datos de
// facturación, nombres de zonas (bodegas) y estanterías, y usuarios.
// En la demo vive en el estado (localStorage). Los nombres de zonas y estantes se
// aplican a objetos compartidos para que toda la app los muestre al instante.
import { ZONES } from "@/components/ui/kit";

export const DEFAULT_SETTINGS = {
  shop: {
    tradeName: "Auto Repuestos y Servicios Diógenes",
    shortName: "Diógenes",
    // Datos fiscales y de contacto tomados de la factura de AutoClient (Auto Servicios Diógenes)
    legalName: "Auto Servicios Diógenes",
    activity: "Ventas al por menor de partes, piezas y accesorios de vehículos y automotores",
    phone: "+507 6623-8950",
    whatsapp: "+507 6623-8950",
    email: "contacto@autodiogenes.com",
    address: "Los Anastacios, Urbanización Rincón Largo, Calle Principal, Casa 2X",
    district: "Dolega",
    province: "Chiriquí",
    hours: "Lun a vie 8:00–17:30 · sáb 8:00–12:00",
  },
  billing: {
    ruc: "4-248-714",
    dv: "18",
    taxpayer: "natural",
    itbmsRegistered: true,
    itbms: 7,
    pac: "",
    branch: "0000",
    point: "001",
    invoiceSeries: "FE",
    nextInvoice: 1201,
    quoteDays: 7,
    paymentTerms: "Contado",
    footer: "Gracias por su compra. Garantía según el fabricante; conserve esta factura.",
    currency: "B/.",
  },
  // Nombres editables de las zonas (las reglas de cada zona no cambian)
  zones: {
    A: { name: "Principal", hint: "Se vende en mostrador y la usa el Taller" },
    B: { name: "Taller", hint: "Exclusiva del Taller" },
    C: { name: "Cuarentena", hint: "Devoluciones y dañados: nunca se vende" },
  },
  // Nombre de cada estantería (A-01, A-10, B-01…); lo que no tenga nombre usa el de siempre
  shelves: {},
  users: [
    { id: "u1", name: "Diógenes Ríos", role: "admin", title: "Dueño", email: "diogenes@autodiogenes.com", phone: "+507 6100-0001", active: true, lastSeen: 0 },
    { id: "u2", name: "Ernesto Ríos", role: "admin", title: "Padre del dueño", email: "ernesto@autodiogenes.com", phone: "+507 6100-0002", active: true, lastSeen: 1 },
    { id: "u3", name: "Daniela Cedeño", role: "secretaria", email: "daniela@autodiogenes.com", phone: "+507 6100-0003", active: true, lastSeen: 0 },
    { id: "u4", name: "Iván Morales", role: "mecanico", email: "ivan@autodiogenes.com", phone: "+507 6100-0004", active: true, lastSeen: 0 },
    { id: "u5", name: "Pedro Jaén", role: "mecanico", email: "pedro@autodiogenes.com", phone: "+507 6100-0005", active: true, lastSeen: 1 },
    { id: "u6", name: "Ramón Pitti", role: "mecanico", email: "ramon@autodiogenes.com", phone: "+507 6100-0006", active: true, lastSeen: 3 },
    { id: "u7", name: "Ana Quintero", role: "secretaria", email: "ana@autodiogenes.com", phone: "+507 6100-0007", active: false, lastSeen: 40 },
  ],
};

// Nombres de estantes vigentes (se llenan desde la configuración)
export const SHELF_NAMES = {};

export function applySettings(settings) {
  const zones = settings?.zones || DEFAULT_SETTINGS.zones;
  for (const k of Object.keys(ZONES)) if (zones[k]) Object.assign(ZONES[k], { name: zones[k].name || DEFAULT_SETTINGS.zones[k].name, hint: zones[k].hint || DEFAULT_SETTINGS.zones[k].hint });
  for (const k of Object.keys(SHELF_NAMES)) delete SHELF_NAMES[k];
  Object.assign(SHELF_NAMES, settings?.shelves || {});
}

// Completa una configuración guardada con los campos nuevos
export const withDefaults = (s = {}) => ({
  shop: { ...DEFAULT_SETTINGS.shop, ...s.shop },
  billing: { ...DEFAULT_SETTINGS.billing, ...s.billing },
  zones: { A: { ...DEFAULT_SETTINGS.zones.A, ...s.zones?.A }, B: { ...DEFAULT_SETTINGS.zones.B, ...s.zones?.B }, C: { ...DEFAULT_SETTINGS.zones.C, ...s.zones?.C } },
  shelves: { ...s.shelves },
  users: s.users || DEFAULT_SETTINGS.users,
});
