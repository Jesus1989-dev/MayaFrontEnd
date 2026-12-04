import { ESTADOS_CITA, type CitaDelDia } from './api'
import './enfermeria.css'

export function InsigniaCita({ estado }: { estado: CitaDelDia['estado'] }) {
  const { texto, tono } = ESTADOS_CITA[estado]
  return <span className={`insignia insignia--${tono}`}>{texto}</span>
}
