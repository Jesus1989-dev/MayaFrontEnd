import { useRef, useState } from 'react'
import { useSubirArchivo, type ArchivoSubido } from '../api/archivos'
import { TomarFoto } from './TomarFoto'

interface Props {
  descripcion: string
  aceptar: string
  nombreActual: string
  alSubir: (archivo: ArchivoSubido) => void
  etiquetaBoton?: string
  /** Agrega «Tomar foto» con la cámara del equipo. */
  conCamara?: boolean
}

/** Recuadro "adjuntar archivo": sube en cuanto se elige y muestra el nombre o el error. */
export function CampoArchivo({
  descripcion,
  aceptar,
  nombreActual,
  alSubir,
  etiquetaBoton = 'Adjuntar archivo',
  conCamara = false,
}: Props) {
  const entrada = useRef<HTMLInputElement>(null)
  const subir = useSubirArchivo()
  const [camara, setCamara] = useState(false)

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
      <div className="campo-archivo__acciones">
        {conCamara && (
          <button type="button" className="boton boton--secundario" onClick={() => setCamara(true)}>
            Tomar foto
          </button>
        )}
        <button type="button" className="boton boton--secundario" onClick={() => entrada.current?.click()}>
          {etiquetaBoton}
        </button>
      </div>
      {camara && (
        <TomarFoto
          alCerrar={() => setCamara(false)}
          alTomar={(archivo) => {
            setCamara(false)
            subir.mutate(archivo, { onSuccess: alSubir })
          }}
        />
      )}
    </div>
  )
}
