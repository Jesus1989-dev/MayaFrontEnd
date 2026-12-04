import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { router } from './app/router'
import { ApiError } from './shared/api/cliente'
import { aplicarTema } from './shared/apariencia/apariencia'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // No reintentar errores del cliente (401, 403, validación): solo fallos de red o del servidor.
      retry: (intentos, error) =>
        intentos < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
})

// Modo elegido en Configuración › Apariencia, antes de pintar para que no parpadee.
aplicarTema()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
