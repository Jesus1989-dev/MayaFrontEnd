import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { esMayaMain, hayTokenPortal } from '../shared/api/backend'
import { ApiError, api } from '../shared/api/cliente'
import * as v1 from './apiV1'

export interface SesionPaciente {
  nombre: string
  correo: string
  institucion: string
}

export interface CodigoEnviado {
  curp: string
  correoOculto: string
}

export type Relacion = 'YO' | 'TUTOR'

export interface PacientePortal {
  pacienteId: number
  nombre: string
  iniciales: string
  edad: number
  relacion: Relacion
}

export interface Inicio {
  nombre: string
  expedientes: PacientePortal[]
}

export interface ProximaCita {
  citaId: number
  inicio: string
  fin: string
  medico: string
  especialidad: string | null
  consultorio: string | null
  institucion: string
  asistenciaConfirmada: boolean
  /** maya-main: el calendario va por expediente (/portal/expedientes/{pacienteId}/citas/{citaId}/calendario). */
  pacienteId?: number
}

export interface ResultadoPortal {
  ordenId: number
  estudio: string
  tipo: 'LABORATORIO' | 'IMAGEN'
  estado: 'DISPONIBLE' | 'EN_PROCESO'
  fecha: string | null
  resumen: string
  /** Fecha y hora programadas (hora local de la institución) si el estudio aún está por realizarse. */
  programadoPara?: string | null
  indicaciones?: string | null
}

export interface ExpedientePortal {
  paciente: PacientePortal
  portalActivo: boolean
  proximaCita: ProximaCita | null
  resultados: ResultadoPortal[]
}

export interface Notificacion {
  id: number
  pacienteId: number
  tipo:
    | 'RESULTADO_LISTO'
    | 'RECORDATORIO_CITA'
    | 'RECORDATORIO_ESTUDIO'
    | 'CONFIRMACION_ESTUDIO'
    | 'CITA_REPROGRAMADA'
    | 'CITA_CANCELADA'
  titulo: string
  cuerpo: string
  citaId: number | null
  creadaEn: string
  leida: boolean
  /** El estudio de la notificación (cita programada o recordatorio). */
  ordenId: number | null
}

export interface Preferencias {
  citas: boolean
  resultados: boolean
  /** maya-main: recordatorio dos horas antes, además del de un día antes (respuesta de producto 6a). */
  dosHorasAntes?: boolean
}

const CLAVE_SESION = ['paciente', 'sesion'] as const

export function useSesionPaciente() {
  return useQuery({
    queryKey: CLAVE_SESION,
    queryFn: () => {
      if (!esMayaMain()) return api.get<SesionPaciente>('/api/paciente/auth/sesion')
      // Sin token del portal no hay sesión: como el 401 del backend actual, para que el portal mande a entrar.
      if (!hayTokenPortal()) return Promise.reject(new ApiError(401, 'NO_AUTENTICADO', 'Inicia sesión.'))
      return v1.sesion()
    },
    retry: false,
    staleTime: 60_000,
  })
}

export function useEntrar() {
  const queryClient = useQueryClient()
  return useMutation({
    // Con maya-main se entra con la CURP: el campo «correo» de la pantalla lleva la CURP.
    mutationFn: (datos: { correo: string; contrasena: string }) =>
      esMayaMain() ? v1.entrar(datos.correo, datos.contrasena) : api.post<SesionPaciente>('/api/paciente/auth/login', datos),
    onSuccess: (sesion) => queryClient.setQueryData(CLAVE_SESION, sesion),
  })
}

export function useRegistro() {
  return useMutation({
    mutationFn: (datos: { curp: string; correo: string; contrasena: string; aceptaAviso: boolean }) =>
      esMayaMain() ? v1.registrar(datos) : api.post<CodigoEnviado>('/api/paciente/auth/registro', datos),
  })
}

export function useVerificar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (datos: { curp: string; codigo: string }) =>
      esMayaMain() ? v1.verificar(datos.curp, datos.codigo) : api.post<SesionPaciente>('/api/paciente/auth/verificacion', datos),
    onSuccess: (sesion) => queryClient.setQueryData(CLAVE_SESION, sesion),
  })
}

export function useReenviar() {
  return useMutation({
    mutationFn: (curp: string) => (esMayaMain() ? v1.reenviar(curp) : api.post<CodigoEnviado>('/api/paciente/auth/reenvio', { curp })),
  })
}

export function useSalir() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => (esMayaMain() ? v1.salir() : api.post<void>('/api/auth/logout')),
    onSettled: () => queryClient.clear(),
  })
}

export function useInicio() {
  return useQuery({ queryKey: ['paciente', 'inicio'], queryFn: () => (esMayaMain() ? v1.inicio() : api.get<Inicio>('/api/paciente/inicio')) })
}

export function useExpediente(pacienteId: number | null) {
  return useQuery({
    queryKey: ['paciente', 'expediente', pacienteId],
    queryFn: () =>
      esMayaMain() && pacienteId !== null
        ? v1.expediente(pacienteId)
        : api.get<ExpedientePortal>(`/api/paciente/expedientes/${pacienteId}`),
    enabled: pacienteId !== null,
  })
}

/** Se consulta cada minuto: así la PWA avisa de los nuevos mientras está abierta. */
export function useNotificaciones() {
  return useQuery({
    queryKey: ['paciente', 'notificaciones'],
    // En maya-main la campana trae los avisos enviados a la cuenta; en el backend viejo, los del portal.
    queryFn: () => (esMayaMain() ? v1.notificaciones() : api.get<Notificacion[]>('/api/paciente/notificaciones')),
    refetchInterval: 60_000,
  })
}

export function useMarcarLeidas() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => (esMayaMain() ? v1.marcarNotificacionesLeidas() : api.post<void>('/api/paciente/notificaciones/leidas')),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['paciente', 'notificaciones'] }),
  })
}

export function usePreferencias() {
  return useQuery({
    queryKey: ['paciente', 'preferencias'],
    queryFn: () => (esMayaMain() ? v1.preferencias() : api.get<Preferencias>('/api/paciente/preferencias')),
  })
}

export function useCambiarPreferencias() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (p: Preferencias) => (esMayaMain() ? v1.cambiarPreferencias(p) : api.put<Preferencias>('/api/paciente/preferencias', p)),
    onSuccess: (p) => queryClient.setQueryData(['paciente', 'preferencias'], p),
  })
}

export const urlPdf = (pacienteId: number, ordenId: number, descargar: boolean, tipo: 'LABORATORIO' | 'IMAGEN' = 'LABORATORIO') =>
  esMayaMain()
    ? v1.urlPdf(pacienteId, ordenId, tipo, descargar)
    : `/api/paciente/expedientes/${pacienteId}/estudios/${ordenId}/pdf${descargar ? '?descargar=true' : ''}`

export const urlIcs = (citaId: number, pacienteId?: number) =>
  esMayaMain() && pacienteId !== undefined ? v1.urlIcs(pacienteId, citaId) : `/api/paciente/citas/${citaId}/calendario.ics`

/** .ics de un estudio programado (solo maya-main). */
export const urlIcsEstudio = (pacienteId: number, tipo: 'LABORATORIO' | 'IMAGEN', ordenId: number) =>
  v1.urlIcsEstudio(pacienteId, tipo, ordenId)

/** Buzón de prueba (solo en desarrollo): el último código enviado a la cuenta de esa CURP. */
export async function codigoDelBuzon(curp: string): Promise<string | null> {
  const correos = await api.get<{ cuerpo: string }[]>(`/api/dev/buzon?curp=${encodeURIComponent(curp)}`)
  return correos[0]?.cuerpo.match(/\d{6}/)?.[0] ?? null
}
