import { useRef } from 'react'
import { useSubirArchivo, type ArchivoSubido } from '../api/archivos'

interface Props {
  descripcion: string
  aceptar: string
  nombreActual: string
  alSubir: (archivo: ArchivoSubido) => void
  etiquetaBoton?: string
}

/** Recuadro "adjuntar archivo": sube en cuanto se elige y muestra el nombre o el error. */
export function CampoArchivo({ descripcion, aceptar, nombreActual, alSubir, etiquetaBoton = 'Adjuntar archivo' }: Props) {
  const entrada = useRef<HTMLInputElement>(null)
  const subir = useSubirArchivo()

  return (
    <div className="campo-archivo">
      <div>
        <p className="campo-archivo__descripcion">{descripcion}</p>
        {subir.isPending && <p className="campo-archivo__estado">Subiendo…</p>}
        {!subir.isPending && nombreActual && <p className="campo-archivo__estado">Adjuntado: {nombreActual}</p>}
        {subir.error && <p className="campo__error">{subir.error.message}</p>}
      </div>
      <input
        ref={entrada}
        type="file"
        accept={aceptar}
        hidden
        aria-label={descripcion}
        onChange={(e) => {
          const archivo = e.target.files?.[0]
          if (archivo) subir.mutate(archivo, { onSuccess: alSubir })
          e.target.value = ''
        }}
      />
      <button type="button" className="boton boton--secundario" onClick={() => entrada.current?.click()}>
        {etiquetaBoton}
      </button>
    </div>
  )
}
