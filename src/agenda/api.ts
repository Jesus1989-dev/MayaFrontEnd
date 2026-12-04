import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
  cita: VistaCita | null
}

export interface Agenda {
  fecha: string
  medico: Medico
  horarios: Espacio[]
}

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

export function useAgenda(medicoId: number | null, fecha: string) {
  return useQuery({
    queryKey: ['agenda', medicoId, fecha],
    queryFn: () =>
      esMayaMain() && medicoId !== null
        ? v1.agenda(medicoId, fecha)
        : api.get<Agenda>(`/api/agenda?medicoId=${medicoId}&fecha=${fecha}`),
    enabled: medicoId !== null && fecha !== '',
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
    onSuccess: (cita) => queryClient.invalidateQueries({ queryKey: ['agenda', cita.medicoId, cita.fecha] }),
  })
}
