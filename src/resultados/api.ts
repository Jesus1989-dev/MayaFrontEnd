import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Diagnostico } from '../consulta/api'
import type { EstadoOrden, VistaResultado } from '../laboratorio/api'
import type { PacienteResumen } from '../pacientes/api'
import { api } from '../shared/api/cliente'
import { esMayaMain } from '../shared/api/backend'
import * as v1 from './apiV1'
import type { TipoEstudio } from '../solicitud/api'

export interface EstudioResultado {
  ordenId: number
  folio: string
  tipo: TipoEstudio
  estudio: string
  estado: EstadoOrden
  validado: boolean
  validadoPor: string | null
  validadoEn: string | null
  resultados: VistaResultado[]
  interpretacion: string | null
  observaciones: string | null
  /** Imagen: informe firmado del especialista. */
  hallazgos: string | null
  conclusion: string | null
  /** Por qué no se realizó (imagen «no procede»); regresa al médico para una nueva solicitud. */
  motivoNoRealizado?: string | null
  /** Imagen: modalidad DICOM (US, DX, CT), para mostrar sus imágenes en el visor. */
  modalidad?: string | null
}

export interface SolicitudResultados {
  solicitudId: number
  citaId: number
  solicitadaEn: string
  diagnosticoPresuntivo: Diagnostico
  preguntaClinica: string | null
  estudios: EstudioResultado[]
}

export interface Resultados {
  paciente: PacienteResumen
  solicitudes: SolicitudResultados[]
}

export interface Aviso {
  id: number
  pacienteId: number
  paciente: string
  expediente: string
  ordenId: number
  texto: string
  creadoEn: string
}

export function useResultados(pacienteId: number | null) {
  return useQuery({
    queryKey: ['resultados', pacienteId ?? 0],
    queryFn: () =>
      esMayaMain() && pacienteId !== null
        ? v1.resultados(pacienteId)
        : api.get<Resultados>(`/api/pacientes/${pacienteId}/resultados`),
    enabled: pacienteId !== null,
    retry: false,
  })
}

export function useAvisos() {
  return useQuery({
    queryKey: ['avisos'],
    queryFn: () => (esMayaMain() ? v1.avisos() : api.get<Aviso[]>('/api/avisos')),
  })
}

export function useMarcarLeidos() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (pacienteId: number) =>
      esMayaMain() ? v1.marcarLeidos(pacienteId) : api.post<void>('/api/avisos/leidos', { pacienteId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['avisos'] }),
  })
}

/** "Glucosa 148 mg/dL ↑ · Colesterol total 231 mg/dL ↑ · 4 valores normales" */
export function resumenValores(resultados: VistaResultado[]) {
  const fuera = resultados.filter((r) => r.estado !== 'NORMAL')
  const normales = resultados.length - fuera.length
  const partes = fuera.map((r) => `${r.nombre} ${r.valor} ${r.unidad}`.trim() + (r.estado === 'ALTO' ? ' ↑' : ' ↓'))
  if (normales > 0) partes.push(fuera.length === 0 ? 'Todos los valores normales' : `${normales} ${normales === 1 ? 'valor normal' : 'valores normales'}`)
  return partes.join(' · ')
}

/** Texto de la insignia para un estudio que aún no tiene resultado. */
export function estadoPendiente(e: EstudioResultado) {
  if (e.estado === 'POR_PROGRAMAR') return 'Por programar cita'
  if (e.estado === 'CANCELADA') return 'No realizado'
  if (e.tipo === 'IMAGEN') {
    if (e.estado === 'POR_LLEGAR') return 'Por llegar a imagenología'
    if (e.estado === 'EN_GABINETE') return 'En imagenología'
    if (e.estado === 'NO_SE_PRESENTO') return 'No se presentó'
    return 'Pendiente de informe'
  }
  if (e.estado === 'EN_LABORATORIO') return 'En laboratorio'
  if (e.estado === 'NO_SE_PRESENTO') return 'No se presentó'
  return 'Por llegar al laboratorio'
}

/** Un estudio que no se realizó («no procede») y que el médico aún no vuelve a pedir. */
export interface NoRealizado {
  ordenId: number
  estudio: string
  tipo: TipoEstudio
  solicitadaEn: string
  motivo: string
}

/**
 * Estudios con «no procede» (demo con el cliente del 04/12) que siguen pendientes de una nueva solicitud: dejan de
 * contar en cuanto una orden posterior (en otra solicitud o en la misma cita) pide el mismo estudio y no está cancelada. Las cancelaciones por
 * duplicado no cuentan (no son estudios que el paciente necesite).
 */
export function estudiosNoRealizados(solicitudes: SolicitudResultados[]): NoRealizado[] {
  const pendientes: NoRealizado[] = []
  for (const s of solicitudes) {
    for (const e of s.estudios) {
      if (e.estado !== 'CANCELADA' || !e.motivoNoRealizado?.startsWith('No procede')) continue
      // Se compara la orden, no la fecha de la solicitud: en maya-main los estudios se agrupan por cita y la nueva orden
      // pedida desde la misma consulta queda en el mismo grupo (revisión del 06/12). Los ids de orden solo crecen.
      const vueltoAPedir = solicitudes.some((otra) =>
        otra.estudios.some((x) => x.estudio === e.estudio && x.estado !== 'CANCELADA' && x.ordenId > e.ordenId),
      )
      if (!vueltoAPedir) {
        pendientes.push({ ordenId: e.ordenId, estudio: e.estudio, tipo: e.tipo, solicitadaEn: s.solicitadaEn, motivo: e.motivoNoRealizado })
      }
    }
  }
  return pendientes
}
