import { useState, type ReactNode } from 'react'
import { esMayaMain } from './backend'
import { api } from './cliente'

/**
 * Descarga de un archivo de la API (CSV de la bitácora, PDF del historial…).
 * Backend actual: un enlace normal (la cookie de sesión viaja sola).
 * maya-main: un enlace no puede mandar el JWT, así que se descarga con el token y se guarda desde el navegador.
 */
export function Descarga({ url, nombre, className, children }: { url: string; nombre: string; className?: string; children: ReactNode }) {
  const [error, setError] = useState<string | null>(null)
  const [bajando, setBajando] = useState(false)

  if (!esMayaMain()) {
    return (
      <a className={className} href={url} download>
        {children}
      </a>
    )
  }

  const descargar = async () => {
    setError(null)
    setBajando(true)
    try {
      const archivo = await api.blob(url)
      const enlace = document.createElement('a')
      enlace.href = URL.createObjectURL(archivo)
      enlace.download = nombre
      enlace.click()
      URL.revokeObjectURL(enlace.href)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo descargar el archivo.')
    } finally {
      setBajando(false)
    }
  }

  return (
    <>
      <button type="button" className={className} disabled={bajando} onClick={() => void descargar()}>
        {children}
      </button>
      {error && <span className="campo__error">{error}</span>}
    </>
  )
}
