/** "No procede estudio" (audio del 01/12): tipos y catálogos comunes a laboratorio e imagen. */

export type CausaNoProcede = 'EQUIPO' | 'PACIENTE'

export interface DatosNoProcede {
  causa: CausaNoProcede
  motivo: string
  /** Solo por el equipo médico: tiempo estimado para la nueva visita. */
  fecha?: string
  observaciones?: string
}

/** Catálogos provisionales: el cliente entregará los definitivos (audio del 01/12). */
export const MOTIVOS = {
  laboratorio: {
    equipo: ['No hay reactivos en existencia', 'No hay insumos en existencia', 'Equipo descompuesto', 'Equipo en mantenimiento', 'Otro'],
    paciente: ['No cumplió indicaciones (ayuno o preparación)', 'Llegó enfermo (p. ej. con gripa)', 'Rechazó el estudio', 'Otro'],
  },
  imagen: {
    equipo: ['Equipo descompuesto', 'Equipo en mantenimiento', 'Sin insumos (p. ej. no hay placas)', 'Otro'],
    paciente: ['No cumplió indicaciones (ayuno o vejiga llena)', 'Llegó enfermo (p. ej. con gripa)', 'Rechazó el estudio', 'Otro'],
  },
} as const

/** Fecha local en formato del campo de fecha (aaaa-mm-dd), n días después de hoy. */
export function enDias(n: number) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const AL_NO_PROCEDER =
  'Al firmar, el evento queda en la bitácora y el médico recibe un aviso para decidir. La orden vuelve a "Por programar".'

/** maya-main, imagen (demo del 04/12): el estudio que no procede regresa al médico y ya no vuelve a la recepción. */
export const AL_NO_PROCEDER_IMAGEN =
  'Al firmar, el evento queda en la bitácora y el estudio regresa al médico para que decida si hace una nueva solicitud.'
