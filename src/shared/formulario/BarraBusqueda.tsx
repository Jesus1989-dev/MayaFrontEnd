import { useId, useState, type FormEvent } from 'react'

interface Props {
  etiqueta: string
  /** Recibe el texto al pulsar «Buscar» o Enter; vacío al pulsar «Limpiar». */
  alBuscar: (texto: string) => void
  placeholder?: string
}

/** Campo de búsqueda con botones «Buscar» y «Limpiar» (citas del consultorio y somatometría). */
export function BarraBusqueda({ etiqueta, alBuscar, placeholder }: Props) {
  const id = useId()
  const [texto, setTexto] = useState('')
  const [aplicado, setAplicado] = useState('')

  const buscar = (e: FormEvent) => {
    e.preventDefault()
    setAplicado(texto.trim())
    alBuscar(texto.trim())
  }

  return (
    <form className="barra-busqueda" role="search" onSubmit={buscar}>
      <div className="campo barra-busqueda__campo">
        <label htmlFor={id}>{etiqueta}</label>
        <input id={id} value={texto} placeholder={placeholder} onChange={(e) => setTexto(e.target.value)} />
      </div>
      <button type="submit" className="boton boton--primario">
        Buscar
      </button>
      {aplicado !== '' && (
        <button
          type="button"
          className="boton boton--secundario"
          onClick={() => {
            setTexto('')
            setAplicado('')
            alBuscar('')
          }}
        >
          Limpiar
        </button>
      )}
    </form>
  )
}
