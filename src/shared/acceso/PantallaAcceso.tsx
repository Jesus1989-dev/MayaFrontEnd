import type { ReactNode } from 'react'
import { Marca } from '../marca/Marca'
import './PantallaAcceso.css'

interface Props {
  /** Texto bajo la firma, en el panel de marca. */
  descripcion: string
  children: ReactNode
}

/**
 * Pantalla de acceso compartida por la app del personal y el portal del paciente (diseño de referencia del
 * Manual de identidad): panel de marca con la firma horizontal y el águila como marca de agua, y el formulario
 * a la derecha sobre una superficie un tono más clara.
 */
export function PantallaAcceso({ descripcion, children }: Props) {
  return (
    <div className="login">
      <section className="login__marca">
        <Marca version="horizontal" ancho={420} className="login__firma" />
        <Marca version="compacta" ancho={180} className="login__firma-compacta" />
        <p className="login__descripcion">{descripcion}</p>
        <Marca version="isotipo" decorativo className="login__agua" />
      </section>
      <section className="login__panel">{children}</section>
    </div>
  )
}
