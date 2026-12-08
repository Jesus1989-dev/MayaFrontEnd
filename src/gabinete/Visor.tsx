import { useRef, useState, type PointerEvent, type WheelEvent } from 'react'
import { urlImagen, type Serie } from './api'

type Herramienta = 'acercar' | 'desplazar' | 'brillo' | 'medir'

const HERRAMIENTAS: { id: Herramienta; texto: string }[] = [
  { id: 'acercar', texto: 'Acercar' },
  { id: 'desplazar', texto: 'Desplazar' },
  { id: 'brillo', texto: 'Brillo/contraste' },
  { id: 'medir', texto: 'Medir' },
]

/** Lado de las imágenes del PACS simulado, en píxeles. */
const LADO = 512

interface Props {
  orden: number
  series: Serie[]
  /** Rótulo sobre la imagen: "RUIZ SALGADO M.F. · US ABD · 26/11/2026". */
  rotulo: string
  /** Dirección de cada imagen; por omisión, la del PACS simulado del backend actual. */
  fuente?: (serie: number, numero: number) => string
}

interface Linea {
  x1: number
  y1: number
  x2: number
  y2: number
}

/**
 * Visor del gabinete (mockup 08) sobre imágenes del PACS simulado. Las herramientas trabajan con transformaciones y
 * filtros del navegador: no es un visor diagnóstico.
 */
export function Visor({ orden, series, rotulo, fuente = (serie, numero) => urlImagen(orden, serie, numero) }: Props) {
  const [herramienta, setHerramienta] = useState<Herramienta>('brillo')
  const [serie, setSerie] = useState(1)
  const [imagenes, setImagenes] = useState<Record<number, number>>({})
  const [zoom, setZoom] = useState(1)
  const [desplazamiento, setDesplazamiento] = useState({ x: 0, y: 0 })
  const [brillo, setBrillo] = useState(1)
  const [contraste, setContraste] = useState(1)
  const [linea, setLinea] = useState<Linea | null>(null)
  // Píxeles de la imagen original por píxel en pantalla, tomado al empezar a medir.
  const [escala, setEscala] = useState(1)
  const arrastre = useRef<{ x: number; y: number } | null>(null)
  const area = useRef<HTMLDivElement>(null)
  const imagen = useRef<HTMLImageElement>(null)

  const actual = series.find((s) => s.numero === serie) ?? series[0]
  const total = actual.imagenes
  const numero = imagenes[actual.numero] ?? Math.min(12, total)

  const irA = (n: number) => setImagenes((v) => ({ ...v, [actual.numero]: Math.max(1, Math.min(total, n)) }))

  const relativo = (e: PointerEvent) => {
    const r = area.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const alPresionar = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    arrastre.current = { x: e.clientX, y: e.clientY }
    if (herramienta === 'medir') {
      const p = relativo(e)
      const ancho = imagen.current?.getBoundingClientRect().width
      setEscala(ancho ? LADO / ancho : 1)
      setLinea({ x1: p.x, y1: p.y, x2: p.x, y2: p.y })
    }
    if (herramienta === 'acercar') {
      setZoom((z) => Math.max(0.5, Math.min(6, e.shiftKey || e.altKey ? z / 1.25 : z * 1.25)))
    }
  }

  const alMover = (e: PointerEvent<HTMLDivElement>) => {
    const inicio = arrastre.current
    if (!inicio) return
    const dx = e.clientX - inicio.x
    const dy = e.clientY - inicio.y
    if (herramienta === 'desplazar') {
      setDesplazamiento((d) => ({ x: d.x + dx, y: d.y + dy }))
      arrastre.current = { x: e.clientX, y: e.clientY }
    } else if (herramienta === 'brillo') {
      setContraste((c) => Math.max(0.2, Math.min(4, c + dx / 200)))
      setBrillo((b) => Math.max(0.2, Math.min(4, b - dy / 200)))
      arrastre.current = { x: e.clientX, y: e.clientY }
    } else if (herramienta === 'medir') {
      const p = relativo(e)
      setLinea((l) => (l ? { ...l, x2: p.x, y2: p.y } : l))
    }
  }

  const alSoltar = () => {
    arrastre.current = null
  }

  const alRodar = (e: WheelEvent<HTMLDivElement>) => irA(numero + (e.deltaY > 0 ? 1 : -1))

  /** Distancia medida en mm: píxeles en pantalla → píxeles de la imagen original → mm según la escala del PACS. */
  const milimetros = linea ? Math.hypot(linea.x2 - linea.x1, linea.y2 - linea.y1) * escala * actual.mmPorPixel : null

  const restablecer = () => {
    setZoom(1)
    setDesplazamiento({ x: 0, y: 0 })
    setBrillo(1)
    setContraste(1)
    setLinea(null)
  }

  return (
    <div className="visor">
      <div className="visor__barra">
        <div className="visor__herramientas" role="toolbar" aria-label="Herramientas del visor">
          {HERRAMIENTAS.map((h) => (
            <button
              key={h.id}
              type="button"
              aria-pressed={herramienta === h.id}
              className={herramienta === h.id ? 'visor__herramienta visor__herramienta--activa' : 'visor__herramienta'}
              onClick={() => setHerramienta(h.id)}
            >
              {h.texto}
            </button>
          ))}
          <button type="button" className="visor__herramienta" onClick={restablecer}>
            Restablecer
          </button>
        </div>
        <p className="visor__posicion" aria-live="polite">
          Serie {actual.numero} de {series.length} · Imagen {numero} de {total}
        </p>
      </div>

      <div className="visor__cuerpo">
        <ul className="visor__miniaturas" aria-label="Series">
          {series.map((s) => (
            <li key={s.numero}>
              <button
                type="button"
                aria-pressed={s.numero === actual.numero}
                aria-label={`Serie ${s.numero}: ${s.descripcion} (${s.imagenes} imágenes)`}
                className={s.numero === actual.numero ? 'visor__miniatura visor__miniatura--activa' : 'visor__miniatura'}
                onClick={() => setSerie(s.numero)}
              >
                <img src={fuente(s.numero, 1)} alt="" />
              </button>
            </li>
          ))}
        </ul>

        <div
          ref={area}
          className={`visor__area visor__area--${herramienta}`}
          role="img"
          aria-label={`${rotulo} · serie ${actual.numero}, imagen ${numero}`}
          tabIndex={0}
          onPointerDown={alPresionar}
          onPointerMove={alMover}
          onPointerUp={alSoltar}
          onPointerLeave={alSoltar}
          onWheel={alRodar}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowRight') irA(numero + 1)
            if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') irA(numero - 1)
          }}
        >
          <img
            ref={imagen}
            className="visor__imagen"
            src={fuente(actual.numero, numero)}
            alt=""
            draggable={false}
            style={{
              transform: `translate(${desplazamiento.x}px, ${desplazamiento.y}px) scale(${zoom})`,
              filter: `brightness(${brillo}) contrast(${contraste})`,
            }}
          />
          {linea && (
            <svg className="visor__medicion" aria-hidden="true">
              <line x1={linea.x1} y1={linea.y1} x2={linea.x2} y2={linea.y2} />
              <circle cx={linea.x1} cy={linea.y1} r={3} />
              <circle cx={linea.x2} cy={linea.y2} r={3} />
            </svg>
          )}
          <p className="visor__rotulo">{rotulo}</p>
          {milimetros !== null && milimetros > 0.5 && (
            <p className="visor__medida" role="status">
              {milimetros.toFixed(1)} mm
            </p>
          )}
          <p className="visor__nota">Imagen de ejemplo (PACS simulado) · {actual.descripcion}</p>
        </div>
      </div>
    </div>
  )
}
