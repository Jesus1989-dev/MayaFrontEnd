import { useEffect } from 'react'

/**
 * Borrador en este equipo (mockup 12 · "Sesión expirada" y "Sin conexión"): lo que se escribe se guarda en el
 * navegador hasta que el servidor lo recibe, para no perderlo si la sesión expira o se cae la conexión.
 */
const PREFIJO = 'maya:borrador:'

export function leerBorradorLocal<T>(clave: string): T | null {
  try {
    const texto = localStorage.getItem(PREFIJO + clave)
    return texto ? (JSON.parse(texto) as T) : null
  } catch {
    return null
  }
}

export function borrarBorradorLocal(clave: string) {
  try {
    localStorage.removeItem(PREFIJO + clave)
  } catch {
    // Sin almacenamiento local (modo privado): no hay borrador que borrar.
  }
}

/** Guarda {@code valores} en el navegador cada vez que cambian, mientras {@code activo}. */
export function useBorradorLocal<T>(clave: string, valores: T, activo: boolean) {
  const serializado = JSON.stringify(valores)
  useEffect(() => {
    if (!activo) return
    try {
      localStorage.setItem(PREFIJO + clave, serializado)
    } catch {
      // Sin almacenamiento local: se sigue trabajando solo en memoria.
    }
  }, [clave, serializado, activo])
}
