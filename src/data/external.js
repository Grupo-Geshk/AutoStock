// Catálogo externo simulado. En producción esto vendría de la API de un catálogo
// o de los sitios donde se compra; aquí se arma de forma determinista a partir
// del catálogo del taller, más algunas piezas que no tenemos.

export const SOURCES = [
  { id: "istmo", name: "Distribuidora Istmo", origin: "Local", days: [1, 2], factor: 0.96 },
  { id: "zl", name: "Importadora Zona Libre", origin: "Zona Libre de Colón", days: [3, 5], factor: 0.84 },
  { id: "usa", name: "PartsHub USA", origin: "EE. UU.", days: [8, 12], factor: 0.72 },
  { id: "mkt", name: "Proveedor no registrado", origin: "Marketplace", days: [4, 7], factor: 0.88 },
];

const EXTRAS = [
  { name: "Sensor de oxígeno", brand: "Bosch", category: "Eléctrico", oem: "89465-0K200", fitment: ["Toyota Hilux 2016–2022"], cost: 48 },
  { name: "Bomba de combustible", brand: "Denso", category: "Combustible", oem: "23220-0T020", fitment: ["Toyota Corolla 2014–2019"], cost: 62.5 },
  { name: "Amortiguador delantero", brand: "KYB", category: "Suspensión", oem: "339274", fitment: ["Hyundai Tucson 2016–2020"], cost: 41 },
  { name: "Bobina de encendido", brand: "NGK", category: "Encendido", oem: "U5160", fitment: ["Nissan Sentra 2013–2019"], cost: 27.8 },
  { name: "Termostato", brand: "Gates", category: "Enfriamiento", oem: "1305A101", fitment: ["Mitsubishi L200 2015–2022"], cost: 14.2 },
  { name: "Radiador", brand: "Koyorad", category: "Enfriamiento", oem: "16400-0L160", fitment: ["Toyota Hilux 2012–2015"], cost: 145 },
];

const round = (n) => Math.round(n * 100) / 100;

function offersFor(seed, base) {
  return SOURCES.map((s, i) => {
    if ((seed + i) % 4 === 3) return null;
    const jitter = 1 + (((seed * 7 + i * 13) % 11) - 5) / 100;
    return {
      source: s,
      cost: round(base * s.factor * jitter),
      stock: (seed * 3 + i * 5) % 37,
      days: s.days[(seed + i) % 2],
      hoursAgo: ((seed + i * 3) % 20) + 1,
    };
  })
    .filter(Boolean)
    .sort((a, b) => a.cost - b.cost);
}

export function externalCatalog(products) {
  const own = products.map((p) => {
    const n = parseInt(p.id.slice(1), 10) || 0;
    return {
      id: `x-${p.id}`,
      name: p.name,
      brand: p.brand,
      category: p.category,
      oem: p.oem[0] || p.sku,
      codes: [...p.oem, ...p.alt],
      fitment: p.compat.slice(0, 3).map((c) => `${c.make} ${c.model} ${c.years}`),
      offers: offersFor(n, p.cost),
      productId: p.id,
    };
  });
  const extra = EXTRAS.map((e, i) => ({
    id: `x-e${i + 1}`,
    ...e,
    codes: [e.oem],
    offers: offersFor(i + 50, e.cost),
    productId: null,
  }));
  return [...own, ...extra];
}
