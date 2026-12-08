import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "fs";
import path from "path";

// API_URL: dirección pública del API en Railway (https://…up.railway.app), sin / al final.
// En Netlify se convierte en un proxy /api/* → API_URL/api/* dentro de _redirects, así el front y
// el API comparten dominio (sin CORS y con la cookie de sesión del mismo sitio).
function netlifyApiProxy(apiUrl) {
  return {
    name: "autostock-netlify-api-proxy",
    apply: "build",
    closeBundle() {
      const file = path.resolve(__dirname, "dist/_redirects");
      const spa = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "/*    /index.html   200\n";
      const proxy = apiUrl ? `/api/*  ${apiUrl.replace(/\/+$/, "")}/api/:splat  200\n` : "";
      fs.writeFileSync(file, proxy + spa);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  // Producción usa el servidor salvo que se pida la demo a propósito (VITE_BACKEND=demo)
  if (mode === "production" && env.VITE_BACKEND !== "demo" && !env.API_URL)
    throw new Error("Falta API_URL (la dirección del API en Railway). Para publicar la demo usa VITE_BACKEND=demo.");
  return {
    plugins: [react(), tailwindcss(), netlifyApiProxy(env.API_URL)],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
    // En local, /api va al API corriendo con `dotnet run` (o al de Railway con API_URL)
    server: {
      port: 5174,
      proxy: { "/api": { target: env.API_URL || "http://localhost:5285", changeOrigin: true, secure: true } },
    },
  };
});
