import type { ProximaCita } from './api'

/** "2026-12-24T09:30:00" → "20261224T093000" (hora local de la Ciudad de México). */
const compacta = (fecha: string) => fecha.replace(/[-:]/g, '').slice(0, 15)

function textos(c: ProximaCita) {
  const titulo = `Cita con ${c.medico}`
  const lugar = [c.consultorio, c.institucion].filter(Boolean).join(' · ')
  const detalle = `${c.especialidad ? `${c.especialidad}. ` : ''}Llega 15 minutos antes.`
  return { titulo, lugar, detalle }
}

/** Evento prellenado en Google Calendar (pantalla 20). */
export function enlaceGoogle(c: ProximaCita): string {
  const { titulo, lugar, detalle } = textos(c)
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: titulo,
    dates: `${compacta(c.inicio)}/${compacta(c.fin)}`,
    ctz: 'America/Mexico_City',
    details: detalle,
    location: lugar,
  })
  return `https://calendar.google.com/calendar/render?${p}`
}

/** Evento prellenado en Outlook (pantalla 20). */
export function enlaceOutlook(c: ProximaCita): string {
  const { titulo, lugar, detalle } = textos(c)
  const p = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: titulo,
    startdt: c.inicio,
    enddt: c.fin,
    location: lugar,
    body: detalle,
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

/** "2026-11-26" → "26/11/2026" */
export const fechaCorta = (fecha: string) => fecha.split('-').reverse().join('/')
