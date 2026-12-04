// Primero los estilos globales: los del portal (paciente.css) se cargan después y pueden ajustarlos.
import './index.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { registrarServiceWorker } from './paciente/pwa'
import { routerPaciente } from './paciente/router'
import { ApiError } from './shared/api/cliente'
import { aplicarTema } from './shared/apariencia/apariencia'

/** Portal del paciente (Módulo 4): app aparte de la del personal, con su propia entrada (paciente.html). */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (intentos, error) =>
        intentos < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
})

// En la app móvil no hay service worker: el sistema operativo da las notificaciones (push nativo).
if (import.meta.env.MODE !== 'app') registrarServiceWorker()

// Mismo modo de Apariencia que la app del personal (oscuro, claro o alto contraste).
aplicarTema()

createRoot(document.getElementById('raiz-paciente')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={routerPaciente} />
    </QueryClientProvider>
  </StrictMode>,
)
