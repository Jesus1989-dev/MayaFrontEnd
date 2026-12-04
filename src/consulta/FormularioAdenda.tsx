import { useId, useState } from 'react'
import { useAgregarAdenda } from './api'

/** "Agregar adenda" a una nota firmada: la nota no cambia, el texto se suma al final. */
export function FormularioAdenda({ notaId }: { notaId: number }) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const agregar = useAgregarAdenda()

  if (!abierto) {
    return (
      <button type="button" className="enlace" onClick={() => setAbierto(true)}>
        Agregar adenda
      </button>
    )
  }

  return (
    <div className="adenda-form">
      <label htmlFor={id} className="campo__etiqueta">
        Texto de la adenda
      </label>
      <textarea id={id} rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} />
      {agregar.error && <p className="campo__error">{agregar.error.message}</p>}
      <div className="adenda-form__acciones">
        <button
          type="button"
          className="boton boton--primario"
          disabled={!texto.trim() || agregar.isPending}
          onClick={() =>
            agregar.mutate(
              { notaId, texto: texto.trim() },
              {
                onSuccess: () => {
                  setTexto('')
                  setAbierto(false)
                },
              },
            )
          }
        >
          Guardar adenda
        </button>
        <button type="button" className="boton boton--secundario" onClick={() => setAbierto(false)}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
