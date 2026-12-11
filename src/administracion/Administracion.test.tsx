import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import { PaginaDefinirContrasena } from '../auth/PaginaDefinirContrasena'
import type { UsuarioPersonal } from './api'
import { PaginaAltaPersonal } from './PaginaAltaPersonal'
import { PaginaBajas } from './PaginaBajas'
import { PaginaUsuarios } from './PaginaUsuarios'

const SESION = { usuario: 'admin', nombre: 'Ing. Pablo Soto', rol: 'ADMIN', institucionId: 1, institucion: 'Hospital General MAYA' }

const persona = (u: Partial<UsuarioPersonal>): UsuarioPersonal => ({
  id: 1,
  usuario: 'ana.torres',
  correo: 'a.torres@hospital.mx',
  nombre: 'Ana Torres',
  rol: 'RECEPCION',
  rolEtiqueta: 'Recepción',
  especialidad: null,
  cedulaProfesional: null,
  consultorio: null,
  area: null,
  telefono: null,
  ultimoAcceso: '2026-11-26T17:52:00Z',
  ultimoAccesoFallido: false,
  estado: 'ACTIVO',
  fechaAlta: null,
  fechaBaja: null,
  motivoBaja: null,
  vigenciaHasta: null,
  ...u,
})

const LOPEZ = persona({
  id: 2,
  usuario: 'patricia.lopez',
  correo: 'dra.lopez@hospital.mx',
  nombre: 'Dra. Patricia López',
  rol: 'MEDICO',
  rolEtiqueta: 'Médico',
  ultimoAcceso: '2026-11-26T14:02:00Z',
  ultimoAccesoFallido: true,
  estado: 'BLOQUEADA',
})
const SALAS = persona({ id: 3, usuario: 'jorge.salas', correo: 'j.salas@hospital.mx', nombre: 'Jorge Salas', estado: 'BAJA', fechaBaja: '2026-10-02', motivoBaja: 'Renuncia voluntaria' })

describe('Usuarios y accesos (mockup 15)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => vi.unstubAllGlobals())

  it('desbloquea una cuenta y muestra el último acceso fallido', async () => {
    const api = simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: SESION },
      'GET /api/admin/usuarios': { status: 200, cuerpo: [LOPEZ, persona({})] },
      'POST /api/admin/usuarios/2/desbloqueo': { status: 200, cuerpo: { ...LOPEZ, estado: 'ACTIVO' } },
    })
    renderConRutas([{ path: '/', element: <PaginaUsuarios /> }])
    const u = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'Personal de Hospital General MAYA' })).toBeInTheDocument()
    const fila = screen.getByText('Dra. Patricia López').closest('tr')!
    expect(within(fila).getByText('26/11 08:02 · fallido')).toBeInTheDocument()
    expect(within(fila).getByText('Bloqueada')).toBeInTheDocument()

    await u.click(within(fila).getByRole('button', { name: 'Desbloquear' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Se desbloqueó la cuenta de Dra. Patricia López.')
    expect(api).toHaveBeenCalledWith('/api/admin/usuarios/2/desbloqueo', expect.objectContaining({ method: 'POST' }))
  })

  it('marca el correo repetido en el alta rápida', async () => {
    simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: SESION },
      'GET /api/admin/usuarios': { status: 200, cuerpo: [persona({})] },
      'POST /api/admin/usuarios': {
        status: 400,
        cuerpo: { codigo: 'VALIDACION', detail: 'x', errores: [{ campo: 'correo', mensaje: 'Este correo ya pertenece a otro usuario.' }] },
      },
    })
    renderConRutas([{ path: '/', element: <PaginaUsuarios /> }])
    const u = userEvent.setup()
    const formulario = await screen.findByRole('form', { name: 'Nuevo usuario' })

    await u.type(within(formulario).getByLabelText('Nombre completo'), 'Mariana Cruz Peña')
    await u.type(within(formulario).getByLabelText('Correo institucional'), 'a.torres@hospital.mx')
    await u.click(within(formulario).getByRole('button', { name: 'Crear usuario' }))

    expect(await within(formulario).findByText('Este correo ya pertenece a otro usuario.')).toBeInTheDocument()
    expect(within(formulario).getByLabelText('Correo institucional')).toHaveAttribute('aria-invalid', 'true')
    expect(within(formulario).getByLabelText('Institución')).toHaveValue('Hospital General MAYA')
  })

  it('el auditor solo ve la lista, sin acciones ni alta', async () => {
    simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: { ...SESION, rol: 'AUDITOR' } },
      'GET /api/admin/usuarios': { status: 200, cuerpo: [LOPEZ] },
    })
    renderConRutas([{ path: '/', element: <PaginaUsuarios soloLectura /> }])
    expect(await screen.findByText('Dra. Patricia López')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Desbloquear' })).not.toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Nuevo usuario' })).not.toBeInTheDocument()
  })

  it('busca y limpia en la lista de usuarios', async () => {
    simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: SESION },
      'GET /api/admin/usuarios': { status: 200, cuerpo: [LOPEZ, persona({})] },
    })
    renderConRutas([{ path: '/', element: <PaginaUsuarios /> }])
    const u = userEvent.setup()
    const buscar = await screen.findByRole('search')

    expect(await screen.findByText('Ana Torres')).toBeInTheDocument()
    await u.type(within(buscar).getByLabelText('Buscar por nombre, correo o usuario'), 'Patricia')
    await u.click(within(buscar).getByRole('button', { name: 'Buscar' }))
    expect(screen.getByText('Dra. Patricia López')).toBeInTheDocument()
    expect(screen.queryByText('Ana Torres')).not.toBeInTheDocument()

    await u.click(within(buscar).getByRole('button', { name: 'Limpiar' }))
    expect(screen.getByText('Ana Torres')).toBeInTheDocument()
  })
})

describe('Alta de personal por perfil (mockup 16)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => vi.unstubAllGlobals())

  it('pide los datos del médico y marca la cédula repetida', async () => {
    const api = simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: SESION },
      'POST /api/admin/usuarios': {
        status: 400,
        cuerpo: {
          codigo: 'VALIDACION',
          detail: 'x',
          errores: [{ campo: 'cedulaProfesional', mensaje: 'Esta cédula ya está registrada con otro usuario.' }],
        },
      },
    })
    renderConRutas([{ path: '/', element: <PaginaAltaPersonal /> }])
    const u = userEvent.setup()

    expect(screen.getByRole('button', { name: 'Médico' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { name: '3 · Datos del perfil: Médico' })).toBeInTheDocument()
    const darDeAlta = screen.getByRole('button', { name: 'Dar de alta' })
    expect(darDeAlta).toBeDisabled()

    await u.type(screen.getByLabelText(/^Nombre completo/), 'Dra. Patricia López Ortega')
    await u.type(screen.getByLabelText(/^CURP/), 'LOOP800412MDFPRT09')
    await u.type(screen.getByLabelText(/^Correo institucional/), 'p.lopez@hospital.mx')
    await u.type(screen.getByLabelText(/^Cédula profesional/), '1234567')
    await u.type(screen.getByLabelText(/^Especialidad/), 'Medicina interna')
    await u.type(screen.getByLabelText(/^Consultorio/), 'Consultorio 14')
    await u.click(darDeAlta)

    expect(await screen.findByText('Esta cédula ya está registrada con otro usuario.')).toBeInTheDocument()
    const enviado = JSON.parse(
      api.mock.calls.find(([url, init]) => url === '/api/admin/usuarios' && init?.method === 'POST')![1]!.body as string,
    )
    expect(enviado).toMatchObject({ rol: 'MEDICO', cedulaProfesional: '1234567', especialidad: 'Medicina interna', duracionCitaMin: 30 })
  })

  it('para Recepción pide área, turno y agendas en lugar de cédula', async () => {
    simularApi({ 'GET /api/auth/sesion': { status: 200, cuerpo: SESION } })
    renderConRutas([{ path: '/', element: <PaginaAltaPersonal /> }])
    const u = userEvent.setup()

    await u.click(screen.getByRole('button', { name: 'Recepción' }))

    expect(screen.getByRole('heading', { name: '3 · Datos del perfil: Recepción' })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Área/)).toBeInTheDocument()
    expect(screen.getByLabelText('Turno')).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Cédula profesional/)).not.toBeInTheDocument()
  })

  it('para Recepción deja elegir los médicos cuyo consultorio atiende', async () => {
    const api = simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: SESION },
      'GET /api/admin/usuarios': {
        status: 200,
        cuerpo: [persona({ id: 2, usuario: 'elena', nombre: 'Dra. Elena Campos Ibarra', rol: 'MEDICO', rolEtiqueta: 'Médico' })],
      },
      'POST /api/admin/usuarios': { status: 200, cuerpo: persona({ id: 9, nombre: 'Recepción Nueva' }) },
    })
    renderConRutas([{ path: '/', element: <PaginaAltaPersonal /> }])
    const u = userEvent.setup()

    await u.click(screen.getByRole('button', { name: 'Recepción' }))
    await u.type(screen.getByLabelText(/^Nombre completo/), 'Recepción Nueva')
    await u.type(screen.getByLabelText(/^CURP/), 'RECN900101MDFXXX01')
    await u.type(screen.getByLabelText(/^Correo institucional/), 'recepcion@hospital.mx')
    await u.type(screen.getByLabelText(/^Área/), 'Consulta externa')
    await u.click(await screen.findByLabelText('Dra. Elena Campos Ibarra'))
    await u.click(screen.getByRole('button', { name: 'Dar de alta' }))

    const enviado = JSON.parse(
      api.mock.calls.find(([url, init]) => url === '/api/admin/usuarios' && init?.method === 'POST')![1]!.body as string,
    )
    expect(enviado.medicoIds).toEqual([2])
  })
})

describe('Baja de personal (mockup 17)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => vi.unstubAllGlobals())

  it('avisa de las citas pendientes y exige reasignarlas antes de confirmar', async () => {
    const activa = { ...LOPEZ, estado: 'ACTIVO' as const }
    const api = simularApi({})
    api.mockImplementation(async (url: string, init: RequestInit = {}) => {
      const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (url === '/api/auth/sesion') return json(SESION)
      if (url === '/api/admin/usuarios') return json([activa, SALAS])
      if (url.startsWith('/api/admin/usuarios/2/impacto-baja')) return json({ fechaEfectiva: '2026-12-31', citasPendientes: 3, notasSinFirmar: 0 })
      if (url === '/api/medicos') return json([{ id: 2, nombre: 'Dra. Patricia López' }, { id: 5, nombre: 'Dr. Luis Méndez' }])
      if (url === '/api/admin/usuarios/2/baja' && init.method === 'POST') return json({ ...activa, estado: 'BAJA_PROGRAMADA', fechaBaja: '2026-12-31' })
      throw new Error(`Petición no simulada: ${url}`)
    })
    renderConRutas([{ path: '/', element: <PaginaBajas /> }])
    const u = userEvent.setup()

    const insignia = await screen.findByTitle('Baja · 02/10/2026')
    expect(insignia).toHaveTextContent('Baja')
    expect(insignia).toHaveTextContent('02/10/2026')
    expect(screen.getByRole('button', { name: 'Reactivar a Jorge Salas' })).toBeInTheDocument()

    await u.click(screen.getByRole('button', { name: 'Dar de baja a Dra. Patricia López' }))
    const dialogo = screen.getByRole('dialog', { name: 'Dar de baja a Dra. Patricia López' })
    expect(await within(dialogo).findByText('Tiene 3 citas sin reasignar.')).toBeInTheDocument()

    await u.type(within(dialogo).getByLabelText(/^Motivo/), 'Término de contrato')
    const confirmar = within(dialogo).getByRole('button', { name: 'Confirmar baja' })
    expect(confirmar).toBeDisabled()
    const medico = within(dialogo).getByLabelText(/^Reasignar citas a/)
    expect(within(medico).queryByRole('option', { name: 'Dra. Patricia López' })).not.toBeInTheDocument()
    await u.selectOptions(medico, 'Dr. Luis Méndez')
    await u.click(confirmar)

    expect(await screen.findByRole('status')).toHaveTextContent('quedó programada para el 31/12/2026')
    const baja = JSON.parse(api.mock.calls.find(([url]) => url === '/api/admin/usuarios/2/baja')![1]!.body as string)
    expect(baja).toMatchObject({ motivo: 'Término de contrato', reasignarA: 5, avisarPacientes: true })
  })

  it('busca y limpia en bajas de personal', async () => {
    simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: SESION },
      'GET /api/admin/usuarios': { status: 200, cuerpo: [LOPEZ, SALAS] },
    })
    renderConRutas([{ path: '/', element: <PaginaBajas /> }])
    const u = userEvent.setup()
    const buscar = await screen.findByRole('search')

    expect(await screen.findByText('Jorge Salas')).toBeInTheDocument()
    await u.type(within(buscar).getByLabelText(/Buscar por nombre, correo, rol o motivo/), 'Patricia')
    await u.click(within(buscar).getByRole('button', { name: 'Buscar' }))
    expect(screen.getByText('Dra. Patricia López')).toBeInTheDocument()
    expect(screen.queryByText('Jorge Salas')).not.toBeInTheDocument()

    await u.click(within(buscar).getByRole('button', { name: 'Limpiar' }))
    expect(screen.getByText('Jorge Salas')).toBeInTheDocument()
  })

  it('no deja dar de baja a quien tiene notas sin firmar', async () => {
    const api = simularApi({})
    api.mockImplementation(async (url: string) => {
      const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (url === '/api/auth/sesion') return json(SESION)
      if (url === '/api/admin/usuarios') return json([{ ...LOPEZ, estado: 'ACTIVO' }])
      if (url.startsWith('/api/admin/usuarios/2/impacto-baja')) return json({ fechaEfectiva: '2026-12-31', citasPendientes: 3, notasSinFirmar: 1 })
      return json([])
    })
    renderConRutas([{ path: '/', element: <PaginaBajas /> }])
    const u = userEvent.setup()

    await u.click(await screen.findByRole('button', { name: 'Dar de baja a Dra. Patricia López' }))
    const dialogo = screen.getByRole('dialog')
    expect(await within(dialogo).findByText('Tiene 3 citas sin reasignar y 1 nota sin firmar.')).toBeInTheDocument()
    expect(within(dialogo).getByText('Reasigna las citas y pide que firme o cancele la nota antes de la baja.')).toBeInTheDocument()
    await u.type(within(dialogo).getByLabelText(/^Motivo/), 'Término de contrato')
    expect(within(dialogo).getByRole('button', { name: 'Confirmar baja' })).toBeDisabled()
  })
})

describe('Definir contraseña (enlace del correo de alta)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => vi.unstubAllGlobals())

  it('guarda la contraseña con el token del enlace', async () => {
    const api = simularApi({ 'POST /api/auth/definir-contrasena': { status: 204 } })
    renderConRutas([{ path: '/definir-contrasena', element: <PaginaDefinirContrasena /> }], '/definir-contrasena?token=abc123')
    const u = userEvent.setup()

    await u.type(screen.getByLabelText('Nueva contraseña'), 'Segura2026')
    await u.type(screen.getByLabelText('Confirma la contraseña'), 'Segura202')
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeInTheDocument()
    await u.type(screen.getByLabelText('Confirma la contraseña'), '6')
    await u.click(screen.getByRole('button', { name: 'Guardar contraseña' }))

    expect(await screen.findByRole('status')).toHaveTextContent('ya puedes iniciar sesión')
    expect(JSON.parse(api.mock.calls[0][1]!.body as string)).toEqual({ token: 'abc123', contrasena: 'Segura2026' })
  })
})
