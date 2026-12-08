import { anchosCode128B } from './code128'

const ZONA_SILENCIO = 10 // módulos en blanco a cada lado, como pide la norma

/** Código de barras Code 128 en SVG: nítido en pantalla y al imprimir, a cualquier tamaño. */
export function CodigoBarras({ valor, alto = 40, className }: { valor: string; alto?: number; className?: string }) {
  const anchos = anchosCode128B(valor)
  const total = anchos.reduce((t, a) => t + a, 0) + ZONA_SILENCIO * 2
  // Posición de cada elemento: la suma de los anteriores (barras en los pares, espacios en los impares).
  const inicios = anchos.map((_, i) => ZONA_SILENCIO + anchos.slice(0, i).reduce((t, a) => t + a, 0))
  const barras = anchos.map((ancho, i) =>
    i % 2 === 0 ? <rect key={i} x={inicios[i]} y={0} width={ancho} height={alto} /> : null,
  )
  return (
    <svg
      className={className}
      viewBox={`0 0 ${total} ${alto}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Código de barras ${valor}`}
      shapeRendering="crispEdges"
    >
      <rect width={total} height={alto} fill="#fff" />
      <g fill="#000">{barras}</g>
    </svg>
  )
}
