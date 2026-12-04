import { esMayaMain } from '../shared/api/backend'
import { api, urlApi } from '../shared/api/cliente'

/**
 * Funciones del dispositivo que usa el portal: abrir o guardar un PDF, abrir un enlace externo (calendario) y las
 * notificaciones. Hoy es la versión web (PWA). Al empaquetar la app con Capacitor (fase 23) se cambia aquí por los
 * plugins nativos (Filesystem/Share, Browser, Push Notifications) sin tocar las pantallas.
 */

/** Descarga el PDF con la sesión y lo muestra o lo guarda. Devuelve false si no se pudo (sin conexión, error…). */
export async function abrirPdf(url: string, nombre: string, descargar: boolean): Promise<boolean> {
  try {
    // maya-main: el PDF pide el token del portal (Authorization); el backend actual, la cookie.
    let contenido: Blob
    if (esMayaMain()) {
      contenido = await api.blob(url)
    } else {
      const respuesta = await fetch(urlApi(url), { credentials: 'include' })
      if (!respuesta.ok) return false
      contenido = await respuesta.blob()
    }
    const archivo = URL.createObjectURL(contenido)
    if (descargar) {
      const enlace = document.createElement('a')
      enlace.href = archivo
      enlace.download = nombre
      enlace.click()
    } else {
      window.open(archivo, '_blank', 'noopener')
    }
    setTimeout(() => URL.revokeObjectURL(archivo), 60_000)
    return true
  } catch {
    return false
  }
}

/** Abre un enlace externo (Google Calendar, Outlook). false si el navegador lo bloqueó. */
export function abrirExterno(url: string): boolean {
  // Sin "noopener" para poder saber si el navegador bloqueó la ventana; después se corta la referencia.
  const ventana = window.open(url, '_blank')
  if (!ventana) return false
  ventana.opener = null
  return true
}

/** Descarga un archivo del servidor (p. ej. el .ics) con la sesión. */
export async function descargar(url: string, nombre: string): Promise<boolean> {
  return abrirPdf(url, nombre, true)
}

export function notificacionesDisponibles(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function permisoNotificaciones(): NotificationPermission | 'no-disponible' {
  return notificacionesDisponibles() ? Notification.permission : 'no-disponible'
}

export async function pedirPermisoNotificaciones(): Promise<NotificationPermission | 'no-disponible'> {
  if (!notificacionesDisponibles()) return 'no-disponible'
  return Notification.requestPermission()
}

/** Muestra una notificación del sistema (celular o computadora) a través del service worker del portal. */
export async function mostrarNotificacion(titulo: string, cuerpo: string, etiqueta: string): Promise<void> {
  if (permisoNotificaciones() !== 'granted') return
  const registro = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/portal/') : undefined
  if (registro?.active) {
    registro.active.postMessage({ tipo: 'notificacion', titulo, cuerpo, etiqueta, url: '/portal/notificaciones' })
  } else {
    new Notification(titulo, { body: cuerpo, tag: etiqueta, icon: '/portal/icono-192.png' })
  }
}
