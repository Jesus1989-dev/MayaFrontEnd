import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Diagnostico, SistemaCie } from '../consulta/api'
import { esMayaMain } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import * as v1 from './apiV1'

export type TipoEstudio = 'LABORATORIO' | 'IMAGEN'
export type Prioridad = 'ORDINARIA' | 'URGENTE'

export interface Estudio {
  id: number
  tipo: TipoEstudio
  codigo: string
  nombre: string
  ayunoHoras: number | null
}

export interface Reciente {
  estudioId: number
  estudio: string
  /** AAAA-MM-DD */
  fecha: string
}

export interface VistaOrden {
  folio: string
  tipo: TipoEstudio
  estudio: string
  estado: string
}

export interface VistaSolicitud {
  id: number
  diagnosticoPresuntivo: Diagnostico
  preguntaClinica: string | null
  prioridad: Prioridad
  creadaEn: string
  ayunoHoras: number | null
  ordenes: VistaOrden[]
}

export interface Opciones {
  estudios: Estudio[]
  recientes: Reciente[]
  enviadas: VistaSolicitud[]
}

export interface SolicitudEnvio {
  diagnosticoPresuntivo: { sistema: SistemaCie; codigo: string } | null
  preguntaClinica: string
  prioridad: Prioridad
  estudios: { estudioId: number; aunqueReciente: boolean }[]
  /** Obligatorio si es urgente: aplica a todos los estudios y queda en la bitácora. */
  motivoUrgencia?: string
}

const claveOpciones = (citaId: number) => ['solicitudes', citaId] as const

export function useOpcionesSolicitud(citaId: number | null) {
  return useQuery({
    queryKey: claveOpciones(citaId ?? 0),
    queryFn: () =>
      esMayaMain() && citaId !== null ? v1.opciones(citaId) : api.get<Opciones>(`/api/consultas/cita/${citaId}/solicitudes`),
    enabled: citaId !== null,
    retry: false,
  })
}

export function useEnviarSolicitud(citaId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (envio: SolicitudEnvio) =>
      esMayaMain() ? v1.enviar(citaId, envio) : api.post<VistaSolicitud>(`/api/consultas/cita/${citaId}/solicitudes`, envio),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: claveOpciones(citaId) })
      // Los resultados del paciente cambian: un estudio «no realizado» que se volvió a pedir deja de mostrarse.
      void queryClient.invalidateQueries({ queryKey: ['resultados'] })
    },
  })
}

/** "2 órdenes de laboratorio y 1 de imagen" */
export function resumenOrdenes(laboratorio: number, imagen: number) {
  const partes = []
  if (laboratorio > 0) partes.push(`${laboratorio} ${laboratorio === 1 ? 'orden' : 'órdenes'} de laboratorio`)
  if (imagen > 0) partes.push(laboratorio > 0 ? `${imagen} de imagen` : `${imagen} ${imagen === 1 ? 'orden' : 'órdenes'} de imagen`)
  return partes.join(' y ')
}

/** 2026-09-02 → 02/09/2026 */
export const fechaDia = (iso: string) => iso.split('-').reverse().join('/')
