import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { seriesDeEjemplo, urlDeEjemplo } from './imagenesEjemplo'

/** Milisegundos entre imagen e imagen de la adquisición simulada. */
export const PASO_ADQUISICION = 500

/**
 * Adquisición de imágenes simulada (pedido del cliente: PACS después). Muestra cómo llegan las imágenes de ejemplo de
 * la modalidad, una a una; al terminar, el especialista marca el estudio como realizado.
 */
export function AdquisicionSimulada({
  estudio,
  modalidad,
  sala,
  enviando,
  alTerminar,
  alCancelar,
}: {
  estudio: string
  modalidad: string
  sala: string | null
  enviando: boolean
  alTerminar: () => void
  alCancelar: () => void
}) {
  const fuente = urlDeEjemplo(modalidad)
  const series = useQuery({ queryKey: ['imagenes-ejemplo', modalidad], queryFn: () => seriesDeEjemplo(modalidad), staleTime: Infinity })
  const imagenes = (series.data ?? []).flatMap((s) =>
    Array.from({ length: s.imagenes }, (_, i) => ({ serie: s.numero, numero: i + 1, descripcion: s.descripcion })),
  )
  const [llegadas, setLlegadas] = useState(0)
  const completa = series.isSuccess && llegadas >= imagenes.length

  useEffect(() => {
    if (!series.isSuccess || completa) return
    const t = setTimeout(() => setLlegadas((n) => n + 1), PASO_ADQUISICION)
    return () => clearTimeout(t)
  }, [llegadas, completa, series.isSuccess])

  return (
    <div className="adquisicion" role="group" aria-label="Adquisición de imágenes">
      <div className="adquisicion__cabecera">
        <p>
          <strong>Adquisición simulada</strong> · {estudio}
          {sala && ` · Sala ${sala}`}
        </p>
        <p className="adquisicion__estado" role="status">
          {series.isError
            ? 'No se pudieron cargar las imágenes de ejemplo.'
            : completa
              ? `Adquisición completa: ${imagenes.length} imágenes.`
              : `Adquiriendo… ${llegadas} de ${imagenes.length} imágenes`}
        </p>
      </div>
      <progress className="adquisicion__progreso" max={imagenes.length} value={llegadas} aria-label="Avance de la adquisición" />
      <ul className="adquisicion__miniaturas" aria-label="Imágenes adquiridas">
        {imagenes.slice(0, llegadas).map((i) => (
          <li key={`${i.serie}-${i.numero}`}>
            <img src={fuente(i.serie, i.numero)} alt={`${i.descripcion} · imagen ${i.numero}`} />
          </li>
        ))}
      </ul>
      <p className="adquisicion__nota">Imágenes de ejemplo, no diagnósticas. Cuando se conecte el PACS llegarán las del equipo.</p>
      <div className="adquisicion__acciones">
        <button type="button" className="boton boton--secundario" onClick={alCancelar}>
          Cancelar
        </button>
        <button type="button" className="boton boton--primario" disabled={!completa || enviando} onClick={alTerminar}>
          Terminar · estudio realizado
        </button>
      </div>
    </div>
  )
}
