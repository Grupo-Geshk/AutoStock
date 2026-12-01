# Auto Stock · Beta demostrable

Demo navegable de Auto Stock (repuestos, inventario, ventas y Caja) para Auto Repuestos y
Servicios Diógenes. Solo front, con datos ficticios. Usa el mismo sistema visual que AutoClient.

```bash
npm install
npm run dev      # http://localhost:5174
npm run build    # genera dist/ (incluye _redirects para Netlify)
```

- Los cambios se guardan en el navegador (localStorage) y se regeneran cada día.
  "Reiniciar demo" en la barra lateral vuelve al estado inicial.
- Reglas de negocio de la demo: `src/store/DemoStore.jsx`. Catálogo (categorías y campos): `src/lib/catalog.js`.
- Plan de trabajo y documentos del cliente: carpeta `fuente/` (local, fuera de git).
- Datos de la demo: `src/data/db.json` (base de datos emulada; las fechas se mueven al día actual al cargar).
