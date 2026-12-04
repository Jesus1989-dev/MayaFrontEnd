import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { EstadoError } from '../shared/errores/EstadoError'
import { LayoutPaciente } from './LayoutPaciente'
import { PaginaEntrar } from './PaginaEntrar'
import { PaginaInicio } from './PaginaInicio'
import { PaginaNotificaciones } from './PaginaNotificaciones'
import { PaginaRegistro } from './PaginaRegistro'

/** Rutas del portal del paciente (Módulo 4), bajo /portal. */
export const rutasPaciente: RouteObject[] = [
  { path: '/entrar', element: <PaginaEntrar /> },
  { path: '/registro', element: <PaginaRegistro /> },
  {
    path: '/',
    element: <LayoutPaciente />,
    children: [
      { index: true, element: <Navigate to="/inicio" replace /> },
      { path: 'inicio', element: <PaginaInicio /> },
      { path: 'notificaciones', element: <PaginaNotificaciones /> },
      {
        path: '*',
        element: <EstadoError codigo="NO_ENCONTRADO" rutaInicio="/inicio" rutaLogin="/entrar" rutaBusqueda="/inicio" />,
      },
    ],
  },
]

// En la web vive en /portal; en la app móvil (Capacitor) es toda la app: VITE_PORTAL_BASE=/
export const routerPaciente = createBrowserRouter(rutasPaciente, {
  basename: (import.meta.env.VITE_PORTAL_BASE as string | undefined) ?? '/portal',
})
