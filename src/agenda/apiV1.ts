/**
 * Agenda y citas contra maya-main (/api/v1, mvp1.yaml). Traduce a los tipos de agenda/api.ts y enfermeria/api.ts.
 *
 * Diferencias que se resuelven aquí:
 * - Las horas vienen como momentos (`inicio`) y se muestran en la hora del equipo (la del hospital).
 * - Estados: NO_PRESENTADO → NO_SE_PRESENTO; REPROGRAMADA (la cita vieja de una reprogramación) → CANCELADA.
 *   maya-main no tiene "en consulta" ni "atendida": la cita queda en LLEGO.
 * - La agenda no dice de quién es un espacio ocupado (regla de maya-main), así que `cita` va en null.
 * - El tipo "automático" se decide como en maya-main: subsecuente si el paciente ya tiene médico de seguimiento.
 * - Reprogramar pide un motivo; la pantalla no lo captura y se manda uno fijo.
 */
import { ApiError, api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp1'
import type { CitaDelDia } from '../enfermeria/api'
import type { Agenda, EstadoCita, Medico, SolicitudCita, TipoCita, VistaCita } from './api'

type CitaV1 = components['schemas']['Cita']
type DisponibilidadV1 = components['schemas']['Disponibilidad']
type MedicoV1 = components['schemas']['MedicoAgenda']
type PacienteV1 = components['schemas']['Paciente']

const dosDigitos = (n: number) => String(n).padStart(2, '0')

/** "2026-12-03T15:00:00Z" → { fecha: "2026-12-03", hora: "09:00" } en la hora del equipo. */
export function fechaYHora(momento: string): { fecha: string; hora: string } {
  const d = new Date(momento)
  return {
    fecha: `${d.getFullYear()}-${dosDigitos(d.getMonth() + 1)}-${dosDigitos(d.getDate())}`,
    hora: `${dosDigitos(d.getHours())}:${dosDigitos(d.getMinutes())}`,
  }
}

/** Fecha y hora locales del equipo → momento ISO (UTC) para maya-main. */
export function momento(fecha: string, hora: string): string {
  return new Date(`${fecha}T${hora}:00`).toISOString()
}

const ESTADOS: Record<CitaV1['estado'], EstadoCita> = {
  PROGRAMADA: 'PROGRAMADA',
  LLEGO: 'LLEGO',
  NO_PRESENTADO: 'NO_SE_PRESENTO',
  REPROGRAMADA: 'CANCELADA',
  CANCELADA: 'CANCELADA',
}

export function deCita(c: CitaV1): VistaCita {
  const { fecha, hora } = fechaYHora(c.inicio)
  return {
    id: c.id,
    pacienteId: c.pacienteId,
    paciente: c.pacienteNombre ?? '',
    numeroExpediente: c.numeroExpediente ?? '',
    medicoId: c.medicoId,
    fecha,
    hora,
    tipo: c.tipo,
    motivo: c.motivo ?? '',
    estado: ESTADOS[c.estado],
  }
}

export function deCitaDelDia(c: CitaV1): CitaDelDia {
  const v = deCita(c)
  return {
    id: v.id,
    hora: v.hora,
    pacienteId: v.pacienteId,
    paciente: v.paciente,
    numeroExpediente: v.numeroExpediente,
    curp: c.pacienteCurp ?? '',
    medicoId: v.medicoId,
    medico: c.medicoNombre ?? '',
    tipo: v.tipo,
    motivo: v.motivo,
    estado: v.estado,
    notaFirmada: c.notaFirmada ?? false,
  }
}

export async function medicos(): Promise<Medico[]> {
  const lista = await api.get<MedicoV1[]>('/api/v1/medicos')
  return lista.map((m) => ({
    id: m.id,
    nombre: m.nombreCompleto,
    especialidad: m.especialidad ?? null,
    confirmanLlegada: m.confirmanLlegada,
    loAtiendes: m.loAtiendes,
  }))
}

/** Con `tipo`, los espacios duran lo de ese tipo de cita (primera vez 20 min, subsecuente 15; reunión del 04/12). */
export async function agenda(medicoId: number, fecha: string, tipo?: TipoCita): Promise<Agenda> {
  const [disponibilidad, lista] = await Promise.all([
    api.get<DisponibilidadV1>(
      `/api/v1/agenda/disponibilidad?medicoId=${medicoId}&fecha=${fecha}${tipo ? `&tipo=${tipo}` : ''}`,
    ),
    medicos(),
  ])
  const medico = lista.find((m) => m.id === medicoId) ?? { id: medicoId, nombre: '', especialidad: null }
  return {
    fecha,
    medico,
    duracionMinutos: disponibilidad.duracionCitaMinutos,
    horarios: disponibilidad.espacios.map((e) => ({
      hora: fechaYHora(e.inicio).hora,
      estado: e.disponible ? 'DISPONIBLE' : 'OCUPADO',
      estadoCita: e.estadoCita ? ESTADOS[e.estadoCita] : null,
      cita: null,
    })),
  }
}

/**
 * Tipo «automático». Con médico, lo decide maya-main por especialidad (revisión de Angie del 10/12): subsecuente si el
 * paciente ya fue atendido en la especialidad del médico. Sin médico («Todos»), subsecuente si ya tiene médico de
 * seguimiento.
 */
export async function tipoAutomatico(pacienteId: number, medicoId?: number | null): Promise<TipoCita> {
  if (medicoId) {
    const sugerido = await api.get<{ tipo: TipoCita }>(`/api/v1/pacientes/${pacienteId}/tipo-cita?medicoId=${medicoId}`)
    return sugerido.tipo
  }
  const paciente = await api.get<PacienteV1>(`/api/v1/pacientes/${pacienteId}`)
  return paciente.medicoSeguimientoId ? 'SUBSECUENTE' : 'PRIMERA_VEZ'
}

export async function crear(s: SolicitudCita): Promise<VistaCita> {
  const tipo = s.tipo || (await tipoAutomatico(s.pacienteId, s.medicoId))
  try {
    return deCita(
      await api.post<CitaV1>('/api/v1/citas', {
        pacienteId: s.pacienteId,
        medicoId: s.medicoId,
        inicio: momento(s.fecha, s.hora),
        tipo,
        motivo: s.motivo,
      }),
    )
  } catch (e) {
    throw adaptarError(e)
  }
}

/**
 * Choque de horario: la pantalla espera `disponibles` con horas ("09:30"); maya-main manda `horariosSugeridos` como
 * momentos. Un error de `inicio` es de la hora elegida.
 */
function adaptarError(e: unknown): unknown {
  if (!(e instanceof ApiError)) return e
  const sugeridos = (e.datos.horariosSugeridos as string[] | undefined) ?? []
  const datos = sugeridos.length ? { ...e.datos, disponibles: sugeridos.map((m) => fechaYHora(m).hora) } : e.datos
  const errores = e.errores.map((c) => (c.campo === 'inicio' ? { ...c, campo: 'hora' } : c))
  return new ApiError(e.status, e.codigo, e.message, errores, datos)
}

/**
 * Citas de hoy sin las canceladas ni las reprogramadas (su nueva cita ya es otra), como el backend actual. maya-main no
 * tiene el estado «En consulta»: la llegada con somatometría ya registrada pasa a ese estado, igual que en el backend
 * actual, para que no siga en espera de signos ni diga «Sin somatometría» (revisión de la recepción del 06/12). Una
 * cita con nota firmada queda como «Atendida»: ya no se le captura somatometría.
 */
export async function citasDeHoy(): Promise<CitaDelDia[]> {
  const citas = (await api.get<CitaV1[]>('/api/v1/citas/hoy'))
    .filter((c) => c.estado !== 'CANCELADA' && c.estado !== 'REPROGRAMADA')
    .map(deCitaDelDia)
    .map((c): CitaDelDia => (c.notaFirmada ? { ...c, estado: 'ATENDIDA' } : c))
  const llegadas = citas.filter((c) => c.estado === 'LLEGO').map((c) => c.id)
  if (llegadas.length === 0) return citas
  // El backend acepta hasta 200 citas por consulta: con más llegadas en el día, se pregunta por grupos.
  const grupos: number[][] = []
  for (let i = 0; i < llegadas.length; i += 200) grupos.push(llegadas.slice(i, i + 200))
  const respuestas = await Promise.all(
    grupos.map((g) =>
      api.get<{ citaIds: number[] }>(`/api/v1/somatometria/registradas?${g.map((id) => `citaId=${id}`).join('&')}`),
    ),
  )
  const medidas = new Set(respuestas.flatMap((r) => r.citaIds))
  return citas.map((c) => (c.estado === 'LLEGO' && medidas.has(c.id) ? { ...c, estado: 'EN_CONSULTA' } : c))
}

export async function accion(id: number, que: 'llegada' | 'no-show'): Promise<VistaCita> {
  const ruta = que === 'llegada' ? 'llegada' : 'no-presentado'
  return deCita(await api.post<CitaV1>(`/api/v1/citas/${id}/${ruta}`))
}

/** Al reprogramar se elige si es primera vez o subsecuente; la nueva cita dura lo de ese tipo. */
export async function reprogramar(id: number, fecha: string, hora: string, tipo?: TipoCita): Promise<VistaCita> {
  return deCita(
    await api.post<CitaV1>(`/api/v1/citas/${id}/reprogramacion`, {
      nuevoInicio: momento(fecha, hora),
      motivo: 'Reprogramada porque el paciente no se presentó.',
      ...(tipo ? { tipo } : {}),
    }),
  )
}

/** Citas programadas del paciente de hoy en adelante (las del médico, si quien pregunta es médico). */
export async function proximasDePaciente(pacienteId: number): Promise<VistaCita[]> {
  return (await api.get<CitaV1[]>(`/api/v1/pacientes/${pacienteId}/citas-proximas`)).map(deCita)
}

/**
 * «Cambiar a ficha» (reunión con el cliente del 04/12): lo de hoy es una ficha y lo futuro una cita. La cita futura
 * pasa al primer horario libre de hoy con el mismo médico y el mismo tipo.
 */
export async function cambiarAFicha(cita: VistaCita): Promise<VistaCita> {
  const ahora = fechaYHora(new Date().toISOString())
  const deHoy = await agenda(cita.medicoId, ahora.fecha, cita.tipo)
  const libre = deHoy.horarios.find((e) => e.estado === 'DISPONIBLE' && e.hora > ahora.hora)
  if (!libre) throw new Error('Hoy ya no quedan horarios libres con este médico.')
  try {
    return deCita(
      await api.post<CitaV1>(`/api/v1/citas/${cita.id}/reprogramacion`, {
        nuevoInicio: momento(ahora.fecha, libre.hora),
        motivo: 'Cambio de cita a ficha: se atiende hoy.',
        tipo: cita.tipo,
      }),
    )
  } catch (e) {
    throw adaptarError(e)
  }
}
