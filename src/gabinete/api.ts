import type { CambioEquipo, MotivoFueraDeServicio } from '../shared/equipos/motivos'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Diagnostico } from '../consulta/api'
import type { EstadoOrden } from '../laboratorio/api'
import type { Prioridad } from '../solicitud/api'
import { esMayaMain } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import * as v1 from './apiV1'
import type { DatosNoProcede } from '../shared/noProcede/noProcede'

export type Modalidad = 'US' | 'RX' | 'TC'
export type EstadoSala = 'DISPONIBLE' | 'FUERA_DE_SERVICIO'
export type EstadoInforme = 'BORRADOR' | 'FIRMADO'

export const NOMBRE_MODALIDAD: Record<Modalidad, string> = { US: 'Ultrasonido', RX: 'Rayos X', TC: 'Tomografía' }

/** La otra orden del mismo estudio. maya-main solo dice que existe (sin folio, fecha ni estado): van nulos. */
export interface Duplicado {
  folio: string | null
  estudio: string
  fecha: string | null
  estado: EstadoOrden | null
}

export interface FilaGabinete {
  ordenId: number
  folio: string
  hora: string | null
  pacienteId: number
  paciente: string
  expediente: string
  curp: string
  identificador: string
  rfc: string | null
  estudio: string
  modalidad: Modalidad | null
  sala: string | null
  estado: EstadoOrden
  /** El especialista ya recibió al paciente en la sala. */
  enSala: boolean
  posibleDuplicado: Duplicado | null
  medico: string
  prioridad: Prioridad
  /** Solo en las urgentes: el motivo que escribió el médico (mockup 11). */
  motivoUrgencia: string | null
  /** El paciente confirmó su asistencia desde el recordatorio del portal. */
  asistenciaConfirmada: boolean
}

export interface LlegadasGabinete {
  fecha: string
  pendientes: number
  filas: FilaGabinete[]
}

export interface AgendaEspecialista {
  fecha: string
  modalidades: Modalidad[]
  /** Recepción ya los recibió pero aún no entran a la sala. */
  pendientes: number
  filas: FilaGabinete[]
}

export interface VistaSala {
  id: number
  clave: string
  modalidad: Modalidad
  modalidadNombre: string
  equipo: string
  estado: EstadoSala
  estudiosHoy: number
  /** Sala fija: nunca queda fuera de servicio (reunión del 04/12). El backend actual no lo manda. */
  fija?: boolean
  motivo?: MotivoFueraDeServicio | null
  observaciones?: string | null
  desde?: string | null
}

export interface VistaInforme {
  hallazgos: string | null
  conclusion: string | null
  estado: EstadoInforme
  especialista: string
  actualizadoEn: string
  firmadoEn: string | null
}

export interface VistaEstudio {
  ordenId: number
  folio: string
  pacienteId: number
  paciente: string
  expediente: string
  fotoArchivoId: string | null
  estudio: string
  modalidad: Modalidad
  sala: string | null
  fecha: string
  estado: EstadoOrden
  medico: string
  diagnosticoPresuntivo: Diagnostico | null
  preguntaClinica: string | null
  informe: VistaInforme | null
  prioridad: Prioridad
  motivoUrgencia: string | null
  /** maya-main: las imágenes se ven en el visor del PACS (OHIF/Orthanc o el simulado). */
  enlaceVisor?: string | null
}

export interface Serie {
  numero: number
  descripcion: string
  imagenes: number
  mmPorPixel: number
}

export interface TextoInforme {
  hallazgos: string
  conclusion: string
}

/** Estado de la fila en recepción y en la agenda, con su tono (mockup 07). */
export function estadoFila(f: FilaGabinete): { texto: string; tono: string } {
  if (f.estado === 'POR_LLEGAR' && f.posibleDuplicado) return { texto: 'Posible duplicado', tono: 'aviso' }
  switch (f.estado) {
    case 'POR_LLEGAR':
      return { texto: 'Por llegar', tono: 'aviso' }
    case 'EN_GABINETE':
      return f.enSala ? { texto: 'En sala', tono: 'acento' } : { texto: 'Llegó · en espera', tono: 'acento' }
    case 'REALIZADO':
      return { texto: 'Realizado · por interpretar', tono: 'exito' }
    case 'VALIDADA':
      return { texto: 'Informado', tono: 'exito' }
    case 'NO_SE_PRESENTO':
      return { texto: 'No se presentó', tono: 'neutro' }
    default:
      return { texto: 'Cancelada', tono: 'neutro' }
  }
}

const CLAVE_LLEGADAS = ['gabinete', 'llegadas'] as const
const CLAVE_SALAS = ['gabinete', 'salas'] as const
const CLAVE_AGENDA = ['gabinete', 'agenda'] as const
const claveEstudio = (id: number) => ['gabinete', 'estudio', id] as const

export function useLlegadasGabinete() {
  return useQuery({ queryKey: CLAVE_LLEGADAS, queryFn: () => (esMayaMain() ? v1.llegadas() : api.get<LlegadasGabinete>('/api/gabinete/llegadas')) })
}

export type AccionRecepcion = 'llegada' | 'no-show' | 'reprogramar' | 'cancelar'

export function useAccionRecepcionGabinete() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ orden, accion, aunqueDuplicado }: { orden: number; accion: AccionRecepcion; aunqueDuplicado?: boolean }) =>
      esMayaMain()
        ? v1.accionRecepcion(orden, accion, aunqueDuplicado)
        : api.post<void>(`/api/gabinete/ordenes/${orden}/${accion}`, accion === 'llegada' ? { aunqueDuplicado: !!aunqueDuplicado } : {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['gabinete'] }),
  })
}

export function useSalas() {
  return useQuery({ queryKey: CLAVE_SALAS, queryFn: () => (esMayaMain() ? v1.salas() : api.get<VistaSala[]>('/api/gabinete/salas')) })
}

export function useCambiarSala() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, estado, motivo, observaciones }: CambioEquipo) =>
      esMayaMain()
        ? v1.cambiarSala(id, estado, motivo, observaciones)
        : api.put<VistaSala>(`/api/gabinete/salas/${id}`, { estado, motivo, observaciones }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE_SALAS }),
  })
}

/** Agenda del especialista; con `fecha` (aaaa-mm-dd), la de ese día (maya-main). */
export function useAgendaEspecialista(fecha = '') {
  return useQuery({
    queryKey: [...CLAVE_AGENDA, fecha],
    queryFn: () => (esMayaMain() ? v1.agendaEspecialista(fecha) : api.get<AgendaEspecialista>('/api/gabinete/agenda')),
  })
}

/** "Confirmar llegada a gabinete": el especialista recibe al paciente en su sala. */
export function useConfirmarEnSala() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (orden: number) => (esMayaMain() ? v1.confirmarEnSala(orden) : api.post<void>(`/api/gabinete/ordenes/${orden}/en-sala`, {})),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['gabinete'] }),
  })
}

/**
 * "No procede estudio" en imagen (audio del 01/12): equipo descompuesto o sin insumos, o por el paciente. El
 * especialista registra y firma el evento; la orden vuelve a "Por programar" y el médico decide.
 */
export function useNoProcedeImagen() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ orden, datos }: { orden: number; datos: DatosNoProcede }) =>
      esMayaMain() ? v1.noProcede(orden, datos) : api.post<void>(`/api/gabinete/ordenes/${orden}/no-procede`, datos),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['gabinete'] }),
  })
}

export function useMarcarRealizado() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (orden: number) => (esMayaMain() ? v1.realizado(orden) : api.post<void>(`/api/gabinete/ordenes/${orden}/realizado`, {})),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['gabinete'] }),
  })
}

export function useEstudio(id: number | null) {
  return useQuery({
    queryKey: claveEstudio(id ?? 0),
    queryFn: () => (esMayaMain() && id !== null ? v1.estudio(id) : api.get<VistaEstudio>(`/api/gabinete/estudios/${id}`)),
    enabled: id !== null,
    retry: false,
  })
}

/** Series del PACS. Sin conexión responde 503: no se reintenta solo, lo hace el botón "Reintentar". */
export function useSeries(id: number) {
  return useQuery({
    queryKey: ['gabinete', 'series', id],
    queryFn: () => (esMayaMain() ? v1.series(id) : api.get<{ series: Serie[] }>(`/api/gabinete/estudios/${id}/series`)),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  })
}

export const urlImagen = (orden: number, serie: number, numero: number) =>
  `/api/gabinete/estudios/${orden}/series/${serie}/imagenes/${numero}`

export function useInforme(id: number) {
  const queryClient = useQueryClient()
  const alGuardar = (informe: VistaInforme) => {
    queryClient.setQueryData<VistaEstudio>(claveEstudio(id), (e) => (e ? { ...e, informe } : e))
    void queryClient.invalidateQueries({ queryKey: CLAVE_AGENDA })
  }
  const guardar = useMutation({
    mutationFn: (texto: TextoInforme) =>
      esMayaMain() ? v1.guardarInforme(texto) : api.put<VistaInforme>(`/api/gabinete/estudios/${id}/informe`, texto),
    onSuccess: alGuardar,
  })
  const firmar = useMutation({
    mutationFn: (texto: TextoInforme) =>
      esMayaMain() ? v1.firmarInforme(id, texto) : api.post<VistaInforme>(`/api/gabinete/estudios/${id}/informe/firmar`, texto),
    onSuccess: (informe) => {
      alGuardar(informe)
      void queryClient.invalidateQueries({ queryKey: claveEstudio(id) })
    },
  })
  return { guardar, firmar }
}
