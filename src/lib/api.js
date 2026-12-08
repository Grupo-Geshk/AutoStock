// Cliente de la API de Auto Stock.
//
// Modo: el build de producción (Netlify) usa siempre el servidor; `npm run dev` abre la demo con
// datos en el navegador. VITE_BACKEND=api|demo fuerza uno u otro (por ejemplo, probar el API en local).
//
// Las llamadas van a /api en el mismo dominio: en Netlify un proxy (_redirects, generado en el
// build con API_URL) las pasa a Railway, y en local lo hace el proxy de Vite. Así la cookie de
// sesión es del mismo sitio y ningún navegador la bloquea.
export const API_MODE = import.meta.env.VITE_BACKEND ? import.meta.env.VITE_BACKEND === "api" : import.meta.env.PROD;

// Secciones que ya leen y guardan en el servidor. Las demás, con servidor, se muestran "en conexión"
// en lugar de datos de demostración. Se agregan aquí a medida que se conectan.
export const CONNECTED_PAGES = new Set(["inicio", "perfil"]);
export const isConnected = (page) => !API_MODE || CONNECTED_PAGES.has(page);
const BASE = "/api";
const DEVICE_KEY = "autostock-equipo";

let accessToken = null;
let refreshing = null;

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

async function send(path, { method = "GET", body, key, auth = true, form } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined && !form) headers["Content-Type"] = "application/json";
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (key) headers["Idempotency-Key"] = key;
  try {
    return await fetch(BASE + path, {
      method,
      headers,
      credentials: "include",
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
  } catch {
    throw new ApiError(0, "sin_conexion", "No hay conexión con el servidor. Revisa el internet e inténtalo otra vez.");
  }
}

async function parse(res) {
  if (res.status === 204) return null;
  const type = res.headers.get("content-type") || "";
  const data = type.includes("json") ? await res.json().catch(() => null) : null;
  if (res.ok) return data;
  if (res.status === 401) throw new ApiError(401, data?.code || "sesion", data?.title || "Tu sesión terminó. Vuelve a entrar.");
  if (res.status === 403) throw new ApiError(403, data?.code || "permiso", data?.title || "Tu rol no permite hacer esto.");
  if (res.status === 429) throw new ApiError(429, "demasiados", "Demasiados intentos. Espera un minuto.");
  throw new ApiError(res.status, data?.code || "error", data?.title || "Ocurrió un error en el servidor. Inténtalo otra vez.");
}

/** Pide un token nuevo con la cookie de sesión. Devuelve la persona o null si no hay sesión. */
export function refreshSession() {
  refreshing ??= (async () => {
    try {
      const res = await send("/auth/refresh", { method: "POST", auth: false });
      if (!res.ok) {
        accessToken = null;
        return null;
      }
      const r = await res.json();
      accessToken = r.accessToken;
      return r.me;
    } catch {
      return null;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

async function request(path, opts = {}) {
  // Un mismo Idempotency-Key para el reintento: si el primero sí llegó, no se duplica
  const key = opts.method && opts.method !== "GET" ? opts.key ?? newKey() : undefined;
  let res = await send(path, { ...opts, key });
  if (res.status === 401 && opts.auth !== false && (await refreshSession())) res = await send(path, { ...opts, key });
  return parse(res);
}

export const api = {
  get: (path) => request(path),
  post: (path, body = {}) => request(path, { method: "POST", body }),
  put: (path, body = {}) => request(path, { method: "PUT", body }),
  patch: (path, body = {}) => request(path, { method: "PATCH", body }),
  del: (path) => request(path, { method: "DELETE" }),
  upload: (path, file) => {
    const form = new FormData();
    form.append("file", file);
    return request(path, { method: "POST", form });
  },
};

// ---- Sesión ---------------------------------------------------------------------------------

const readDevice = () => {
  try {
    return localStorage.getItem(DEVICE_KEY);
  } catch {
    return null;
  }
};

/** Paso 1: correo y contraseña. Si es Administrador devuelve { mfaRequired, challengeId }. */
export async function login(email, password) {
  const r = await request("/auth/login", { method: "POST", auth: false, body: { email: email.trim(), password, deviceToken: readDevice() } });
  if (!r.mfaRequired) accessToken = r.accessToken;
  return r;
}

/** Paso 2 (Administradores): el código que llegó al correo. */
export async function verifyCode(challengeId, code, trustDevice) {
  const r = await request("/auth/otp", { method: "POST", auth: false, body: { challengeId, code: code.trim(), trustDevice } });
  accessToken = r.accessToken;
  if (r.deviceToken) {
    try {
      localStorage.setItem(DEVICE_KEY, r.deviceToken);
    } catch {
      /* sin almacenamiento: pedirá código la próxima vez */
    }
  }
  return r;
}

export async function supportLogin(email, password) {
  const r = await request("/auth/support/login", { method: "POST", auth: false, body: { email: email.trim(), password, deviceToken: null } });
  if (!r.mfaRequired) accessToken = r.accessToken;
  return r;
}

export async function logout() {
  try {
    await request("/auth/logout", { method: "POST", auth: false });
  } finally {
    accessToken = null;
  }
}

export const setPassword = (token, password) => request("/auth/password/set", { method: "POST", auth: false, body: { token, password } });
