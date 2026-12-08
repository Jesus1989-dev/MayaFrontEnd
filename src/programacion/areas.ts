import type { ResultadoProgramacion } from './api'
import { LUGAR_LABORATORIO } from './apiV1'

/**
 * "…aparecen en la agenda de laboratorio" / "…de imagen" (mockups 01 y 06 del módulo 3). El lugar del laboratorio es
 * «Módulo n» en el backend actual y «Laboratorio clínico» en maya-main (revisión del 06/12: decía «agenda de imagen»).
 */
export function areas(r: ResultadoProgramacion) {
  const esLaboratorio = (lugar: string | null) => !!lugar && (lugar.startsWith('Módulo') || lugar === LUGAR_LABORATORIO)
  const lab = r.programados.some((p) => esLaboratorio(p.lugar))
  const img = r.programados.some((p) => !esLaboratorio(p.lugar))
  return lab && img ? 'laboratorio y en la de imagen' : lab ? 'laboratorio' : 'imagen'
}
