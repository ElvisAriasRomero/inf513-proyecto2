/** Cliente HTTP de la API Laravel: agrega el token de Sanctum y traduce los errores de validación. */
import type { Paginado, Sesion } from './tipos';

const CLAVE_SESION = 'tvu_sesion';
const oyentes = new Set<() => void>();

export class ErrorApi extends Error {
  constructor(public estado: number, public datos: Record<string, unknown>) {
    super(mensajeDeError(datos, estado));
  }

  /** Errores por campo ({ errors: { email: ['...'] } } de Laravel), para mostrarlos debajo de cada input. */
  get campos(): Record<string, string> {
    const errores = (this.datos?.errors ?? {}) as Record<string, string[] | string>;
    return Object.fromEntries(Object.entries(errores).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  }
}

function mensajeDeError(datos: Record<string, unknown>, estado: number): string {
  if (estado === 0) return 'No se pudo conectar con el servidor.';
  if (estado === 422) {
    // Laravel arma "Primer error (and 2 more errors)": se muestra solo el primero y los demás van bajo cada campo
    const errores = Object.values((datos?.errors ?? {}) as Record<string, string[]>);
    return errores.length > 1 ? 'Revise los datos del formulario.' : String(errores[0]?.[0] ?? datos?.message ?? 'Revise los datos.');
  }
  if (typeof datos?.message === 'string' && datos.message) return datos.message;
  return estado >= 500 ? 'Error del servidor. Intente nuevamente.' : `Error ${estado}`;
}

// ---------------------------------------------------------------------------
// Sesión guardada en el navegador
// ---------------------------------------------------------------------------
export function leerSesion(): Sesion | null {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE_SESION) ?? 'null');
    return s?.token && s.usuario ? s : null;   // algo dañado o incompleto no cuenta como sesión
  } catch {
    return null;
  }
}

export function guardarSesion(sesion: Sesion | null): void {
  try {
    if (sesion) localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
    else localStorage.removeItem(CLAVE_SESION);
  } catch {
    /* modo privado: la sesión dura lo que la pestaña */
  }
  oyentes.forEach((f) => f());
}

export function alCambiarSesion(f: () => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

// ---------------------------------------------------------------------------
// Peticiones
// ---------------------------------------------------------------------------
type Cuerpo = Record<string, unknown> | FormData | undefined;

export async function pedir<T>(metodo: string, ruta: string, cuerpo?: Cuerpo): Promise<T> {
  const sesion = leerSesion();
  const cabeceras: Record<string, string> = { Accept: 'application/json' };
  if (sesion?.token) cabeceras.Authorization = `Bearer ${sesion.token}`;
  if (cuerpo && !(cuerpo instanceof FormData)) cabeceras['Content-Type'] = 'application/json';   // FormData pone su propio tipo

  let respuesta: Response;
  try {
    respuesta = await fetch(`${import.meta.env.BASE_URL}api${ruta}`, { method: metodo, headers: cabeceras, body: cuerpo instanceof FormData ? cuerpo : cuerpo ? JSON.stringify(cuerpo) : undefined });
  } catch {
    throw new ErrorApi(0, {});
  }

  if (respuesta.status === 401 && sesion) guardarSesion(null);   // token vencido o revocado
  if (respuesta.status === 204) return undefined as T;
  const tipo = respuesta.headers.get('Content-Type') ?? '';
  const datos = tipo.includes('json') ? await respuesta.json() : {};
  if (!respuesta.ok) throw new ErrorApi(respuesta.status, datos);
  return datos as T;
}

export const api = {
  get: <T>(ruta: string) => pedir<T>('GET', ruta),
  post: <T>(ruta: string, cuerpo?: Cuerpo) => pedir<T>('POST', ruta, cuerpo ?? {}),
  put: <T>(ruta: string, cuerpo: Cuerpo) => pedir<T>('PUT', ruta, cuerpo),
  delete: <T>(ruta: string) => pedir<T>('DELETE', ruta),
};

/** Construye ?a=1&b=2 omitiendo los valores vacíos. */
export function consulta(parametros: Record<string, unknown>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(parametros)) {
    if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  }
  const texto = p.toString();
  return texto ? `?${texto}` : '';
}

/** Lista paginada de Laravel o arreglo simple: siempre { data, total, per_page }. */
export async function listar<T>(ruta: string): Promise<Paginado<T>> {
  const datos = await api.get<Paginado<T> | T[]>(ruta);
  return Array.isArray(datos) ? { data: datos, total: datos.length, per_page: Math.max(datos.length, 1), current_page: 1, last_page: 1 } : datos;
}

/** Todos los registros de un listado (para selects). */
export const listarTodo = <T>(ruta: string) => listar<T>(ruta).then((d) => d.data);

/** Archivos subidos ("/storage/...") van bajo la carpeta donde corre el sistema (en el servidor, /inf513/grupo13sc/proyecto2/). */
export const recurso = (ruta: unknown) => {
  const r = String(ruta ?? '');
  return r.startsWith('/storage/') ? import.meta.env.BASE_URL + r.slice(1) : r;
};
