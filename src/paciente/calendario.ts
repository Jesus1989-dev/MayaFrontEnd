import type { ProximaCita, ResultadoPortal } from './api'

/** Evento para Google Calendar, Outlook o el archivo .ics (pantalla 20); fechas en hora local de la institución. */
export interface EventoCalendario {
  titulo: string
  inicio: string
  fin: string
  lugar: string
  detalle: string
}

/**
 * «2026-12-24T09:30:00-06:00» → «2026-12-24T09:30:00»: la hora local de la institución, sin pasarla a UTC. Antes se
 * usaba toISOString() y la tarjeta y Google mostraban la hora UTC (una cita de las 09:30 salía a las 15:30).
 */
export const horaLocal = (fecha: string) => fecha.slice(0, 19)

/** Suma minutos a una hora local «aaaa-mm-ddThh:mm:ss» sin depender de la zona del navegador. */
export function sumarMinutos(local: string, minutos: number): string {
  const [dia, hora] = local.split('T')
  const [a, m, d] = dia.split('-').map(Number)
  const [h, min, seg] = hora.split(':').map(Number)
  return new Date(Date.UTC(a, m - 1, d, h, min + minutos, seg || 0)).toISOString().slice(0, 19)
}

/** "2026-12-24T09:30:00" → "20261224T093000" (hora local de la Ciudad de México). */
const compacta = (fecha: string) => fecha.replace(/[-:]/g, '').slice(0, 15)

export function eventoDeCita(c: ProximaCita): EventoCalendario {
  return {
    titulo: `Cita con ${c.medico}`,
    inicio: c.inicio,
    fin: c.fin,
    lugar: [c.consultorio, c.institucion].filter(Boolean).join(' · '),
    detalle: `${c.especialidad ? `${c.especialidad}. ` : ''}Llega 15 minutos antes.`,
  }
}

/** Duración de un estudio en el calendario: la misma que usa el .ics del backend (30 min). */
export const DURACION_ESTUDIO_MIN = 30

export function eventoDeEstudio(r: ResultadoPortal & { programadoPara: string }): EventoCalendario {
  const tipo = r.tipo === 'IMAGEN' ? 'imagen' : 'laboratorio'
  return {
    titulo: `Estudio de ${tipo} · ${r.estudio}`,
    inicio: r.programadoPara,
    fin: sumarMinutos(r.programadoPara, DURACION_ESTUDIO_MIN),
    lugar: r.tipo === 'IMAGEN' ? 'Imagenología' : 'Laboratorio clínico',
    detalle: `Estudio: ${r.estudio}.${r.indicaciones ? ` Indicaciones: ${r.indicaciones}` : ''}`,
  }
}

/** Evento prellenado en Google Calendar (pantalla 20). */
export function enlaceGoogle(e: EventoCalendario): string {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.titulo,
    dates: `${compacta(e.inicio)}/${compacta(e.fin)}`,
    ctz: 'America/Mexico_City',
    details: e.detalle,
    location: e.lugar,
  })
  return `https://calendar.google.com/calendar/render?${p}`
}

/** Evento prellenado en Outlook (pantalla 20). */
export function enlaceOutlook(e: EventoCalendario): string {
  const p = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: e.titulo,
    startdt: e.inicio,
    enddt: e.fin,
    location: e.lugar,
    body: e.detalle,
  })
  return `https://outlook.live.com/calendar/0/deeplink/compose?${p}`
}

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** "2026-12-24T09:30:00" → "Jueves 24 de diciembre · 09:30", como el mockup 11. */
export function fechaCita(fecha: string): string {
  const [dia, hora] = fecha.split('T')
  const [a, m, d] = dia.split('-').map(Number)
  const semana = DIAS[new Date(a, m - 1, d).getDay()]
  return `${semana} ${d} de ${MESES[m - 1]} · ${hora.slice(0, 5)}`
}

/**
 * «06/12/2026». Acepta la fecha sola (aaaa-mm-dd) o con hora (ISO de maya-main, en hora local); antes, la ISO salía
 * revuelta («06:00/06T10:30:00/12/2026», revisión del 06/12).
 */
export const fechaCorta = (fecha: string) => {
  if (!fecha.includes('T')) return fecha.split('-').reverse().join('/')
  const f = new Date(fecha)
  return `${String(f.getDate()).padStart(2, '0')}/${String(f.getMonth() + 1).padStart(2, '0')}/${f.getFullYear()}`
}
