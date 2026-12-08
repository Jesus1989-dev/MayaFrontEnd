import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Diagnostico } from '../consulta/api'
import { esMayaMain } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import * as v1 from './apiV1'
import type { DatosNoProcede } from '../shared/noProcede/noProcede'
import type { Prioridad } from '../solicitud/api'

export type EstadoOrden =
  | 'POR_PROGRAMAR'
  | 'POR_LLEGAR'
  | 'EN_LABORATORIO'
  | 'NO_SE_PRESENTO'
  | 'EN_GABINETE'
  | 'REALIZADO'
  | 'VALIDADA'
  | 'CANCELADA'
export type EstadoMuestra = 'PENDIENTE' | 'TOMADA' | 'EN_PROCESO' | 'VALIDADA'
export type EstadoResultado = 'NORMAL' | 'ALTO' | 'BAJO'

export const ESTADOS_ORDEN: Record<EstadoOrden, { texto: string; tono: string }> = {
  POR_PROGRAMAR: { texto: 'Por programar', tono: 'aviso' },
  POR_LLEGAR: { texto: 'Por llegar', tono: 'aviso' },
  EN_LABORATORIO: { texto: 'Llegó · en toma', tono: 'exito' },
  NO_SE_PRESENTO: { texto: 'No se presentó', tono: 'neutro' },
  EN_GABINETE: { texto: 'Llegó · en espera', tono: 'acento' },
  REALIZADO: { texto: 'Realizado · por interpretar', tono: 'exito' },
  VALIDADA: { texto: 'Validada', tono: 'acento' },
  CANCELADA: { texto: 'Cancelada', tono: 'neutro' },
}

export const ESTADOS_MUESTRA: Record<EstadoMuestra, { texto: string; tono: string }> = {
  PENDIENTE: { texto: 'Por tomar muestra', tono: 'aviso' },
  TOMADA: { texto: 'Muestra tomada', tono: 'exito' },
  EN_PROCESO: { texto: 'Por validar', tono: 'acento' },
  VALIDADA: { texto: 'Validada', tono: 'neutro' },
}

export interface FilaLlegada {
  clave: string
  hora: string
  pacienteId: number
  paciente: string
  expediente: string
  curp: string
  identificador: string
  rfc: string | null
  estudios: string[]
  medico: string
  estado: EstadoOrden
  prioridad: Prioridad
  ordenes: number[]
  /** Solo en las urgentes: el motivo que escribió el médico (mockup 11). */
  motivoUrgencia: string | null
  /** El paciente confirmó su asistencia desde el recordatorio del portal. */
  asistenciaConfirmada: boolean
}

export interface Llegadas {
  fecha: string
  pendientes: number
  filas: FilaLlegada[]
}

export interface ResumenMuestra {
  id: number
  folio: string
  pacienteId: number
  paciente: string
  expediente: string
  estudio: string
  estado: EstadoMuestra
  prioridad: Prioridad
  creadaEn: string
  tomadaEn: string | null
  conResultados: boolean
  motivoUrgencia: string | null
}

export interface VistaResultado {
  codigo: string
  nombre: string
  valor: number
  unidad: string
  referencia: string
  estado: EstadoResultado
}

export interface VistaMuestra {
  id: number
  folio: string
  ordenId: number
  pacienteId: number
  paciente: string
  expediente: string
  estudio: string
  estado: EstadoMuestra
  prioridad: Prioridad
  diagnosticoPresuntivo: Diagnostico | null
  preguntaClinica: string | null
  creadaEn: string
  tomadaEn: string | null
  enProcesoEn: string | null
  validadaEn: string | null
  validadaPor: string | null
  sinReactivos: boolean
  analizadorSinRespuesta: boolean
  repeticiones: number
  resultados: VistaResultado[]
  interpretacion: string | null
  observaciones: string | null
  fotoArchivoId: string | null
  otras: OtraMuestra[]
  motivoUrgencia: string | null
}

/** Otra muestra de la misma solicitud con un problema (analizador sin respuesta o sin reactivos). */
export interface OtraMuestra {
  id: number
  estudio: string
  analizadorSinRespuesta: boolean
  sinReactivos: boolean
}

export function useLlegadasLaboratorio() {
  return useQuery({ queryKey: ['laboratorio', 'llegadas'], queryFn: () => (esMayaMain() ? v1.llegadas() : api.get<Llegadas>('/api/laboratorio/llegadas')) })
}

export function useAccionLlegada() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      accion,
      ordenes,
      fecha,
      hora,
    }: {
      accion: 'confirmar' | 'no-show' | 'reprogramar'
      ordenes: number[]
      fecha?: string
      hora?: string
    }) =>
      // El backend actual solo recibe el día (pone la hora él).
      esMayaMain() ? v1.accionLlegada(accion, ordenes, fecha, hora) : api.post<void>(`/api/laboratorio/llegadas/${accion}`, { ordenes, fecha }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['laboratorio'] }),
  })
}

export function useTrabajo() {
  return useQuery({ queryKey: ['laboratorio', 'muestras'], queryFn: () => (esMayaMain() ? v1.listaDeTrabajo() : api.get<ResumenMuestra[]>('/api/laboratorio/muestras')) })
}

const claveMuestra = (id: number) => ['laboratorio', 'muestra', id] as const

export function useMuestra(id: number | null) {
  return useQuery({
    queryKey: claveMuestra(id ?? 0),
    queryFn: () => (esMayaMain() && id !== null ? v1.muestra(id) : api.get<VistaMuestra>(`/api/laboratorio/muestras/${id}`)),
    enabled: id !== null,
    retry: false,
  })
}

export type AccionMuestra = 'toma' | 'proceso' | 'reintentar' | 'validar' | 'evento'

export function useAccionMuestra(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ accion, cuerpo }: { accion: AccionMuestra; cuerpo?: { interpretacion?: string; observaciones?: string } }) =>
      esMayaMain() ? v1.accionMuestra(id, accion, cuerpo) : api.post<VistaMuestra>(`/api/laboratorio/muestras/${id}/${accion}`, cuerpo ?? {}),
    onSuccess: (muestra) => {
      queryClient.setQueryData(claveMuestra(id), muestra)
      void queryClient.invalidateQueries({ queryKey: ['laboratorio', 'muestras'] })
    },
  })
}

/** Reintenta el analizador de otra muestra del paciente desde la que se está viendo. */
export function useReintentarOtra(actual: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (otra: number) =>
      esMayaMain() ? v1.reintentarOtra(otra) : api.post<VistaMuestra>(`/api/laboratorio/muestras/${otra}/reintentar`, {}),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: claveMuestra(actual) }),
        queryClient.invalidateQueries({ queryKey: ['laboratorio', 'muestras'] }),
      ]),
  })
}

/**
 * "No procede estudio" (audio del 01/12): el laboratorista no reprograma. Registra y firma el evento; la orden vuelve a
 * "Por programar" y el médico decide.
 */
export function useNoProcede(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (datos: DatosNoProcede) =>
      esMayaMain() ? v1.noProcede(id, datos) : api.post<void>(`/api/laboratorio/muestras/${id}/no-procede`, datos),
    // La muestra se descarta en el servidor: se refrescan las listas, no la muestra (ya no existe).
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['laboratorio', 'muestras'] }),
        queryClient.invalidateQueries({ queryKey: ['laboratorio', 'llegadas'] }),
      ]),
  })
}

/** "Glucosa 148 mg/dL ↑" */
export function textoValor(r: VistaResultado) {
  const flecha = r.estado === 'ALTO' ? ' ↑' : r.estado === 'BAJO' ? ' ↓' : ''
  return `${r.nombre} ${r.valor}${r.unidad ? ` ${r.unidad}` : ''}${flecha}`
}

export function horaDe(iso: string) {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function fechaHora(iso: string) {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${horaDe(iso)}`
}

// ---- Agenda del laboratorista ("Confirmar llegada a laboratorio") ----

export type EstadoAgendaLab = 'POR_LLEGAR' | 'EN_TOMA' | 'REALIZADO'

export interface FilaAgendaLab {
  clave: string
  hora: string
  pacienteId: number
  paciente: string
  expediente: string
  estudios: string[]
  cubiculo: string | null
  estado: EstadoAgendaLab
  muestras: number[]
  prioridad: Prioridad
  motivoUrgencia: string | null
}

export interface AgendaLaboratorio {
  fecha: string
  pendientes: number
  filas: FilaAgendaLab[]
}

/** Agenda del laboratorista de un día; sin fecha, la de hoy. */
export function useAgendaLaboratorio(fecha = '') {
  return useQuery({
    queryKey: ['laboratorio', 'agenda', fecha],
    queryFn: () =>
      esMayaMain()
        ? v1.agenda(fecha || undefined)
        : api.get<AgendaLaboratorio>(`/api/laboratorio/agenda${fecha ? `?fecha=${fecha}` : ''}`),
  })
}

export function useLlegadaCubiculo() {
  const queryClient = useQueryClient()
  return useMutation({
    // Con maya-main la fila por llegar lleva los ids de sus órdenes (la muestra nace al llegar).
    mutationFn: (muestras: number[]) =>
      esMayaMain() ? v1.llegadaCubiculo(muestras) : api.post<void>('/api/laboratorio/agenda/llegada', { muestras }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['laboratorio'] }),
  })
}
