import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router'
import { vi } from 'vitest'

type Respuesta = { status: number; cuerpo?: unknown }
type Manejador = Respuesta | ((init: RequestInit) => Respuesta)

/**
 * Sustituye fetch por un enrutador falso: 'METODO /ruta' -> respuesta.
 * Devuelve el mock para inspeccionar las llamadas.
 */
export function simularApi(rutas: Record<string, Manejador>) {
  const fetchFalso = vi.fn(async (url: string, init: RequestInit = {}) => {
    const clave = `${init.method ?? 'GET'} ${url}`
    const manejador = rutas[clave]
    if (!manejador) throw new Error(`Petición no simulada: ${clave}`)
    const { status, cuerpo } = typeof manejador === 'function' ? manejador(init) : manejador
    const tipo = status >= 400 ? 'application/problem+json' : 'application/json'
    return new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), {
      status,
      headers: { 'Content-Type': tipo },
    })
  })
  vi.stubGlobal('fetch', fetchFalso)
  return fetchFalso
}

export function renderConRutas(rutas: RouteObject[], rutaInicial = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(rutas, { initialEntries: [rutaInicial] })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}
