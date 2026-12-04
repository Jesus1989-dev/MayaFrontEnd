/**
 * Qué backend usa el frontend durante la migración (fase 1 del plan de COMPARACION-BACKENDS-Y-PLAN-DE-MIGRACION.md).
 *
 * - `maya-main` (**por defecto** desde el 04/12): el backend oficial (`maya-main/backend`, puerto 8081), con
 *   `/api/v1`, JWT y `problem+json`.
 * - `actual`: el backend viejo de este repositorio (`backend/`, puerto 8080), con cookie de sesión y CSRF. Solo con
 *   VITE_BACKEND=actual (`npm run dev:actual` usa `.env.actual`), mientras se retira.
 *
 * Se lee en cada llamada para que las pruebas puedan cambiarlo con `vi.stubEnv`.
 */
export type Backend = 'actual' | 'maya-main'

export function backend(): Backend {
  return import.meta.env.VITE_BACKEND === 'actual' ? 'actual' : 'maya-main'
}

export const esMayaMain = () => backend() === 'maya-main'

/**
 * Token JWT del personal en sessionStorage: sobrevive a recargar la página (como la cookie del backend actual) y se
 * borra al cerrar la pestaña. No va en localStorage, para que no quede guardado en el equipo.
 */
const CLAVE_TOKEN = 'maya:token-personal'
/** El portal tiene su propio token: el del personal no sirve en /portal ni al revés (regla de maya-main). */
const CLAVE_TOKEN_PORTAL = 'maya:token-portal'

/** Clave del token que corresponde a una ruta: el del portal para /api/v1/portal/**, el del personal para lo demás. */
const claveDe = (url: string) => (url.startsWith('/api/v1/portal') ? CLAVE_TOKEN_PORTAL : CLAVE_TOKEN)

interface TokenGuardado {
  valor: string
  expira: number
}

function leerToken(clave = CLAVE_TOKEN): TokenGuardado | null {
  try {
    const crudo = sessionStorage.getItem(clave)
    return crudo ? (JSON.parse(crudo) as TokenGuardado) : null
  } catch {
    return null
  }
}

export function guardarToken(valor: string, expiraEn: string) {
  sessionStorage.setItem(CLAVE_TOKEN, JSON.stringify({ valor, expira: new Date(expiraEn).getTime() }))
}

export function borrarToken() {
  sessionStorage.removeItem(CLAVE_TOKEN)
}

/** El rol del token del personal (claim `rol` del JWT), o null sin sesión. Solo para no pedir lo que el rol no ve. */
export function rolDelToken(): string | null {
  const token = tokenVigente()
  if (!token) return null
  try {
    const carga = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return (JSON.parse(atob(carga)) as { rol?: string }).rol ?? null
  } catch {
    return null
  }
}

/** El token vigente, o null si no hay o ya venció (maya-main no tiene renovación: al vencer se vuelve a entrar). */
export function tokenVigente(ahora = Date.now(), clave = CLAVE_TOKEN): string | null {
  const token = leerToken(clave)
  if (!token) return null
  if (token.expira <= ahora) {
    sessionStorage.removeItem(clave)
    return null
  }
  return token.valor
}

/** Token que se manda a una ruta de la API (el del portal o el del personal). */
export const tokenPara = (url: string) => tokenVigente(Date.now(), claveDe(url))

/** Se olvida el token de esa ruta (por ejemplo, tras un 401). */
export const borrarTokenDe = (url: string) => sessionStorage.removeItem(claveDe(url))

export function guardarTokenPortal(valor: string, expiraEn: string) {
  sessionStorage.setItem(CLAVE_TOKEN_PORTAL, JSON.stringify({ valor, expira: new Date(expiraEn).getTime() }))
}

export function borrarTokenPortal() {
  sessionStorage.removeItem(CLAVE_TOKEN_PORTAL)
}

export const hayTokenPortal = () => tokenVigente(Date.now(), CLAVE_TOKEN_PORTAL) !== null

/**
 * Códigos de maya-main (`type: urn:maya:error:<codigo>`) que tienen otro nombre en el frontend. El resto se pasa a
 * MAYÚSCULAS_CON_GUIONES (por ejemplo, `horario-ocupado` → `HORARIO_OCUPADO`, que ya coincide).
 */
const EQUIVALENTES: Record<string, string> = {
  'credenciales-incorrectas': 'CREDENCIALES_INVALIDAS',
  'datos-invalidos': 'VALIDACION',
  'error-servidor': 'ERROR_INTERNO',
  'curp-repetida': 'PACIENTE_DUPLICADO',
  'nota-firmada': 'DOCUMENTO_FIRMADO',
}

/** Código estable del frontend a partir de un ProblemDetail de maya-main. */
export function codigoDeProblema(cuerpo: { type?: unknown }, status: number): string {
  const tipo = typeof cuerpo.type === 'string' ? cuerpo.type : ''
  const codigo = tipo.startsWith('urn:maya:error:') ? tipo.slice('urn:maya:error:'.length) : ''
  if (!codigo) return status >= 500 ? 'ERROR_INTERNO' : 'VALIDACION'
  return EQUIVALENTES[codigo] ?? codigo.toUpperCase().replaceAll('-', '_')
}
