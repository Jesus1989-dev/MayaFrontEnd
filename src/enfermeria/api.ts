import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { EstadoCita, TipoCita, VistaCita } from '../agenda/api'
import * as citasV1 from '../agenda/apiV1'
import { esMayaMain } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import * as v1 from './apiV1'

export interface CitaDelDia {
  id: number
  hora: string
  pacienteId: number
  paciente: string
  numeroExpediente: string
  curp: string
  medicoId: number
  medico: string
  tipo: TipoCita
  motivo: string
  estado: EstadoCita
  /** La cita ya tiene nota firmada: no se captura somatometría y cuenta como atendida. */
  notaFirmada?: boolean
}

export type Signo =
  | 'PRESION_SISTOLICA'
  | 'PRESION_DIASTOLICA'
  | 'FRECUENCIA_CARDIACA'
  | 'FRECUENCIA_RESPIRATORIA'
  | 'SATURACION_OXIGENO'
  | 'TEMPERATURA'
  | 'PESO'
  | 'TALLA'
  | 'IMC'

export type EstadoMedicion = 'NORMAL' | 'ALTO' | 'BAJO' | 'SIN_REFERENCIA'

export interface Referencia {
  signo: Signo
  nombre: string
  unidad: string
  /** Nombre del campo en la solicitud (null para el IMC, que se calcula). */
  campo: keyof SolicitudSignos | null
  minimo: number | null
  maximo: number | null
  /** Se puede dejar vacío (frecuencia respiratoria y temperatura en maya-main, etapa 4 de la historia clínica). */
  opcional?: boolean
}

export interface Medicion {
  signo: Signo
  nombre: string
  valor: number
  unidad: string
  referencia: string | null
  estado: EstadoMedicion
}

export interface SolicitudSignos {
  pesoKg: number
  tallaM: number
  sistolica: number
  diastolica: number
  frecuenciaCardiaca: number
  saturacionOxigeno: number
  temperatura: number
  frecuenciaRespiratoria?: number | null
}

export interface VistaSomatometria {
  citaId: number
  pacienteId: number
  mediciones: Medicion[]
  imc: number
  resumen: string
  fechaRegistro: string
}

export const ESTADOS_CITA: Record<EstadoCita, { texto: string; tono: string }> = {
  PROGRAMADA: { texto: 'Por llegar', tono: 'aviso' },
  LLEGO: { texto: 'Llegó', tono: 'exito' },
  EN_CONSULTA: { texto: 'En consulta', tono: 'acento' },
  ATENDIDA: { texto: 'Atendida', tono: 'neutro' },
  NO_SE_PRESENTO: { texto: 'No se presentó', tono: 'neutro' },
  CANCELADA: { texto: 'Cancelada', tono: 'neutro' },
}

/** Estado de un valor contra su referencia, igual que Signo.evaluar en el backend. */
export function evaluar(ref: Referencia, valor: number): EstadoMedicion {
  if (ref.minimo === null || ref.maximo === null) return 'SIN_REFERENCIA'
  if (valor < ref.minimo) return 'BAJO'
  return valor > ref.maximo ? 'ALTO' : 'NORMAL'
}

/** Peso / talla², con un decimal (como SignosVitales.imc en el backend). */
export function calcularImc(pesoKg: number, tallaM: number): number | null {
  if (!(pesoKg > 0) || !(tallaM > 0)) return null
  return Math.round((pesoKg / (tallaM * tallaM)) * 10) / 10
}

const CLAVE_HOY = ['citas', 'hoy'] as const

export function useCitasDeHoy() {
  return useQuery({
    queryKey: CLAVE_HOY,
    queryFn: () => (esMayaMain() ? citasV1.citasDeHoy() : api.get<CitaDelDia[]>('/api/citas/hoy')),
  })
}

export function useAccionCita() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, accion }: { id: number; accion: 'llegada' | 'no-show' }) =>
      esMayaMain() ? citasV1.accion(id, accion) : api.post<VistaCita>(`/api/citas/${id}/${accion}`),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_HOY }),
  })
}

export function useReprogramarCita() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, fecha, hora, tipo }: { id: number; fecha: string; hora: string; tipo?: TipoCita }) =>
      esMayaMain()
        ? citasV1.reprogramar(id, fecha, hora, tipo)
        : api.post<VistaCita>(`/api/citas/${id}/reprogramar`, { fecha, hora }),
    onSuccess: (cita) => {
      void queryClient.invalidateQueries({ queryKey: CLAVE_HOY })
      void queryClient.invalidateQueries({ queryKey: ['agenda', cita.medicoId, cita.fecha] })
    },
  })
}

/** Con maya-main las referencias son de cada cita (edad y sexo del paciente); con el backend actual, generales. */
export function useReferencias(citaId: number | null = null) {
  return useQuery({
    queryKey: ['somatometria', 'referencias', esMayaMain() ? citaId : null],
    queryFn: () =>
      esMayaMain() && citaId !== null ? v1.referencias(citaId) : api.get<Referencia[]>('/api/somatometria/referencias'),
    enabled: !esMayaMain() || citaId !== null,
    staleTime: Infinity,
  })
}

export function useRegistrarSomatometria(citaId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (signos: SolicitudSignos) =>
      esMayaMain()
        ? v1.registrar(citaId, signos)
        : api.post<VistaSomatometria>(`/api/citas/${citaId}/somatometria`, signos),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CLAVE_HOY })
      // La consulta de esa cita se vuelve a leer completa: al regresar, «O · Objetivo» ya trae la somatometría y no
      // vuelve a salir la pregunta (antes quedaba la consulta guardada en memoria sin somatometría).
      queryClient.removeQueries({ queryKey: ['consulta', citaId] })
    },
  })
}
