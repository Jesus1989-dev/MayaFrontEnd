import { NavLink, Outlet, useMatches } from 'react-router'
import { Marca } from '../marca/Marca'
import { SelectorApariencia } from '../apariencia/SelectorApariencia'
import { MENUS, NOMBRE_ROL, type Usuario } from './menus'
import './LayoutPrincipal.css'

interface Props {
  usuario: Usuario
  alCerrarSesion?: () => void
}

/** Estructura común: barra lateral por rol, tarjeta del usuario y contenido de la ruta. */
export function LayoutPrincipal({ usuario, alCerrarSesion }: Props) {
  // Pantallas de trabajo a pantalla completa (visor del especialista, mockup 08): sin barra lateral.
  const pantallaCompleta = useMatches().some((m) => (m.handle as { pantallaCompleta?: boolean } | undefined)?.pantallaCompleta)
  if (pantallaCompleta) return <Outlet />

  return (
    <div className="layout">
      <aside className="layout__lateral">
        <div className="layout__marca">
          <Marca version="compacta" ancho={150} />
        </div>

        <nav aria-label="Menú principal" className="menu">
          {MENUS[usuario.rol].map((opcion) => (
            <NavLink key={opcion.ruta} to={opcion.ruta} className="menu__opcion">
              {opcion.etiqueta}
            </NavLink>
          ))}
        </nav>

        <div className="tarjeta-usuario">
          <p className="tarjeta-usuario__nombre">{usuario.nombre}</p>
          <p className="tarjeta-usuario__rol">
            {usuario.rol === 'AUDITOR' ? NOMBRE_ROL.AUDITOR : `${NOMBRE_ROL[usuario.rol]} · ${usuario.institucion}`}
          </p>
          <SelectorApariencia className="tarjeta-usuario__apariencia" />
          {alCerrarSesion && (
            <button type="button" className="tarjeta-usuario__salir" onClick={alCerrarSesion}>
              Cerrar sesión
            </button>
          )}
        </div>
      </aside>

      <main className="layout__contenido">
        <Outlet />
      </main>
    </div>
  )
}
