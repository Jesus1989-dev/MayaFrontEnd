import { borrarTokenDe, codigoDeProblema, esMayaMain, tokenPara } from './backend'

export interface ErrorDeCampo {
  campo: string
  mensaje: string
}

/** Error de la API con el "codigo" estable del backend (ver CodigoError.java). */
export class ApiError extends Error {
  readonly status: number
  readonly codigo: string
  readonly errores: ErrorDeCampo[]
  /** Cuerpo completo del problem+json, para propiedades propias de cada error (p. ej. "paciente"). */
  readonly datos: Record<string, unknown>

  constructor(
    status: number,
    codigo: string,
    mensaje: string,
    errores: ErrorDeCampo[] = [],
    datos: Record<string, unknown> = {},
  ) {
    super(mensaje)
    this.name = 'ApiError'
    this.status = status
    this.codigo = codigo
    this.errores = errores
    this.datos = datos
  }
}

function tokenCsrf(): string | undefined {
  return document.cookie
    .split('; ')
    .find((c) => c.startsWith('XSRF-TOKEN='))
    ?.slice('XSRF-TOKEN='.length)
}

async function aError(res: Response, url = ''): Promise<ApiError> {
  const cuerpo = await res.json().catch(() => ({}))
  // maya-main: el token venció o lo revocaron (baja, cambio de rol): se olvida para volver a pedir sesión.
  if (esMayaMain() && res.status === 401) borrarTokenDe(url)
  const codigo = esMayaMain()
    ? codigoDeProblema(cuerpo, res.status)
    : (cuerpo.codigo ?? (res.status >= 500 ? 'ERROR_INTERNO' : 'VALIDACION'))
  return new ApiError(
    res.status,
    codigo,
    cuerpo.detail ?? res.statusText,
    cuerpo.errores ?? [],
    cuerpo,
  )
}

/**
 * Dirección del backend. Vacía en la web (mismo dominio, /api por el proxy). En la app móvil (Capacitor, fase 23) el
 * portal corre en el teléfono y llama al servidor por su dominio: VITE_API_URL=https://api.tu-hospital.mx
 */
const BASE_API = (import.meta.env.VITE_API_URL as string | undefined) ?? ''

/** URL completa de la API (relativa en la web; absoluta en la app móvil). */
export const urlApi = (url: string) => (url.startsWith('/api') ? BASE_API + url : url)

async function enviar(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(urlApi(url), { credentials: BASE_API ? 'include' : 'same-origin', ...init })
  } catch {
    throw new ApiError(0, 'SIN_CONEXION', 'No hay conexión a internet.')
  }
}

/**
 * Encabezados de autenticación. Backend actual: la cookie viaja sola y las escrituras llevan el token CSRF.
 * maya-main: JWT en "Authorization: Bearer", sin CSRF (no hay cookie de sesión).
 */
async function autenticar(headers: Headers, metodo: string, url: string) {
  if (esMayaMain()) {
    const token = tokenPara(url)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    return
  }
  if (metodo !== 'GET') {
    const csrf = await asegurarTokenCsrf()
    if (csrf) headers.set('X-XSRF-TOKEN', decodeURIComponent(csrf))
  }
}

/** El backend emite la cookie XSRF-TOKEN al pedir /api/auth/csrf; se pide una sola vez si falta. */
async function asegurarTokenCsrf(): Promise<string | undefined> {
  if (!tokenCsrf()) await enviar('/api/auth/csrf', { method: 'GET' })
  return tokenCsrf()
}

async function solicitar<T>(metodo: string, url: string, cuerpo?: unknown): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  if (cuerpo !== undefined) headers.set('Content-Type', 'application/json')
  await autenticar(headers, metodo, url)

  const res = await enviar(url, {
    method: metodo,
    headers,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })

  if (!res.ok) throw await aError(res, url)
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

/** Sube un archivo como multipart/form-data (el navegador pone el Content-Type con su boundary). */
async function subir<T>(url: string, campo: string, archivo: File): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  await autenticar(headers, 'POST', url)
  const datos = new FormData()
  datos.append(campo, archivo)
  const res = await enviar(url, { method: 'POST', headers, body: datos })
  if (!res.ok) throw await aError(res, url)
  return (await res.json()) as T
}

/**
 * Envía un formulario multipart ya armado (maya-main: alta de un menor con los documentos de sus tutores en la misma
 * petición, o la foto del paciente con PUT).
 */
async function formulario<T>(metodo: 'POST' | 'PUT', url: string, datos: FormData): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  await autenticar(headers, metodo, url)
  const res = await enviar(url, { method: metodo, headers, body: datos })
  if (!res.ok) throw await aError(res, url)
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

/** Descarga un archivo con la sesión (maya-main: imágenes y PDF que piden el JWT, que un <img> no puede mandar). */
async function blob(url: string): Promise<Blob> {
  const headers = new Headers()
  await autenticar(headers, 'GET', url)
  const res = await enviar(url, { method: 'GET', headers })
  if (!res.ok) throw await aError(res, url)
  return res.blob()
}

export const api = {
  subir,
  formulario,
  blob,
  get: <T>(url: string) => solicitar<T>('GET', url),
  post: <T>(url: string, cuerpo?: unknown) => solicitar<T>('POST', url, cuerpo),
  put: <T>(url: string, cuerpo?: unknown) => solicitar<T>('PUT', url, cuerpo),
  delete: <T>(url: string) => solicitar<T>('DELETE', url),
}
