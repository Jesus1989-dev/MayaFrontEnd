import { useEffect, useRef, useState } from 'react'

/** En HTTP sin TLS o en navegadores viejos no hay cámara. */
const hayCamara = () => typeof navigator.mediaDevices?.getUserMedia === 'function'

interface Props {
  /** Recibe la foto tomada como archivo JPEG. */
  alTomar: (archivo: File) => void
  alCerrar: () => void
}

/**
 * Toma la foto con la cámara del equipo (revisión del 03/12: «Tomar foto» junto a «Adjuntar foto»). Si el navegador no
 * da acceso a la cámara, lo dice y se puede seguir adjuntando un archivo.
 */
export function TomarFoto({ alTomar, alCerrar }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(
    hayCamara() ? null : 'Este navegador no permite usar la cámara. Adjunta un archivo.',
  )

  useEffect(() => {
    if (!hayCamara()) return
    let flujo: MediaStream | null = null
    let activo = true
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((s) => {
        if (!activo) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        flujo = s
        if (video.current) {
          video.current.srcObject = s
          void video.current.play()
        }
      })
      .catch(() => setError('No se pudo abrir la cámara. Revisa el permiso del navegador o adjunta un archivo.'))
    return () => {
      activo = false
      flujo?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const capturar = () => {
    const v = video.current
    if (!v || !v.videoWidth) return
    const lienzo = document.createElement('canvas')
    lienzo.width = v.videoWidth
    lienzo.height = v.videoHeight
    lienzo.getContext('2d')?.drawImage(v, 0, 0)
    lienzo.toBlob(
      (blob) => {
        if (blob) alTomar(new File([blob], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' }))
      },
      'image/jpeg',
      0.9,
    )
  }

  return (
    <div className="tomar-foto" role="dialog" aria-label="Tomar foto">
      {error ? (
        <p className="campo__error">{error}</p>
      ) : (
        // La vista previa de la cámara no lleva subtítulos.
        // oxlint-disable-next-line jsx-a11y/media-has-caption
        <video ref={video} className="tomar-foto__video" playsInline muted />
      )}
      <div className="tomar-foto__acciones">
        {!error && (
          <button type="button" className="boton boton--primario" onClick={capturar}>
            Capturar
          </button>
        )}
        <button type="button" className="boton boton--secundario" onClick={alCerrar}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
