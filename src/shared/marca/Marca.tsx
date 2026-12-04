import './Marca.css'

/*
 * Firma de MAYA según el Manual de identidad (secciones 02 a 05).
 * Isotipo en retícula de 240 × 175 u; logotipo dibujado con trazo de 20 sobre altura x = 100 u,
 * las A sin barra y con un triángulo violeta. Los colores salen de los tokens --marca-letras y
 * --marca-acento, así cada modo (oscuro, claro, alto contraste) usa la versión de color que le toca.
 * Redibujado a partir del PDF del manual: cuando lleguen los SVG oficiales de
 * "01 MAYA formalizada/svg", se reemplazan estos trazos.
 */

const PLATA = 'var(--marca-letras)'
const VIOLETA = 'var(--marca-acento)'

/** Trazos del águila (isotipo completo). */
function Aguila({ reducido = false }: { reducido?: boolean }) {
  return (
    <>
      <g fill={PLATA}>
        <path d="M46 6 H152 V26 H66 Z" />
        <path d="M150 6 H196 A44 44 0 0 1 240 50 V64 C240 100 224 126 196 146 C212 122 220 100 220 78 V68 H178 V54 H220 V50 A24 24 0 0 0 196 26 H150 Z" />
        {!reducido && (
          <>
            <path d="M2 106 C34 76 86 60 150 54 H184 V68 H150 C94 72 48 86 2 106 Z" />
            <path d="M24 156 C50 112 96 88 160 76 V90 C112 100 76 122 50 156 Z" />
          </>
        )}
        <path
          fillRule="evenodd"
          d="M131 109 A9 9 0 0 1 140 100 H200 A9 9 0 0 1 209 109 V166 A9 9 0 0 1 200 175 H140 A9 9 0 0 1 131 166 Z M145 114 V161 H195 V114 Z"
        />
        <path d="M145 128 H181 V150 H167 V142 H145 Z" />
      </g>
      <g fill={VIOLETA}>
        <path d="M92 175 C94 126 118 98 162 90 L206 88 L172 100 C142 108 128 128 126 175 Z" />
        <path d="M170 6 A22 22 0 0 1 192 26 H170 Z" />
        {!reducido && <path d="M178 72 H216 C210 84 192 88 182 82 Z" />}
      </g>
    </>
  )
}

/** Letras M A Y A: 650 × 100 u. */
function Logotipo() {
  const a = 'M0 100 L65 0 L130 100 H107 L65 35 L23 100 Z'
  const triangulo = 'M65 58 L90 100 H40 Z'
  return (
    <>
      <g fill={PLATA}>
        <path d="M0 100 V0 H24 L60 58 L96 0 H120 V100 H100 V36 L66 90 H54 L20 36 V100 Z" />
        <path transform="translate(170)" d={a} />
        <path transform="translate(350)" d="M0 0 H24 L60 46 L96 0 H120 L70 64 V100 H50 V64 Z" />
        <path transform="translate(520)" d={a} />
      </g>
      <g fill={VIOLETA}>
        <path transform="translate(170)" d={triangulo} />
        <path transform="translate(520)" d={triangulo} />
      </g>
    </>
  )
}

type Version = 'horizontal' | 'compacta' | 'isotipo' | 'isotipo-reducido'

interface Props {
  version?: Version
  /** Ancho en px; el alto sale de la proporción (la firma nunca se deforma). */
  ancho?: number
  className?: string
  /** Marca de agua: sin nombre accesible (el lector de pantalla la ignora). */
  decorativo?: boolean
}

const ETIQUETA = 'MAYA · Expediente clínico integrado'

/**
 * Firma de MAYA. Horizontal (principal, mínimo 420 px), compacta (barra lateral y encabezados,
 * mínimo 120 px) e isotipo (mínimo 40 px; el reducido, desde 16 px).
 */
export function Marca({ version = 'horizontal', ancho, className, decorativo = false }: Props) {
  const clases = ['marca-maya', `marca-maya--${version}`, className].filter(Boolean).join(' ')

  if (version === 'isotipo' || version === 'isotipo-reducido') {
    return (
      <svg
        className={clases}
        viewBox="0 0 240 175"
        width={ancho}
        {...(decorativo ? { 'aria-hidden': true, focusable: false } : { role: 'img', 'aria-label': 'MAYA' })}
      >
        <Aguila reducido={version === 'isotipo-reducido'} />
      </svg>
    )
  }

  if (version === 'compacta') {
    // Águila a 1.3 x (130 u de alto), 30 u de aire y las letras centradas.
    const escala = 130 / 175
    return (
      <svg className={clases} viewBox="0 0 864 130" width={ancho} role="img" aria-label="MAYA">
        <g transform={`scale(${escala})`}>
          <Aguila />
        </g>
        <g transform="translate(214 15)">
          <Logotipo />
        </g>
      </svg>
    )
  }

  // Horizontal: isotipo a 1.6 x, separación 0.44 x, divisor 0.05 x × 1.6 x y descriptor de 0.16 x.
  const escala = 160 / 175
  return (
    <svg className={clases} viewBox="0 0 962 160" width={ancho} role="img" aria-label={ETIQUETA}>
      <g transform={`scale(${escala})`}>
        <Aguila />
      </g>
      <rect x="263" y="0" width="5" height="160" rx="2.5" fill={VIOLETA} />
      <g transform="translate(312 12)">
        <Logotipo />
      </g>
      <text
        x="312"
        y="150"
        textLength="650"
        lengthAdjust="spacing"
        fill="var(--marca-descriptor)"
        fontFamily="Montserrat, Arial, sans-serif"
        fontWeight="500"
        fontSize="22"
      >
        EXPEDIENTE CLÍNICO INTEGRADO
      </text>
    </svg>
  )
}
