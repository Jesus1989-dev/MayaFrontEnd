import { useLocation } from 'react-router'
import { useSesion } from '../auth/sesion'

/**
 * Quién usa las pantallas de llegada y somatometría: enfermería, el médico (enlaces a su propio menú) o la recepción del
 * consultorio, que las ve en su menú como «Citas del consultorio» (revisión del 06/12).
 */
export function useArea() {
  const { pathname } = useLocation()
  const rol = useSesion().data?.rol
  if (pathname.startsWith('/medico')) return { base: '/medico', nombre: 'Consultorio', citas: 'Mis citas de hoy' }
  if (rol === 'RECEPCION') return { base: '/enfermeria', nombre: 'Recepción', citas: 'Citas del consultorio' }
  return { base: '/enfermeria', nombre: 'Enfermería', citas: 'Mis citas de hoy' }
}
