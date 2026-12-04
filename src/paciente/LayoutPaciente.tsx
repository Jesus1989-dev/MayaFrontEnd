import { useEffect } from 'react'
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { IconoCampana } from '../shared/iconos/IconoCampana'
import { Marca } from '../shared/marca/Marca'
import { useInicio, useNotificaciones, useSalir, useSesionPaciente } from './api'
import { avisarNuevas } from './pwa'
import './paciente.css'

/** Firma compacta del portal (Manual de identidad: sin divisor ni descriptor en encabezados móviles). */
export function MarcaMaya() {
  return <Marca version="compacta" ancho={140} className="portal-marca" />
}

/** Páginas del portal con sesión: cabecera "Hola, María", campana y salir. */
export function LayoutPaciente() {
  const sesion = useSesionPaciente()
  const location = useLocation()

  if (sesion.isPending) return <p className="cargando">Cargando…</p>
  if (sesion.isError) {
    if (sesion.error instanceof ApiError && sesion.error.status === 401) {
      return <Navigate to="/entrar" replace state={{ desde: location.pathname + location.search }} />
    }
    return (
      <main className="portal">
        <EstadoError
          codigo={sesion.error instanceof ApiError ? sesion.error.codigo : 'ERROR_INTERNO'}
          rutaInicio="/inicio"
          rutaLogin="/entrar"
          rutaBusqueda="/inicio"
        />
      </main>
    )
  }
  return <ConSesion />
}

function ConSesion() {
  const inicio = useInicio()
  const notificaciones = useNotificaciones()
  const salir = useSalir()
  const navigate = useNavigate()
  const sinLeer = (notificaciones.data ?? []).filter((n) => !n.leida).length

  useEffect(() => {
    if (notificaciones.data) avisarNuevas(notificaciones.data)
  }, [notificaciones.data])

  return (
    <div className="portal">
      <header className="portal__cabecera">
        <Link to="/inicio" aria-label="Inicio del portal">
          <MarcaMaya />
        </Link>
        <div className="portal__usuario">
          <p>Hola, {inicio.data?.nombre ?? '…'}</p>
          <div className="portal__acciones">
            <Link to="/notificaciones" className="portal__campana" aria-label={`Notificaciones${sinLeer ? ` (${sinLeer} sin leer)` : ''}`}>
              <IconoCampana />
              {sinLeer > 0 && <span className="portal__contador">{sinLeer}</span>}
            </Link>
            <button
              type="button"
              className="enlace"
              onClick={() => salir.mutate(undefined, { onSettled: () => navigate('/entrar', { replace: true }) })}
            >
              Salir
            </button>
          </div>
        </div>
      </header>
      <main className="portal__contenido">
        <Outlet />
      </main>
    </div>
  )
}
