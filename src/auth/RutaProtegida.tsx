import { Navigate, useLocation, useNavigate } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { LayoutPrincipal } from '../shared/layout/LayoutPrincipal'
import { aUsuario, useCerrarSesion, useSesion } from './sesion'

/** Envuelve las pantallas que requieren sesión: sin sesión manda al login, con sesión pinta el layout. */
export function RutaProtegida() {
  const sesion = useSesion()
  const cerrar = useCerrarSesion()
  const navigate = useNavigate()
  const location = useLocation()

  if (sesion.isPending) {
    return <p className="cargando">Cargando…</p>
  }

  if (sesion.isError) {
    if (sesion.error instanceof ApiError && sesion.error.status === 401) {
      return <Navigate to="/login" replace state={{ desde: location.pathname }} />
    }
    const codigo = sesion.error instanceof ApiError ? sesion.error.codigo : 'ERROR_INTERNO'
    return <EstadoError codigo={codigo} />
  }

  const alCerrarSesion = () =>
    cerrar.mutate(undefined, { onSettled: () => navigate('/login', { replace: true }) })

  return <LayoutPrincipal usuario={aUsuario(sesion.data)} alCerrarSesion={alCerrarSesion} />
}
