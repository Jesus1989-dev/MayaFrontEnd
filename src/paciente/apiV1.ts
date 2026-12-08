/**
 * Portal del paciente contra maya-main (/api/v1/portal, mvp4.yaml). Traduce a los tipos de paciente/api.ts para que
 * las pantallas del portal (mockups 10, 10b, 11, 19 y 20) no cambien.
 *
 * Diferencias que se resuelven aquí:
 * - Se entra con **CURP** y contraseña (no con correo), con un token propio del portal.
 * - El registro manda CURP, correo, contraseña y aviso; la verificación vuelve a pedir la contraseña y no inicia
 *   sesión, así que el adaptador la recuerda en memoria solo durante el registro y entra al terminar.
 * - El inicio se arma con la sesión y los expedientes (propio y tutorados).
 * - El expediente se arma con la próxima cita y los estudios: «en proceso» y «finalizado» se muestran como en proceso.
 * - El PDF y el calendario van por tipo de documento (LABORATORIO, IMAGEN).
 * - Preferencias: un día antes, dos horas antes y resultados nuevos (respuesta de producto 6a: sí al de dos horas).
 * - No hay notificaciones dentro del portal ni suscripción push: maya-main avisa por correo. La campana queda vacía.
 */
import { borrarTokenPortal, guardarTokenPortal } from '../shared/api/backend'
import { ApiError, api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp4'
import type { CodigoEnviado, ExpedientePortal, Inicio, Notificacion, PacientePortal, Preferencias, ProximaCita, ResultadoPortal, SesionPaciente } from './api'
import { horaLocal, sumarMinutos } from './calendario'

type SesionV1 = components['schemas']['SesionPortal']
type ExpedienteV1 = components['schemas']['ExpedientePortal']
type ProximaCitaV1 = components['schemas']['ProximaCitaPortalRespuesta']
type EstudioV1 = components['schemas']['EstudioPortal']
type LoginV1 = components['schemas']['LoginPortalRespuesta']
type PreferenciasV1 = components['schemas']['PreferenciasPortal']

const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')

export function deExpediente(e: ExpedienteV1): PacientePortal {
  return {
    pacienteId: e.pacienteId,
    nombre: e.nombreCompleto,
    iniciales: iniciales(e.nombreCompleto),
    edad: e.edad,
    relacion: e.relacion === 'PROPIO' ? 'YO' : 'TUTOR',
  }
}

const deSesion = (s: SesionV1): SesionPaciente => ({ nombre: s.nombre, correo: '', institucion: '' })

export async function sesion(): Promise<SesionPaciente> {
  return deSesion(await api.get<SesionV1>('/api/v1/portal/sesion'))
}

export async function entrar(curp: string, contrasena: string): Promise<SesionPaciente> {
  const r = await api.post<LoginV1>('/api/v1/portal/sesiones', { curp: curp.trim().toUpperCase(), contrasena })
  guardarTokenPortal(r.tokenAcceso, r.expiraEn)
  return sesion()
}

export function salir() {
  borrarTokenPortal()
}

/** Contraseña del registro en curso: maya-main la pide otra vez al verificar. Solo vive en memoria. */
let registroEnCurso: { curp: string; contrasena: string } | null = null

export async function registrar(d: { curp: string; correo: string; contrasena: string; aceptaAviso: boolean }): Promise<CodigoEnviado> {
  await api.post<unknown>('/api/v1/portal/cuentas', {
    curp: d.curp,
    correo: d.correo,
    contrasena: d.contrasena,
    aceptaAvisoPrivacidad: d.aceptaAviso,
  })
  registroEnCurso = { curp: d.curp, contrasena: d.contrasena }
  // maya-main no dice a qué correo lo mandó: es el registrado en el hospital.
  return { curp: d.curp, correoOculto: 'el correo registrado en el hospital' }
}

export async function verificar(curp: string, codigo: string): Promise<SesionPaciente> {
  if (!registroEnCurso || registroEnCurso.curp !== curp) {
    throw new ApiError(400, 'VALIDACION', 'Vuelve a escribir tus datos: la verificación necesita la contraseña del registro.')
  }
  await api.post<void>('/api/v1/portal/cuentas/verificacion', { curp, codigo, contrasena: registroEnCurso.contrasena })
  const s = await entrar(curp, registroEnCurso.contrasena)
  registroEnCurso = null
  return s
}

export async function reenviar(curp: string): Promise<CodigoEnviado> {
  await api.post<unknown>('/api/v1/portal/cuentas/reenvio', { curp })
  return { curp, correoOculto: 'el correo registrado en el hospital' }
}

export async function inicio(): Promise<Inicio> {
  const [s, expedientes] = await Promise.all([sesion(), api.get<ExpedienteV1[]>('/api/v1/portal/expedientes')])
  return { nombre: s.nombre, expedientes: expedientes.map(deExpediente) }
}

function deCita(c: NonNullable<ProximaCitaV1['cita']>, pacienteId: number, duracionMin = 30): ProximaCita {
  const inicio = horaLocal(c.fechaHora)
  return {
    citaId: c.id,
    inicio,
    fin: sumarMinutos(inicio, duracionMin),
    medico: c.medico,
    especialidad: c.especialidad,
    consultorio: c.consultorio,
    institucion: c.establecimiento,
    asistenciaConfirmada: c.asistenciaConfirmada,
    pacienteId,
  }
}

function resumen(e: EstudioV1): string {
  if (e.estado === 'DISPONIBLE') {
    if (e.valoresFueraDeRango) return e.valoresFueraDeRango === 1 ? '1 valor fuera de rango' : `${e.valoresFueraDeRango} valores fuera de rango`
    return e.tipo === 'IMAGEN' ? 'Informe del radiólogo' : 'Todos los valores en rango'
  }
  if (e.programadoPara) {
    const cuando = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' }).format(
      new Date(e.programadoPara),
    )
    // «10:00 a.m.» ya termina en punto: no se agrega otro antes de las indicaciones («a.m.. Ayuno…»).
    const separador = cuando.endsWith('.') ? ' ' : '. '
    return `Programado para ${cuando}${e.indicaciones ? `${separador}${e.indicaciones}` : ''}`
  }
  return e.estado === 'FINALIZADO' ? 'El resultado está por publicarse.' : 'El estudio está en proceso.'
}

export function deEstudio(e: EstudioV1): ResultadoPortal | null {
  if (e.tipo === 'NOTA') return null
  return {
    ordenId: e.id,
    estudio: e.nombre,
    tipo: e.tipo,
    estado: e.estado === 'DISPONIBLE' ? 'DISPONIBLE' : 'EN_PROCESO',
    fecha: e.fecha,
    resumen: resumen(e),
    programadoPara: e.estado === 'EN_PROCESO' && e.programadoPara ? horaLocal(e.programadoPara) : null,
    indicaciones: e.indicaciones ?? null,
  }
}

export async function expediente(pacienteId: number): Promise<ExpedientePortal> {
  const expedientes = (await api.get<ExpedienteV1[]>('/api/v1/portal/expedientes')).map(deExpediente)
  const paciente = expedientes.find((p) => p.pacienteId === pacienteId)
  if (!paciente) throw new ApiError(404, 'NO_ENCONTRADO', 'Ese expediente no está en tu cuenta.')
  const cita = await api.get<ProximaCitaV1>(`/api/v1/portal/expedientes/${pacienteId}/proxima-cita`)
  try {
    const pagina = await api.get<{ contenido?: EstudioV1[] }>(`/api/v1/portal/expedientes/${pacienteId}/estudios?tamano=50`)
    const resultados = (pagina.contenido ?? []).map(deEstudio).filter((r): r is ResultadoPortal => r !== null)
    return { paciente, portalActivo: true, proximaCita: cita.cita ? deCita(cita.cita, pacienteId) : null, resultados }
  } catch (e) {
    // La institución ocultó el portal: se muestra el aviso en lugar de los resultados.
    if (e instanceof ApiError && e.codigo === 'PORTAL_NO_DISPONIBLE') {
      return { paciente, portalActivo: false, proximaCita: cita.cita ? deCita(cita.cita, pacienteId) : null, resultados: [] }
    }
    throw e
  }
}

export const urlPdf = (pacienteId: number, id: number, tipo: 'LABORATORIO' | 'IMAGEN', descargar: boolean) =>
  `/api/v1/portal/expedientes/${pacienteId}/estudios/${tipo}/${id}/pdf${descargar ? '?descarga=true' : ''}`

export const urlIcsEstudio = (pacienteId: number, tipo: 'LABORATORIO' | 'IMAGEN', id: number) =>
  `/api/v1/portal/expedientes/${pacienteId}/estudios/${tipo}/${id}/calendario`

export const urlIcs = (pacienteId: number, citaId: number) => `/api/v1/portal/expedientes/${pacienteId}/citas/${citaId}/calendario`

export async function preferencias(): Promise<Preferencias> {
  const p = await api.get<PreferenciasV1>('/api/v1/portal/preferencias')
  return { citas: p.unDiaAntes, resultados: p.resultadosNuevos, dosHorasAntes: p.dosHorasAntes }
}

export async function cambiarPreferencias(p: Preferencias): Promise<Preferencias> {
  const r = await api.put<PreferenciasV1>('/api/v1/portal/preferencias', {
    unDiaAntes: p.citas,
    dosHorasAntes: p.dosHorasAntes ?? p.citas,
    resultadosNuevos: p.resultados,
  })
  return { citas: r.unDiaAntes, resultados: r.resultadosNuevos, dosHorasAntes: r.dosHorasAntes }
}

/** Aviso de la campana tal como lo manda maya-main (mvp4). */
interface NotificacionV1 {
  id: number
  pacienteId: number
  tipo:
    | 'RESULTADOS_DISPONIBLES'
    | 'RECORDATORIO_CITA'
    | 'RECORDATORIO_ESTUDIO'
    | 'CONFIRMACION_ESTUDIO'
    | 'CITA_REPROGRAMADA'
    | 'CITA_CANCELADA'
  objeto: 'CITA' | 'LABORATORIO' | 'IMAGEN' | 'NOTA'
  objetoId: number
  titulo: string
  texto: string
  fecha: string
  leida: boolean
}

/** Traduce el aviso de maya-main al tipo de la pantalla: `RESULTADOS_DISPONIBLES` es `RESULTADO_LISTO`. */
function deNotificacion(n: NotificacionV1): Notificacion {
  return {
    id: n.id,
    pacienteId: n.pacienteId,
    tipo: n.tipo === 'RESULTADOS_DISPONIBLES' ? 'RESULTADO_LISTO' : n.tipo,
    titulo: n.titulo,
    cuerpo: n.texto,
    citaId: n.objeto === 'CITA' ? n.objetoId : null,
    creadaEn: n.fecha,
    leida: n.leida,
    ordenId: n.objeto === 'CITA' || n.objeto === 'NOTA' ? null : n.objetoId,
  }
}

/** Los avisos enviados a la cuenta, con su marca de leído. */
export async function notificaciones(): Promise<Notificacion[]> {
  return (await api.get<NotificacionV1[]>('/api/v1/portal/notificaciones')).map(deNotificacion)
}

/** Marca leídos los avisos de la cuenta. */
export async function marcarNotificacionesLeidas(): Promise<void> {
  await api.post<void>('/api/v1/portal/notificaciones/leidas')
}
