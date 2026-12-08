/** Por qué una sala o un equipo está fuera de servicio (reunión con el cliente del 04/12). */
export type MotivoFueraDeServicio =
  | 'SIN_REACTIVOS'
  | 'SIN_INSUMOS'
  | 'MANTENIMIENTO'
  | 'DESCOMPUESTO'
  | 'CALIBRACION'
  | 'LIMPIEZA'
  | 'FALLA_ELECTRICA'
  | 'SIN_PERSONAL'
  | 'ACTUALIZACION'
  | 'OTRO'
export type EstadoEquipo = 'DISPONIBLE' | 'FUERA_DE_SERVICIO'

export const MOTIVOS: Record<MotivoFueraDeServicio, string> = {
  SIN_REACTIVOS: 'Sin reactivos',
  SIN_INSUMOS: 'Sin insumos',
  MANTENIMIENTO: 'En mantenimiento',
  DESCOMPUESTO: 'Descompuesto',
  CALIBRACION: 'En calibración',
  LIMPIEZA: 'Limpieza y desinfección',
  FALLA_ELECTRICA: 'Falla eléctrica',
  SIN_PERSONAL: 'Sin personal',
  ACTUALIZACION: 'Actualización de software',
  OTRO: 'Otro',
}

/** Cambio de estado que piden las pantallas de control. */
export interface CambioEquipo {
  id: number
  estado: EstadoEquipo
  motivo?: MotivoFueraDeServicio
  observaciones?: string
}
