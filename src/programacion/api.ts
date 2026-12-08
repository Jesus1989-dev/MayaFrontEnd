import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Diagnostico } from '../consulta/api'
import type { EstadoOrden } from '../laboratorio/api'
import { esMayaMain } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import * as v1 from './apiV1'
import type { Prioridad } from '../solicitud/api'

export type TipoEstudio = 'LABORATORIO' | 'IMAGEN'

export interface Pendiente {
  id: number
  folio: string
  creadaEn: string
  prioridad: Prioridad
  pacienteId: number
  paciente: string
  expediente: string
  medico: string
  estudios: string[]
  motivoUrgencia: string | null
  /** Algún estudio regresó porque no procedió en laboratorio o imagen: hay que reprogramarlo. */
  noProcedio: boolean
}

/** El último "No procede estudio" de una orden que volvió a "Por programar". */
export interface NoProcede {
  causa: string
  motivo: string
  fechaEstimada: string | null
  registradoEn: string
}

export interface VistaEstudio {
  ordenId: number
  folio: string
  codigo: string
  estudio: string
  tipo: TipoEstudio
  area: string
  prioridad: Prioridad
  preparacion: string
  estado: EstadoOrden
  estadoEtiqueta: string
  fecha: string | null
  hora: string | null
  lugar: string | null
  noProcede: NoProcede | null
}

export interface SalaEstudio {
  id: number
  clave: string
  equipo: string
  disponible: boolean
}

export interface BloqueLaboratorio {
  ordenes: number[]
  estudios: string[]
  modulos: string[]
  ayunoHoras: number | null
  indicaciones: string
  hayUrgenteSinCita: boolean
  propuesta: { fecha: string; lugar: string; hora: string | null }
  /** Algún estudio de laboratorio por programar es urgente. */
  urgente: boolean
  /** Es urgente y hoy ya no hay horarios de laboratorio (mockup 01 del módulo 3). */
  sinHorarioHoy: boolean
}

export interface BloqueImagen {
  ordenId: number
  folio: string
  estudio: string
  modalidad: string | null
  prioridad: Prioridad
  salas: SalaEstudio[]
  indicaciones: string | null
  sinHorarioHoy: boolean
  propuesta: { fecha: string; salaId: number; hora: string } | null
}

export interface VistaSolicitudProgramar {
  id: number
  folio: string
  creadaEn: string
  prioridad: Prioridad
  motivoUrgencia: string | null
  diagnostico: Diagnostico | null
  /** maya-main no manda la edad ni la CURP en las órdenes de imagen: entonces van en null y vacía. */
  paciente: { id: number; nombre: string; edad: number | null; expediente: string; curp: string }
  medico: string
  especialidad: string | null
  estudios: VistaEstudio[]
  laboratorio: BloqueLaboratorio | null
  imagen: BloqueImagen[]
  hoy: string
}

export interface Horario {
  hora: string
  ocupado: boolean
  pasado: boolean
}

export interface Programa {
  laboratorio: { fecha: string; lugar: string; hora: string | null; urgencias?: boolean } | null
  imagen: { ordenId: number; fecha: string; salaId: number; hora: string | null; urgencias?: boolean }[]
}

export interface Programado {
  ordenId: number
  estudio: string
  fecha: string
  hora: string | null
  lugar: string | null
  indicaciones: string | null
}

export interface ResultadoProgramacion {
  programados: Programado[]
  pacienteConCorreo: boolean
}

const CLAVE = ['programacion'] as const

export function usePendientes() {
  return useQuery({
    queryKey: [...CLAVE, 'pendientes'],
    queryFn: () => (esMayaMain() ? v1.pendientes() : api.get<Pendiente[]>('/api/programacion/solicitudes')),
  })
}

export function useSolicitudProgramar(id: number | null) {
  return useQuery({
    queryKey: [...CLAVE, 'solicitud', id],
    queryFn: () =>
      esMayaMain() && id != null ? v1.solicitud(id) : api.get<VistaSolicitudProgramar>(`/api/programacion/solicitudes/${id}`),
    enabled: id != null,
  })
}

/** Horarios del día: por módulo de toma (laboratorio) o por sala (imagen). */
export function useHorarios(
  tipo: TipoEstudio,
  fecha: string,
  opciones: { lugar?: string; sala?: number | null; orden?: number },
) {
  const params = new URLSearchParams({ tipo, fecha })
  if (opciones.lugar) params.set('lugar', opciones.lugar)
  if (opciones.sala != null) params.set('sala', String(opciones.sala))
  if (opciones.orden != null) params.set('orden', String(opciones.orden))
  const listo = Boolean(fecha) && (tipo === 'LABORATORIO' ? Boolean(opciones.lugar) : opciones.sala != null || esMayaMain())
  return useQuery({
    queryKey: [...CLAVE, 'horarios', params.toString()],
    queryFn: () =>
      esMayaMain()
        ? v1.horarios(tipo, fecha, { orden: opciones.orden, sala: opciones.sala })
        : api.get<{ fecha: string; horarios: Horario[] }>(`/api/programacion/horarios?${params}`),
    enabled: listo,
  })
}

export function useProgramar(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (programa: Programa) =>
      esMayaMain() ? v1.programar(id, programa) : api.post<ResultadoProgramacion>(`/api/programacion/solicitudes/${id}`, programa),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE }),
  })
}

/** Estudio urgente sin horario hoy: avisa al médico que lo pidió. Las órdenes de laboratorio e imagen no comparten ids. */
export function useAvisarSinHorario() {
  return useMutation({
    mutationFn: ({ ordenId, area }: { ordenId: number; area: 'LABORATORIO' | 'IMAGEN' }) =>
      esMayaMain() ? v1.avisarSinHorario(area, ordenId) : api.post<void>(`/api/programacion/ordenes/${ordenId}/sin-horario`),
  })
}

// ---- Agenda de estudios (mockups 01 y 06 del módulo 3) ----

export interface FilaAgendaEstudios {
  clave: string
  /** "08:20", o "Sin cita" (biometría urgente) o "Urgencias" (turno de urgencias). */
  hora: string
  pacienteId: number
  paciente: string
  expediente: string
  estudios: string[]
  lugar: string | null
  prioridad: Prioridad
  motivoUrgencia: string | null
  estado: EstadoOrden
  estadoEtiqueta: string
  asistenciaConfirmada: boolean
}

export interface AgendaEstudios {
  fecha: string
  area: TipoEstudio
  filas: FilaAgendaEstudios[]
}

export function useAgendaEstudios(fecha: string) {
  return useQuery({
    queryKey: [...CLAVE, 'agenda', fecha],
    queryFn: () =>
      esMayaMain() ? v1.agenda(fecha) : api.get<AgendaEstudios>(`/api/programacion/agenda${fecha ? `?fecha=${fecha}` : ''}`),
  })
}
