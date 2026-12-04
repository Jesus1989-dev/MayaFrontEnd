/**
 * Auditoría contra maya-main (/api/v1/bitacora y /pacientes/{id}/historial, mvp1.yaml). Traduce a los tipos de
 * auditoria/api.ts para que las pantallas 13 y 14 no cambien.
 *
 * Diferencias que se resuelven aquí:
 * - Los filtros de periodo son momentos: el día "desde" empieza a las 00:00 y el "hasta" termina a las 23:59:59
 *   (hora de México). El resultado no es filtro de maya-main: se aplica aquí.
 * - Las alertas y la integridad son consultas aparte.
 * - El resultado CONTRASENA_INCORRECTA es el "fallido" de la pantalla.
 * - El historial no trae al paciente: se toma de la búsqueda (el auditor ve solo el resumen).
 */
import { rolDelToken } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp1'
import type { Alerta, ConsultaBitacora, EventoBitacora, Filtros, Historial, PacienteAuditado, Resultado } from './api'

type EventoV1 = components['schemas']['EventoBitacora']
type PaginaEventosV1 = components['schemas']['PaginaBitacora']
type AlertaV1 = components['schemas']['AlertaBitacora']
type PaginaAlertasV1 = components['schemas']['PaginaAlertas']
type IntegridadV1 = components['schemas']['IntegridadBitacora']
type PaginaPacientesV1 = components['schemas']['PaginaPacientes']
type ResumenV1 = components['schemas']['PacienteResumen']

const ETIQUETA_ACCION: Record<string, string> = {
  CONSULTA: 'Consulta',
  CREACION: 'Creación',
  MODIFICACION: 'Modificación',
  FIRMA: 'Firma',
  INICIO_SESION: 'Inicio de sesión',
  INICIO_SESION_FALLIDO: 'Inicio de sesión fallido',
  CIERRE_SESION: 'Cierre de sesión',
  ACCESO_DENEGADO: 'Acceso denegado',
  EXPORTACION: 'Exportación',
}

const RESULTADOS: Record<EventoV1['resultado'], Resultado> = {
  PERMITIDO: 'PERMITIDO',
  DENEGADO: 'DENEGADO',
  CONTRASENA_INCORRECTA: 'FALLIDO',
}
const ETIQUETA_RESULTADO: Record<Resultado, string> = {
  PERMITIDO: 'Permitido',
  DENEGADO: 'Denegado',
  FALLIDO: 'Fallido',
  BLOQUEADO: 'Bloqueado',
}

const json = (v: Record<string, unknown> | null | undefined) => (v ? JSON.stringify(v) : null)

export function deEvento(e: EventoV1): EventoBitacora {
  const resultado = RESULTADOS[e.resultado]
  const accion = (e.resultado === 'CONTRASENA_INCORRECTA' ? 'INICIO_SESION_FALLIDO' : e.accion) as EventoBitacora['accion']
  return {
    id: e.id,
    fechaHora: e.fechaHora,
    tipo: e.accion,
    accion,
    accionEtiqueta: ETIQUETA_ACCION[accion] ?? e.accion,
    usuarioId: e.usuario?.id ?? null,
    usuario: e.usuario?.nombre ?? '—',
    rol: e.rol ?? '',
    recurso: e.recurso,
    pacienteId: null,
    expediente: e.numeroExpediente ?? null,
    paciente: null,
    equipo: e.equipo,
    ip: e.ip,
    resultado,
    resultadoEtiqueta: ETIQUETA_RESULTADO[resultado],
    detalle: null,
    antes: json(e.valorAnterior),
    despues: json(e.valorNuevo),
  }
}

function deAlerta(a: AlertaV1): Alerta {
  return { usuarioId: a.usuario.id, usuario: a.usuario.nombre, denegados: a.cantidad, minutos: a.ventanaMinutos, pacientes: 0, recurso: a.descripcion }
}

/** Filtros de la pantalla → parámetros de maya-main. */
export function parametrosV1(f: Filtros): string {
  const p = new URLSearchParams()
  if (f.desde) p.set('desde', `${f.desde}T00:00:00-06:00`)
  if (f.hasta) p.set('hasta', `${f.hasta}T23:59:59-06:00`)
  if (f.usuario?.trim()) p.set('usuario', f.usuario.trim())
  if (f.usuarioId) p.set('usuarioId', String(f.usuarioId))
  if (f.accion) p.set('accion', f.accion)
  if (f.expediente?.trim()) p.set('numeroExpediente', f.expediente.trim())
  return p.toString()
}

export async function bitacora(f: Filtros): Promise<ConsultaBitacora> {
  const [pagina, alertas] = await Promise.all([
    api.get<PaginaEventosV1>(`/api/v1/bitacora?${parametrosV1(f)}&tamano=100`),
    // Las alertas solo las ve el auditor; el administrador consulta la bitácora sin ellas.
    rolDelToken() === 'AUDITOR' ? api.get<PaginaAlertasV1>('/api/v1/bitacora/alertas?tamano=20') : { contenido: [] as AlertaV1[] },
  ])
  const eventos = ((pagina.contenido ?? []) as EventoV1[]).map(deEvento).filter((e) => !f.resultado || e.resultado === f.resultado)
  return {
    desde: f.desde ?? '',
    hasta: f.hasta ?? '',
    eventos,
    alertas: ((alertas.contenido ?? []) as AlertaV1[]).map(deAlerta),
    hayMas: pagina.totalPaginas > 1,
  }
}

const vistos = new Map<number, PacienteAuditado>()

export async function buscarPacientes(q: string): Promise<PacienteAuditado[]> {
  const pagina = await api.get<PaginaPacientesV1>(`/api/v1/pacientes?q=${encodeURIComponent(q)}&tamano=20`)
  return ((pagina.contenido ?? []) as ResumenV1[]).map((p) => {
    const paciente = { id: p.id, expediente: p.numeroExpediente, nombre: p.nombreCompleto, curp: p.curp }
    vistos.set(p.id, paciente)
    return paciente
  })
}

export async function historial(pacienteId: number): Promise<Historial> {
  const [pagina, integridad] = await Promise.all([
    api.get<PaginaEventosV1>(`/api/v1/pacientes/${pacienteId}/historial?tamano=100`),
    api.get<IntegridadV1>('/api/v1/bitacora/integridad'),
  ])
  const eventos = ((pagina.contenido ?? []) as EventoV1[]).map(deEvento)
  const paciente = vistos.get(pacienteId) ?? { id: pacienteId, expediente: eventos[0]?.expediente ?? '', nombre: '', curp: '' }
  return { paciente, integra: integridad.integra, eventosVerificados: integridad.eventosVerificados, eventos }
}

export const urlCsvV1 = (f: Filtros) => `/api/v1/bitacora/exportacion?${parametrosV1(f)}`
export const urlPdfHistorialV1 = (pacienteId: number) => `/api/v1/pacientes/${pacienteId}/historial/exportacion`
