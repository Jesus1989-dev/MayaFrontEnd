import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import { PaginaLogin } from './PaginaLogin'

const INSTITUCIONES = [
  { id: 1, nombre: 'Hospital General MAYA' },
  { id: 2, nombre: 'Clínica Norte' },
]

const SESION_MEDICO = {
  usuario: 'luis.mendez',
  nombre: 'Dr. Luis Méndez',
  rol: 'MEDICO',
  institucionId: 1,
  institucion: 'Hospital General MAYA',
}

function mostrarLogin() {
  return renderConRutas(
    [
      { path: '/login', element: <PaginaLogin /> },
      { path: '/medico/citas', element: <p>inicio del médico</p> },
    ],
    '/login',
  )
}

async function llenarYEnviar(usuario: string, contrasena: string, institucion = 'Hospital General MAYA') {
  const u = userEvent.setup()
  await u.type(screen.getByLabelText('Usuario o correo'), usuario)
  await u.type(screen.getByLabelText('Contraseña'), contrasena)
  await u.selectOptions(await screen.findByLabelText('Institución'), institucion)
  await u.click(screen.getByRole('button', { name: 'Ingresar' }))
}

describe('PaginaLogin (pantalla 01)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token-de-prueba'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lista las instituciones para elegir', async () => {
    simularApi({ 'GET /api/instituciones': { status: 200, cuerpo: INSTITUCIONES } })
    mostrarLogin()

    expect(await screen.findByRole('option', { name: 'Clínica Norte' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Hospital General MAYA' })).toBeInTheDocument()
  })

  it('preselecciona la institución cuando solo hay una', async () => {
    simularApi({ 'GET /api/instituciones': { status: 200, cuerpo: [INSTITUCIONES[0]] } })
    mostrarLogin()

    await waitFor(() => expect(screen.getByLabelText('Institución')).toHaveValue('1'))
  })

  it('valida los campos vacíos sin llamar al servidor', async () => {
    const api = simularApi({ 'GET /api/instituciones': { status: 200, cuerpo: INSTITUCIONES } })
    mostrarLogin()

    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    expect(await screen.findByText('Escribe tu usuario o correo')).toBeInTheDocument()
    expect(screen.getByText('Escribe tu contraseña')).toBeInTheDocument()
    expect(screen.getByText('Elige una institución')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalledWith('/api/auth/login', expect.anything())
  })

  it('con credenciales correctas entra a la pantalla inicial de su rol', async () => {
    const api = simularApi({
      'GET /api/instituciones': { status: 200, cuerpo: INSTITUCIONES },
      'POST /api/auth/login': { status: 200, cuerpo: SESION_MEDICO },
    })
    mostrarLogin()

    await llenarYEnviar('luis.mendez', 'Maya2026!')

    expect(await screen.findByText('inicio del médico')).toBeInTheDocument()
    const [, init] = api.mock.calls.find(([url]) => url === '/api/auth/login')!
    expect(JSON.parse(init!.body as string)).toEqual({
      usuario: 'luis.mendez',
      contrasena: 'Maya2026!',
      institucionId: 1,
    })
  })

  it('muestra el aviso de credenciales incorrectas', async () => {
    simularApi({
      'GET /api/instituciones': { status: 200, cuerpo: INSTITUCIONES },
      'POST /api/auth/login': {
        status: 401,
        cuerpo: { status: 401, codigo: 'CREDENCIALES_INVALIDAS', detail: 'Usuario o contraseña incorrectos' },
      },
    })
    mostrarLogin()

    await llenarYEnviar('luis.mendez', 'mala')

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('Usuario o contraseña incorrectos')
    expect(aviso).toHaveTextContent('Después de varios intentos fallidos la cuenta se bloquea temporalmente')
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('aria-invalid', 'true')
  })

  it('muestra el aviso de cuenta bloqueada con el mensaje del servidor', async () => {
    simularApi({
      'GET /api/instituciones': { status: 200, cuerpo: INSTITUCIONES },
      'POST /api/auth/login': {
        status: 423,
        cuerpo: {
          status: 423,
          codigo: 'CUENTA_BLOQUEADA',
          detail: 'La cuenta se bloqueó por varios intentos fallidos. Intenta de nuevo en 15 minutos.',
        },
      },
    })
    mostrarLogin()

    await llenarYEnviar('luis.mendez', 'mala')

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('Cuenta bloqueada temporalmente')
    expect(aviso).toHaveTextContent('Intenta de nuevo en 15 minutos.')
  })

  it('avisa que el acceso queda en la bitácora', async () => {
    simularApi({ 'GET /api/instituciones': { status: 200, cuerpo: INSTITUCIONES } })
    mostrarLogin()

    expect(screen.getByText(/queda registrado en la bitácora \(NOM-024-SSA3-2012\)/)).toBeInTheDocument()
  })
})
