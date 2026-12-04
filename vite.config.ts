import react from '@vitejs/plugin-react'
import { renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnv, type Connect, type Plugin, type ProxyOptions } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Dos aplicaciones en un solo proyecto: la del personal (index.html) y el portal del paciente (paciente.html, Módulo 4).
 * Las rutas /portal/* sin extensión (las páginas del portal) se sirven con paciente.html; los archivos de /portal
 * (manifest, service worker, iconos) salen de public/portal tal cual.
 */
function portalDelPaciente(): Plugin {
  const reescribir: Connect.NextHandleFunction = (req, _res, next) => {
    const ruta = (req.url ?? '').split('?')[0]
    if ((ruta === '/portal' || ruta.startsWith('/portal/')) && !/\.[a-z0-9]+$/i.test(ruta)) {
      req.url = '/paciente.html'
    }
    next()
  }
  return {
    name: 'portal-del-paciente',
    configureServer: (servidor) => {
      servidor.middlewares.use(reescribir)
    },
    configurePreviewServer: (servidor) => {
      servidor.middlewares.use(reescribir)
    },
  }
}

/** App móvil (fase 23): Capacitor empaqueta solo el portal, como index.html en la raíz de dist-app/. */
function soloPortalComoIndex(): Plugin {
  return {
    name: 'solo-portal-como-index',
    closeBundle: () => renameSync(resolve(__dirname, 'dist-app/paciente.html'), resolve(__dirname, 'dist-app/index.html')),
  }
}

/** La web compila las dos apps; la app móvil y la publicación del portal, solo el portal. */
function entradas(mode: string): Record<string, string> {
  const paciente = resolve(__dirname, 'paciente.html')
  return mode === 'app' || mode === 'portal' ? { paciente } : { personal: resolve(__dirname, 'index.html'), paciente }
}

/** En 'portal' la salida va a dist-portal/ (Vercel) sin renombrar: el portal sigue viviendo en /portal. */
function carpetaSalida(mode: string): string {
  if (mode === 'app') return 'dist-app'
  if (mode === 'portal') return 'dist-portal'
  return 'dist'
}

/**
 * Backend al que va el proxy de /api: maya-main (8081) por defecto, o el viejo (8080) con `npm run dev:actual`
 * (VITE_BACKEND=actual en .env.actual). Ver src/shared/api/backend.ts.
 */
function urlBackend(mode: string): string {
  return loadEnv(mode, __dirname, 'VITE_').VITE_BACKEND === 'actual' ? 'http://localhost:8080' : 'http://localhost:8081'
}

/**
 * Proxy de /api. Con el proxy, el navegador ve todo en el mismo origen, así que no aplica CORS; pero el navegador manda
 * "Origin" en los POST y maya-main solo acepta 5173 y 3000 (`maya.seguridad.cors.origenes`). Se quita para poder
 * levantar este frontend en otro puerto (p. ej. 5174 junto al de siempre). Solo afecta al servidor de desarrollo.
 */
function proxyApi(mode: string): ProxyOptions {
  return {
    target: urlBackend(mode),
    configure: (proxy) => proxy.on('proxyReq', (peticion) => peticion.removeHeader('origin')),
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), portalDelPaciente(), ...(mode === 'app' ? [soloPortalComoIndex()] : [])],
  server: {
    port: 5173,
    // Para probar el portal desde el celular en la misma red: http://<IP de la computadora>:5173/portal
    host: true,
    proxy: {
      '/api': proxyApi(mode),
      '/actuator': urlBackend(mode),
    },
  },
  preview: {
    proxy: {
      '/api': proxyApi(mode),
    },
  },
  build: {
    outDir: carpetaSalida(mode),
    rollupOptions: { input: entradas(mode) },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Las pruebas de pantallas simulan las rutas del backend viejo; las de maya-main lo cambian con vi.stubEnv o
    // prueban sus adaptadores (apiV1.ts) directamente.
    env: { VITE_BACKEND: 'actual' },
  },
}))
