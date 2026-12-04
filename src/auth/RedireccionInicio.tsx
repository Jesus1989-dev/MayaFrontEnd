import { Navigate } from 'react-router'
import { rutaInicio, useSesion } from './sesion'

/** La raíz lleva a la pantalla inicial del rol. Se usa dentro de RutaProtegida, que ya cargó la sesión. */
export function RedireccionInicio() {
  const { data } = useSesion()
  return data ? <Navigate to={rutaInicio(data.rol)} replace /> : null
}
