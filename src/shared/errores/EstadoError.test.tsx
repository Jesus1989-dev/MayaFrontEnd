import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { EstadoError } from './EstadoError'

function mostrar(codigo: string, alAgregarAdenda?: () => void) {
  const router = createMemoryRouter([
    { path: '/', element: <EstadoError codigo={codigo} alAgregarAdenda={alAgregarAdenda} /> },
  ])
  render(<RouterProvider router={router} />)
}

describe('EstadoError (pantalla 08 · estados de error del sistema)', () => {
  it('403: explica que falta permiso y ofrece volver al inicio', () => {
    mostrar('SIN_PERMISO')
    expect(screen.getByRole('heading', { name: 'No tienes permiso para ver esta sección' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/')
  })

  it('sesión expirada: lleva a iniciar sesión', () => {
    mostrar('NO_AUTENTICADO')
    expect(screen.getByRole('heading', { name: 'Tu sesión se cerró por inactividad' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login')
  })

  it('documento firmado: ofrece agregar adenda', () => {
    mostrar('DOCUMENTO_FIRMADO', () => {})
    expect(screen.getByRole('heading', { name: 'Esta nota ya está firmada' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agregar adenda' })).toBeInTheDocument()
  })

  it('servicio externo: avisa que el sistema externo no responde', () => {
    mostrar('SERVICIO_EXTERNO')
    expect(screen.getByRole('heading', { name: 'El laboratorio o el PACS no responde' })).toBeInTheDocument()
  })

  it('sin conexión: ofrece reintentar', async () => {
    const router = createMemoryRouter([{ path: '/', element: <EstadoError codigo="SIN_CONEXION" alReintentar={() => {}} /> }])
    render(<RouterProvider router={router} />)
    expect(screen.getByRole('heading', { name: 'No hay conexión a internet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })

  it('500: muestra el folio para soporte', () => {
    const router = createMemoryRouter([{ path: '/', element: <EstadoError codigo="ERROR_INTERNO" folio="ERR-1A2B3C4D" /> }])
    render(<RouterProvider router={router} />)
    expect(screen.getByRole('heading', { name: 'Algo salió mal de nuestro lado' })).toBeInTheDocument()
    expect(screen.getByText('ERR-1A2B3C4D')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeInTheDocument()
  })

  it('resultado no disponible y 404 dicen qué hacer', () => {
    mostrar('ESTUDIO_NO_VALIDADO')
    expect(screen.getByRole('heading', { name: 'Este resultado aún no está validado' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver otros resultados' })).toBeInTheDocument()
  })

  it('404: ofrece buscar al paciente', () => {
    mostrar('NO_ENCONTRADO')
    expect(screen.getByRole('heading', { name: 'No encontramos esta página o expediente' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Buscar paciente' })).toHaveAttribute('href', '/recepcion/buscar')
  })

  it('código desconocido: muestra un error genérico', () => {
    mostrar('ALGO_RARO')
    expect(screen.getByRole('heading', { name: 'Algo salió mal' })).toBeInTheDocument()
  })
})
