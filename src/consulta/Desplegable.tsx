import type { ReactNode } from 'react'

/**
 * Apartado desplegable de la consulta (Angie, 08/12): el médico lo abre para llenarlo y lo contrae al terminar. El
 * contenido sigue en la página aunque esté contraído, así que lo escrito no se pierde.
 */
export function Desplegable({
  titulo,
  insignia,
  abierto = true,
  tono = 'exito',
  children,
}: {
  titulo: string
  insignia?: string
  abierto?: boolean
  tono?: 'exito' | 'aviso'
  children: ReactNode
}) {
  return (
    <details className="desplegable" open={abierto}>
      <summary className="desplegable__titulo">
        {titulo}
        {insignia && <span className={`insignia insignia--${tono} antecedentes__estado`}>{insignia}</span>}
      </summary>
      <div className="desplegable__cuerpo">{children}</div>
    </details>
  )
}
