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
  if (e.tipo === 'IMAGEN') {
    if (e.estado === 'POR_LLEGAR') return 'Por llegar al gabinete'
    if (e.estado === 'EN_GABINETE') return 'En gabinete'
    if (e.estado === 'NO_SE_PRESENTO') return 'No se presentó'
    return 'Pendiente de informe'
  }
  if (e.estado === 'EN_LABORATORIO') return 'En laboratorio'
  if (e.estado === 'NO_SE_PRESENTO') return 'No se presentó'
  return 'Por llegar al laboratorio'
}
