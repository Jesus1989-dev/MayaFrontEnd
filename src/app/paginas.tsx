import { useRouteError } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'

export function ErrorDeRuta() {
  const error = useRouteError()
  return <EstadoError codigo={error instanceof ApiError ? error.codigo : 'ERROR_INTERNO'} />
}

/** Ruta que no existe: estado 404 del mockup 12; la acción lleva al inicio del rol. */
export function NoEncontrada() {
  return <EstadoError codigo="NO_ENCONTRADO" rutaBusqueda="/" />
}
