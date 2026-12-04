import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { borrarToken, esMayaMain, guardarToken, tokenVigente } from '../shared/api/backend'
import { api, ApiError } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp1'
import { MENUS, type Rol, type Usuario } from '../shared/layout/menus'

type UsuarioSesionV1 = components['schemas']['UsuarioSesion']
type LoginRespuestaV1 = components['schemas']['LoginRespuesta']
type RolV1 = components['schemas']['Rol']

export interface Sesion {
  usuario: string
  nombre: string
  rol: Rol
  institucionId: number
  institucion: string
}

export interface Institucion {
  id: number
  nombre: string
}

export interface Credenciales {
  usuario: string
  contrasena: string
  institucionId: number
}

const CLAVE_SESION = ['sesion'] as const

export function aUsuario(s: Sesion): Usuario {
  return { nombre: s.nombre, rol: s.rol, institucion: s.institucion }
}

/** Pantalla con la que empieza cada rol: la primera opción de su menú. */
export function rutaInicio(rol: Rol): string {
  return MENUS[rol][0]?.ruta ?? '/'
}

/**
 * A dónde ir después de iniciar sesión. Se vuelve a la pantalla donde expiró la sesión ({@code desde}) solo si
 * pertenece al rol que entró: una opción de su menú, o una pantalla de su misma área que no es del menú de otro rol
 * (p. ej. /imagen/estudio del especialista). Así, si otra persona entra en el mismo equipo, no queda en la pantalla
 * del usuario anterior, aunque compartan área (la laboratorista no se queda en "Confirmar llegada" de recepción).
 */
export function rutaTrasIniciarSesion(rol: Rol, desde: string | undefined): string {
  if (!desde || desde === '/') return rutaInicio(rol)
  const ruta = desde.split(/[?#]/)[0]
  const enMenu = (r: Rol) => MENUS[r].some((o) => o.ruta === ruta)
  if (enMenu(rol)) return desde
  const deOtroRol = (Object.keys(MENUS) as Rol[]).some((r) => r !== rol && enMenu(r))
  const area = (r: string) => r.split('/')[1]
  return !deOtroRol && area(rutaInicio(rol)) === area(ruta) ? desde : rutaInicio(rol)
}

/** Roles de maya-main con otro nombre en el frontend; los demás se llaman igual. */
const ROL_EQUIVALENTE: Partial<Record<RolV1, Rol>> = { RADIOLOGO: 'ESPECIALISTA_IMAGEN', ADMINISTRADOR: 'ADMIN' }

/** Si alguien tiene varios roles, entra con el primero de esta lista (el del trabajo clínico antes que el de gestión). */
const PRIORIDAD: RolV1[] = [
  'MEDICO',
  'RECEPCION',
  'ENFERMERIA',
  'RECEPCION_LABORATORIO',
  'LABORATORISTA',
  'RECEPCION_GABINETE',
  'RADIOLOGO',
  'AUDITOR',
  'ADMINISTRADOR',
]

/** Sesión del frontend a partir del UsuarioSesion de maya-main ({@code GET /api/v1/auth/sesion}). */
export function aSesion(u: UsuarioSesionV1): Sesion {
  const rolV1 = PRIORIDAD.find((r) => u.roles.includes(r)) ?? u.roles[0]
  return {
    usuario: u.correo.split('@')[0],
    nombre: u.nombreCompleto,
    rol: ROL_EQUIVALENTE[rolV1] ?? (rolV1 as Rol),
    institucionId: u.institucion.id,
    institucion: u.institucion.nombre,
  }
}

async function sesionActual(): Promise<Sesion> {
  if (!esMayaMain()) return api.get<Sesion>('/api/auth/sesion')
  // Sin token no hay sesión: se responde como el 401 del backend actual para que RutaProtegida mande al login.
  if (!tokenVigente()) throw new ApiError(401, 'NO_AUTENTICADO', 'Inicia sesión.')
  return aSesion(await api.get<UsuarioSesionV1>('/api/v1/auth/sesion'))
}

async function iniciarSesion(c: Credenciales): Promise<Sesion> {
  if (!esMayaMain()) return api.post<Sesion>('/api/auth/login', c)
  const r = await api.post<LoginRespuestaV1>('/api/v1/auth/login', {
    institucionId: c.institucionId,
    identificador: c.usuario,
    contrasena: c.contrasena,
  })
  guardarToken(r.tokenAcceso, r.expiraEn)
  return aSesion(r.usuario)
}

/** maya-main no tiene cierre de sesión en el servidor: basta con olvidar el token. */
async function cerrarSesion(): Promise<void> {
  if (!esMayaMain()) return api.post<void>('/api/auth/logout')
  borrarToken()
}

export function useSesion() {
  return useQuery({
    queryKey: CLAVE_SESION,
    queryFn: sesionActual,
    retry: false,
    staleTime: Infinity,
  })
}

export function useInstituciones() {
  return useQuery({
    queryKey: ['instituciones'],
    queryFn: () => api.get<Institucion[]>(esMayaMain() ? '/api/v1/instituciones' : '/api/instituciones'),
    staleTime: Infinity,
  })
}

export function useIniciarSesion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: iniciarSesion,
    onSuccess: (sesion) => queryClient.setQueryData(CLAVE_SESION, sesion),
  })
}

export function useCerrarSesion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: cerrarSesion,
    onSettled: () => queryClient.clear(),
  })
}
