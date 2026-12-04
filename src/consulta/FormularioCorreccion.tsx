import { useId, useState } from 'react'
import { useCorregirNota } from './api'

/**
 * "Corregir nota" de una nota firmada (maya-main; respuesta de producto del 03/12: un SOAP nuevo, sin adendas).
 * Crea la nota de corrección como borrador de la misma cita, con el contenido copiado y el motivo. Al firmarla, la
 * nota original se conserva intacta y queda como reemplazada.
 */
export function FormularioCorreccion({ notaId }: { notaId: number }) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const corregir = useCorregirNota()

  if (!abierto) {
    return (
      <button type="button" className="enlace" onClick={() => setAbierto(true)}>
        Corregir nota
      </button>
    )
  }

  return (
    <div className="adenda-form">
      <label htmlFor={id} className="campo__etiqueta">
        Motivo de la corrección
      </label>
      <textarea id={id} rows={2} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <p className="tabla__secundario">
        Se crea una nota nueva con el contenido de esta para que la edites y la firmes. Esta nota no cambia.
      </p>
      {corregir.error && <p className="campo__error">{corregir.error.message}</p>}
      <div className="adenda-form__acciones">
        <button
          type="button"
          className="boton boton--primario"
          disabled={!motivo.trim() || corregir.isPending}
          onClick={() => corregir.mutate({ notaId, motivo: motivo.trim() })}
        >
          Crear nota de corrección
        </button>
        <button type="button" className="boton boton--secundario" onClick={() => setAbierto(false)}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
