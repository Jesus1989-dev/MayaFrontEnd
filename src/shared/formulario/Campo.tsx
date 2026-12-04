import type { ReactNode } from 'react'

interface Props {
  id: string
  etiqueta: string
  obligatorio?: boolean
  error?: string
  /** Texto de ayuda o aviso bajo el campo cuando no hay error. */
  nota?: ReactNode
  className?: string
  children: ReactNode
}

/** Etiqueta + control + mensaje. El control debe llevar el mismo `id`. */
export function Campo({ id, etiqueta, obligatorio, error, nota, className, children }: Props) {
  return (
    <div className={`campo ${className ?? ''}`}>
      <label htmlFor={id}>
        {etiqueta}
        {obligatorio && <span aria-hidden="true"> *</span>}
      </label>
      {children}
      {error ? <p className="campo__error">{error}</p> : nota}
    </div>
  )
}
