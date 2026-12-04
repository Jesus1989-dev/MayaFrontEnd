import './Interruptor.css'

interface Props {
  etiqueta: string
  activo: boolean
  deshabilitado?: boolean
  alCambiar?: (activo: boolean) => void
}

/** Interruptor de encendido / apagado accesible (role="switch"). */
export function Interruptor({ etiqueta, activo, deshabilitado, alCambiar }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      disabled={deshabilitado}
      className={activo ? 'interruptor interruptor--activo' : 'interruptor'}
      onClick={() => alCambiar?.(!activo)}
    >
      <span className="interruptor__perilla" />
    </button>
  )
}
