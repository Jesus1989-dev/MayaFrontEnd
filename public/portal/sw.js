/*
 * Service worker del portal del paciente (PWA, Módulo 4).
 * - Instalación: guarda la página del portal para que abra aunque no haya conexión (aviso "Sin conexión").
 * - Notificaciones: muestra las que le manda la página (avisos nuevos) y las de Web Push cuando se configure.
 * La API (/api) nunca se guarda en caché: los datos clínicos siempre vienen del servidor.
 */
const CACHE = 'maya-portal-v1'
const PAGINA = '/portal/'

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([PAGINA, '/portal/manifest.webmanifest'])))
  self.skipWaiting()
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys().then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c)))),
  )
  self.clients.claim()
})

self.addEventListener('fetch', (evento) => {
  const url = new URL(evento.request.url)
  if (evento.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return
  }
  // Red primero; sin conexión, la última copia (o la página del portal para cualquier ruta /portal/*).
  evento.respondWith(
    fetch(evento.request)
      .then((respuesta) => {
        if (respuesta.ok && evento.request.mode === 'navigate') {
          const copia = respuesta.clone()
          caches.open(CACHE).then((cache) => cache.put(PAGINA, copia))
        }
        return respuesta
      })
      .catch(() =>
        caches.match(evento.request).then((guardada) => guardada ?? (evento.request.mode === 'navigate' ? caches.match(PAGINA) : undefined)),
      ),
  )
})

/** La página avisa de una notificación nueva (mientras el portal está abierto o en segundo plano). */
self.addEventListener('message', (evento) => {
  const datos = evento.data
  if (datos && datos.tipo === 'notificacion') {
    self.registration.showNotification(datos.titulo, {
      body: datos.cuerpo,
      icon: '/portal/icono-192.png',
      badge: '/portal/icono-192.png',
      tag: datos.etiqueta,
      data: { url: datos.url ?? PAGINA },
    })
  }
})

/** Web Push (cuando se configuren las llaves VAPID en el servidor). */
self.addEventListener('push', (evento) => {
  const datos = evento.data ? evento.data.json() : { titulo: 'MAYA', cuerpo: 'Tienes un aviso nuevo.' }
  evento.waitUntil(
    self.registration.showNotification(datos.titulo, {
      body: datos.cuerpo,
      icon: '/portal/icono-192.png',
      data: { url: datos.url ?? PAGINA },
    }),
  )
})

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  const url = (evento.notification.data && evento.notification.data.url) || PAGINA
  evento.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((ventanas) => {
      const abierta = ventanas.find((v) => v.url.includes('/portal'))
      return abierta ? abierta.focus().then((v) => v.navigate(url)) : self.clients.openWindow(url)
    }),
  )
})
