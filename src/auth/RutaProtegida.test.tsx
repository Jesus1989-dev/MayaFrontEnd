import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import { RutaProtegida } from './RutaProtegida'
import { RedireccionInicio } from './RedireccionInicio'

const SESION_RECEPCION = {
  usuario: 'ana.torres',
  nombre: 'Ana Torres',
  rol: 'RECEPCION',
  institucionId: 1,
  institucion: 'Hospital General MAYA',
}

function mostrar(ruta = '/') {
  return renderConRutas(
    [
      { path: '/login', element: <p>pantalla de login</p> },
      {
        path: '/',
        element: <RutaProtegida />,
        children: [
          { index: true, element: <RedireccionInicio /> },
          { path: 'recepcion/registro', element: <p>registro de paciente</p> },
        ],
      },
    ],
    ruta,
  )
}

describe('RutaProtegida', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sin sesión manda al login', async () => {
    simularApi({
      'GET /api/auth/sesion': { status: 401, cuerpo: { status: 401, codigo: 'NO_AUTENTICADO' } },
    })
    mostrar('/recepcion/registro')

    expect(await screen.findByText('pantalla de login')).toBeInTheDocument()
  })

  it('con sesión muestra el layout con el usuario y su menú', async () => {
    simularApi({ 'GET /api/auth/sesion': { status: 200, cuerpo: SESION_RECEPCION } })
    mostrar('/recepcion/registro')

    expect(await screen.findByText('registro de paciente')).toBeInTheDocument()
    expect(screen.getByText('Ana Torres')).toBeInTheDocument()
    expect(screen.getByText('Recepción · Hospital General MAYA')).toBeInTheDocument()
  })

  it('la raíz lleva a la primera pantalla del rol', async () => {
    simularApi({ 'GET /api/auth/sesion': { status: 200, cuerpo: SESION_RECEPCION } })
    const router = mostrar('/')

    expect(await screen.findByText('registro de paciente')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/recepcion/registro')
  })

  it('cerrar sesión llama al servidor y vuelve al login', async () => {
    document.cookie = 'XSRF-TOKEN=token-de-prueba'
    const api = simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: SESION_RECEPCION },
      'POST /api/auth/logout': { status: 204 },
    })
    mostrar('/recepcion/registro')

    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))

    expect(await screen.findByText('pantalla de login')).toBeInTheDocument()
    expect(api).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST' }))
  })
})
