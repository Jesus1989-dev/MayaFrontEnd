import { mostrarNotificacion } from './nativo'
import type { Notificacion } from './api'

/** Registra el service worker del portal (instalable como app, abre sin conexión, notificaciones). */
export function registrarServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/portal/sw.js', { scope: '/portal/' }).catch(() => {
      // Sin service worker el portal funciona igual, solo sin modo instalado ni aviso sin conexión.
    })
  })
}

const VISTAS = 'maya:portal:notificaciones-vistas'

/**
 * Muestra como notificación del sistema las que llegaron desde la última vez (sin repetir), si el paciente dio
 * permiso. La primera vez solo toma nota de las que ya había, para no inundar al usuario.
 */
export function avisarNuevas(notificaciones: Notificacion[]) {
  let vistas: number[] | null = null
  try {
    vistas = JSON.parse(localStorage.getItem(VISTAS) ?? 'null')
  } catch {
    vistas = null
  }
  const ids = notificaciones.map((n) => n.id)
  if (vistas !== null) {
    notificaciones
      .filter((n) => !n.leida && !vistas!.includes(n.id))
      .forEach((n) => void mostrarNotificacion(n.titulo, n.cuerpo, `maya-${n.id}`))
  }
  try {
    localStorage.setItem(VISTAS, JSON.stringify(ids.slice(0, 50)))
  } catch {
    // Sin almacenamiento local: solo no se recuerdan las ya vistas.
  }
}
