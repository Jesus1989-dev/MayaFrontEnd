import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { esMayaMain } from '../shared/api/backend'
import { api, urlApi } from '../shared/api/cliente'
import * as v1 from './apiV1'

export type Accion =
  | 'INICIO_SESION'
  | 'INICIO_SESION_FALLIDO'
  | 'CIERRE_SESION'
  | 'CONSULTA'
  | 'CREACION'
  | 'MODIFICACION'
  | 'FIRMA'
  | 'ADMINISTRACION'

export type Resultado = 'PERMITIDO' | 'DENEGADO' | 'FALLIDO' | 'BLOQUEADO'

export const ACCIONES: { valor: Accion; etiqueta: string }[] = [
  { valor: 'CONSULTA', etiqueta: 'Consulta' },
  { valor: 'CREACION', etiqueta: 'Creación' },
  { valor: 'MODIFICACION', etiqueta: 'Modificación' },
  { valor: 'FIRMA', etiqueta: 'Firma' },
  { valor: 'INICIO_SESION', etiqueta: 'Inicio de sesión' },
  { valor: 'INICIO_SESION_FALLIDO', etiqueta: 'Inicio de sesión fallido' },
  { valor: 'CIERRE_SESION', etiqueta: 'Cierre de sesión' },
  { valor: 'ADMINISTRACION', etiqueta: 'Administración' },
]

export interface EventoBitacora {
  id: number
  fechaHora: string
  tipo: string
  accion: Accion
  accionEtiqueta: string
  usuarioId: number | null
  usuario: string
  rol: string
  recurso: string
  pacienteId: number | null
  expediente: string | null
  paciente: string | null
  equipo: string | null
  ip: string | null
  resultado: Resultado
  resultadoEtiqueta: string
  detalle: string | null
  antes: string | null
  despues: string | null
}

export interface Alerta {
  usuarioId: number
  usuario: string
  denegados: number
  minutos: number
  pacientes: number
  recurso: string
}

export interface ConsultaBitacora {
  desde: string
  hasta: string
  eventos: EventoBitacora[]
  alertas: Alerta[]
  hayMas: boolean
}

export interface Filtros {
  desde?: string
  hasta?: string
  usuario?: string
  accion?: Accion | ''
  expediente?: string
  resultado?: Resultado | ''
  usuarioId?: number
}

export interface PacienteAuditado {
  id: number
  expediente: string
  nombre: string
  curp: string
}

export interface Historial {
  paciente: PacienteAuditado
  integra: boolean
  eventosVerificados: number
  eventos: EventoBitacora[]
}

/** Parámetros de la consulta sin los filtros vacíos. */
export function parametros(f: Filtros): string {
  const p = new URLSearchParams()
  for (const [clave, valor] of Object.entries(f)) {
    if (valor !== undefined && valor !== null && String(valor).trim() !== '') p.set(clave, String(valor).trim())
  }
  const texto = p.toString()
  return texto ? `?${texto}` : ''
}

export function useBitacora(filtros: Filtros) {
  return useQuery({
    queryKey: ['auditoria', 'eventos', filtros],
    queryFn: () =>
      esMayaMain() ? v1.bitacora(filtros) : api.get<ConsultaBitacora>(`/api/auditoria/eventos${parametros(filtros)}`),
    placeholderData: keepPreviousData,
  })
}

export const urlCsv = (filtros: Filtros) =>
  esMayaMain() ? v1.urlCsvV1(filtros) : urlApi(`/api/auditoria/eventos.csv${parametros(filtros)}`)

export function useBuscarPacientes(q: string) {
  return useQuery({
    queryKey: ['auditoria', 'pacientes', q],
    queryFn: () =>
      esMayaMain() ? v1.buscarPacientes(q) : api.get<PacienteAuditado[]>(`/api/auditoria/pacientes?q=${encodeURIComponent(q)}`),
    enabled: q.trim().length >= 2,
  })
}

export function useHistorial(pacienteId: number | null) {
  return useQuery({
    queryKey: ['auditoria', 'historial', pacienteId],
    queryFn: () =>
      esMayaMain() && pacienteId !== null ? v1.historial(pacienteId) : api.get<Historial>(`/api/auditoria/pacientes/${pacienteId}/historial`),
    enabled: pacienteId !== null,
  })
}

export const urlPdfHistorial = (pacienteId: number) =>
  esMayaMain() ? v1.urlPdfHistorialV1(pacienteId) : urlApi(`/api/auditoria/pacientes/${pacienteId}/historial.pdf`)

const FORMATO = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

/** "26/11 12:41:07" en hora de México, como la tabla del mockup 13. */
export function fechaHoraCorta(iso: string): string {
  const partes = Object.fromEntries(FORMATO.formatToParts(new Date(iso)).map((p) => [p.type, p.value]))
  return `${partes.day}/${partes.month} ${partes.hour}:${partes.minute}:${partes.second}`
}

/** "12:41" en hora de México. */
export function horaCorta(iso: string): string {
  return fechaHoraCorta(iso).slice(6, 11)
}

/** "26 de noviembre de 2026" en hora de México. */
export function diaLargo(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'America/Mexico_City',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso))
}

/** "2026-11-26" de hoy en hora de México, para los campos de fecha. */
export function hoyIso(desplazamientoDias = 0): string {
  const d = new Date(Date.now() + desplazamientoDias * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(d)
}
