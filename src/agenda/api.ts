import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { esMayaMain } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import * as pacientesV1 from '../pacientes/apiV1'
import * as v1 from './apiV1'
import type { PacienteResumen } from '../pacientes/api'

export type TipoCita = 'PRIMERA_VEZ' | 'SUBSECUENTE'
export type EstadoCita =
  | 'PROGRAMADA'
  | 'LLEGO'
  | 'EN_CONSULTA'
  | 'ATENDIDA'
  | 'NO_SE_PRESENTO'
  | 'CANCELADA'

export const TIPOS_CITA: Record<TipoCita, string> = { PRIMERA_VEZ: 'Primera vez', SUBSECUENTE: 'Subsecuente' }

export interface Medico {
  id: number
  nombre: string
  especialidad: string | null
  /** maya-main: recepción y enfermería que atienden su consultorio (confirman la llegada); vacío, el médico. */
  confirmanLlegada?: string[]
  /** maya-main: quien consulta atiende el consultorio de este médico. */
  loAtiendes?: boolean
}

/**
 * Quién confirma la llegada de las citas del médico (revisión del 07/12: una recepción agendaba con un médico ajeno y
 * luego no encontraba la cita para confirmar la llegada). Null con el backend actual, que no lo informa.
 */
export function quienConfirmaLlegada(medico: Medico): string | null {
  if (!medico.confirmanLlegada) return null
  if (medico.loAtiendes) return 'Tú confirmas su llegada en «Citas del consultorio».'
  if (medico.confirmanLlegada.length === 0) return `La llegada la confirma ${medico.nombre} en «Mis citas de hoy».`
  return `La llegada la confirma su consultorio: ${medico.confirmanLlegada.join(', ')}.`
}

export interface VistaCita {
  id: number
  pacienteId: number
  paciente: string
  numeroExpediente: string
  medicoId: number
  fecha: string
  hora: string
  tipo: TipoCita
  motivo: string
  estado: EstadoCita
  /** El paciente confirmó su asistencia desde el portal. */
  asistenciaConfirmada?: boolean
}

export interface Espacio {
  hora: string
  estado: 'DISPONIBLE' | 'OCUPADO'
  /** maya-main: estado de la cita que ocupa el espacio (sin decir de quién es); null si está libre. */
  estadoCita?: EstadoCita | null
  cita: VistaCita | null
}

export interface Agenda {
  fecha: string
  medico: Medico
  horarios: Espacio[]
  /** maya-main: minutos de cada espacio (según el tipo de cita pedido). */
  duracionMinutos?: number
}

/** Duración de cada tipo de cita (reunión con el cliente del 04/12); la define el backend en maya.citas.duracion. */
export const DURACION_TIPO: Record<TipoCita, string> = { PRIMERA_VEZ: '20 min', SUBSECUENTE: '15 min' }

export interface SolicitudCita {
  pacienteId: number
  medicoId: number
  fecha: string
  hora: string
  motivo: string
  tipo: TipoCita | null
}

/** Fecha de hoy (hora del equipo) en formato yyyy-mm-dd. */
export function hoyIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** El día siguiente a una fecha yyyy-mm-dd, en el mismo formato. */
export function diaSiguiente(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00`)
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function useMedicos() {
  return useQuery({
    queryKey: ['medicos'],
    queryFn: () => (esMayaMain() ? v1.medicos() : api.get<Medico[]>('/api/medicos')),
    staleTime: 5 * 60_000,
  })
}

const consultaAgenda = (medicoId: number | null, fecha: string, tipo?: TipoCita) => ({
  queryKey: ['agenda', medicoId, fecha, tipo ?? null],
  queryFn: () =>
    esMayaMain() && medicoId !== null
      ? v1.agenda(medicoId, fecha, tipo)
      : api.get<Agenda>(`/api/agenda?medicoId=${medicoId}&fecha=${fecha}`),
  enabled: medicoId !== null && fecha !== '',
})

/** Agenda del día; con `tipo`, los horarios duran lo de ese tipo de cita (maya-main). */
export function useAgenda(medicoId: number | null, fecha: string, tipo?: TipoCita) {
  return useQuery(consultaAgenda(medicoId, fecha, tipo))
}

/** Agendas del día de varios médicos, para la opción «Todos» (pacientes sin médico familiar asignado). */
export function useAgendas(medicoIds: number[], fecha: string, tipo?: TipoCita) {
  return useQueries({ queries: medicoIds.map((id) => consultaAgenda(id, fecha, tipo)) })
}

/** Tipo que tendría una cita «automática» del paciente (maya-main): subsecuente si ya tiene médico de seguimiento. */
export function useTipoAutomatico(pacienteId: number | null, medicoId: number | null = null) {
  return useQuery({
    queryKey: ['tipo-automatico', pacienteId ?? 0, medicoId ?? 0],
    queryFn: () => v1.tipoAutomatico(pacienteId!, medicoId),
    enabled: pacienteId !== null && esMayaMain(),
  })
}

export function usePaciente(id: number | null) {
  return useQuery({
    queryKey: ['pacientes', id],
    queryFn: () =>
      esMayaMain() && id !== null ? pacientesV1.obtener(id) : api.get<PacienteResumen>(`/api/pacientes/${id}`),
    enabled: id !== null,
  })
}

export function useAgendarCita() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (solicitud: SolicitudCita) =>
      esMayaMain() ? v1.crear(solicitud) : api.post<VistaCita>('/api/citas', solicitud),
    onSuccess: (cita) => {
      void queryClient.invalidateQueries({ queryKey: ['agenda', cita.medicoId, cita.fecha] })
      void queryClient.invalidateQueries({ queryKey: ['citas-proximas', cita.pacienteId] })
    },
  })
}

/** Citas próximas del paciente (maya-main), para cambiar una a ficha. */
export function useProximasCitas(pacienteId: number | null) {
  return useQuery({
    queryKey: ['citas-proximas', pacienteId ?? 0],
    queryFn: () => v1.proximasDePaciente(pacienteId!),
    enabled: pacienteId !== null && esMayaMain(),
  })
}

/** Pasa una cita futura al primer horario libre de hoy: se vuelve ficha. */
export function useCambiarAFicha() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (cita: VistaCita) => v1.cambiarAFicha(cita),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agenda'] })
      queryClient.invalidateQueries({ queryKey: ['citas-proximas'] })
    },
  })
}
