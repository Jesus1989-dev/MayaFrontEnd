import { screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import { PaginaRegistroPaciente } from './PaginaRegistroPaciente'

const SESION = {
  usuario: 'ana.torres',
  nombre: 'Ana Torres',
  rol: 'RECEPCION',
  institucionId: 1,
  institucion: 'Hospital General MAYA',
}
const ENTIDADES = ['Ciudad de México', 'Jalisco', 'Nacido en el extranjero']
const CP_03900 = {
  codigoPostal: '03900',
  municipio: 'Benito Juárez',
  entidad: 'Ciudad de México',
  ciudad: 'Ciudad de México',
  colonias: ['San José Insurgentes'],
}
const MARIA = {
  id: 482,
  numeroExpediente: '000482',
  nombreCompleto: 'María Fernanda Ruiz Salgado',
  curp: 'RUSM880314MDFZLR05',
  tipoIdentificador: 'NSS',
  identificador: '12345678903',
  rfc: null,
  fechaNacimiento: '1988-03-14',
  edad: 38,
  sexo: 'MUJER',
  telefono: '5500000000',
  correo: 'maria.ruiz@correo.com',
}

const BASE = {
  'GET /api/auth/sesion': { status: 200, cuerpo: SESION },
  'GET /api/catalogos/entidades': { status: 200, cuerpo: ENTIDADES },
  'GET /api/catalogos/cp/03900': { status: 200, cuerpo: CP_03900 },
}

function mostrar() {
  return renderConRutas(
    [
      { path: '/recepcion/registro', element: <PaginaRegistroPaciente /> },
      { path: '/recepcion/agenda', element: <p>agenda de citas</p> },
    ],
    '/recepcion/registro',
  )
}

const campo = (etiqueta: RegExp) => screen.getByLabelText(etiqueta)

async function llenarAdulta(u: UserEvent, curp = 'RUSM880314MDFZLR05') {
  await u.type(campo(/^Número de identificador/), '12345678903')
  await u.type(campo(/^Nombre\(s\)/), 'María Fernanda')
  await u.type(campo(/^Primer apellido/), 'Ruiz')
  await u.type(campo(/^Segundo apellido/), 'Salgado')
  await u.type(campo(/^CURP/), curp)
  await u.tab()
  await u.selectOptions(campo(/^Estado civil/), 'CASADO')
  await u.selectOptions(await screen.findByLabelText(/^Entidad federativa/), 'Ciudad de México')
  await u.type(campo(/^Correo electrónico/), 'maria.ruiz@correo.com')
  await u.type(campo(/^Calle/), 'Av. Insurgentes Sur')
  await u.type(campo(/^Número exterior/), '1605')
  await u.type(campo(/^Código postal/), '03900')
  await waitFor(() => expect(campo(/^Municipio o alcaldía/)).toHaveValue('Benito Juárez'))
}

describe('PaginaRegistroPaciente (pantalla 02)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('una CURP válida llena la fecha de nacimiento, el sexo y la edad', async () => {
    simularApi({ ...BASE, 'GET /api/pacientes?q=RUSM880314MDFZLR05': { status: 200, cuerpo: [] } })
    mostrar()
    const u = userEvent.setup()

    await u.type(campo(/^CURP/), 'rusm880314mdfzlr05')
    await u.tab()

    expect(campo(/^Fecha de nacimiento/)).toHaveValue('1988-03-14')
    expect(campo(/^Sexo/)).toHaveValue('MUJER')
    expect(campo(/^Entidad federativa/)).toHaveValue('Ciudad de México')
    expect((campo(/^Edad/) as HTMLInputElement).value).toMatch(/^\d+ años \(se calcula sola\)$/)
  })

  it('al completar la CURP se llenan fecha, sexo y entidad sin salir del campo', async () => {
    simularApi({ ...BASE, 'GET /api/pacientes?q=RUSM880314MDFZLR05': { status: 200, cuerpo: [] } })
    mostrar()
    const u = userEvent.setup()

    await u.type(campo(/^CURP/), 'RUSM880314MDFZLR05')

    await vi.waitFor(() => expect(campo(/^Entidad federativa/)).toHaveValue('Ciudad de México'))
    expect(campo(/^Sexo/)).toHaveValue('MUJER')
  })

  it('si el catálogo de entidades llega después de la CURP, la entidad se aplica al llegar', async () => {
    const real = simularApi({ ...BASE, 'GET /api/pacientes?q=RUSM880314MDFZLR05': { status: 200, cuerpo: [] } })
    let soltar: () => void = () => {}
    const espera = new Promise<void>((r) => (soltar = r))
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url).includes('/catalogos/entidades')) await espera
      return real(url, init)
    })
    mostrar()
    const u = userEvent.setup()

    await u.type(campo(/^CURP/), 'RUSM880314MDFZLR05')
    await u.tab()
    expect(campo(/^Sexo/)).toHaveValue('MUJER')
    soltar()

    await vi.waitFor(() => expect(campo(/^Entidad federativa/)).toHaveValue('Ciudad de México'))
  })

  it('una CURP mal escrita se marca sin consultar al servidor', async () => {
    simularApi(BASE)
    mostrar()
    const u = userEvent.setup()

    await u.type(campo(/^CURP/), 'RUSM880314MDFZLR04')
    await u.tab()

    expect(await screen.findByText('CURP no válida. Revisa las 18 posiciones.')).toBeInTheDocument()
  })

  it('si la CURP ya está registrada avisa y ofrece ir a la agenda o corregir', async () => {
    simularApi({ ...BASE, 'GET /api/pacientes?q=RUSM880314MDFZLR05': { status: 200, cuerpo: [MARIA] } })
    mostrar()
    const u = userEvent.setup()

    await u.type(campo(/^CURP/), 'RUSM880314MDFZLR05')
    await u.tab()

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('Ya existe un paciente con esta CURP')
    expect(aviso).toHaveTextContent('María Fernanda Ruiz Salgado · nació el 14/03/1988 · Exp. 000482')
    expect(screen.getByText('CURP válida, pero ya está registrada.')).toBeInTheDocument()

    await u.click(within(aviso).getByRole('button', { name: 'Es otra persona' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(campo(/^CURP/)).toHaveValue('')
    expect(campo(/^CURP/)).toHaveFocus()
  })

  it('"Agenda de citas" en el aviso lleva a la agenda con el paciente existente', async () => {
    simularApi({ ...BASE, 'GET /api/pacientes?q=RUSM880314MDFZLR05': { status: 200, cuerpo: [MARIA] } })
    const router = mostrar()
    const u = userEvent.setup()

    await u.type(campo(/^CURP/), 'RUSM880314MDFZLR05')
    await u.tab()
    await u.click(await screen.findByRole('button', { name: 'Agenda de citas' }))

    expect(await screen.findByText('agenda de citas')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?paciente=482')
  })

  it('el código postal llena colonia, municipio y entidad', async () => {
    simularApi(BASE)
    mostrar()
    const u = userEvent.setup()

    await u.type(campo(/^Código postal/), '03900')

    await waitFor(() => expect(campo(/^Municipio o alcaldía/)).toHaveValue('Benito Juárez'))
    expect(campo(/^Colonia/)).toHaveValue('San José Insurgentes')
    expect(campo(/^Entidad de residencia/)).toHaveValue('Ciudad de México')
  })

  it('para un menor se activa el tutor y no se puede guardar sin él', async () => {
    simularApi({ ...BASE, 'GET /api/pacientes?q=GOLA150301MDFMPNA0': { status: 200, cuerpo: [] } })
    mostrar()
    const u = userEvent.setup()
    const tutor = screen.getByRole('group', { name: 'Tutor o responsable legal' })
    expect(within(tutor).queryByLabelText(/^CURP del tutor/)).not.toBeInTheDocument()

    await u.type(campo(/^CURP/), 'GOLA150301MDFMPNA0')
    await u.tab()

    expect(await within(tutor).findByLabelText(/^CURP del tutor/)).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Guardar paciente' }))

    expect(await within(tutor).findByText('Escribe la CURP del tutor')).toBeInTheDocument()
    expect(within(tutor).getByText('El tutor debe aceptar el aviso de privacidad')).toBeInTheDocument()
  })

  it('guarda un adulto y muestra el número de expediente', async () => {
    const api = simularApi({
      ...BASE,
      'GET /api/pacientes?q=RUSM880314MDFZLR05': { status: 200, cuerpo: [] },
      'POST /api/pacientes': { status: 201, cuerpo: MARIA },
    })
    mostrar()
    const u = userEvent.setup()

    await llenarAdulta(u)
    await u.click(screen.getByRole('button', { name: 'Guardar paciente' }))

    expect(await screen.findByRole('heading', { name: 'Paciente registrado' })).toBeInTheDocument()
    expect(screen.getByText(/Exp\. 000482/)).toBeInTheDocument()

    const [, init] = api.mock.calls.find(([url, i]) => url === '/api/pacientes' && i?.method === 'POST')!
    const cuerpo = JSON.parse(init!.body as string)
    expect(cuerpo).toMatchObject({
      tipoIdentificador: 'NSS',
      identificador: '12345678903',
      curp: 'RUSM880314MDFZLR05',
      fechaNacimiento: '1988-03-14',
      sexo: 'MUJER',
      estadoCivil: 'CASADO',
      domicilio: { codigoPostal: '03900', colonia: 'San José Insurgentes', municipio: 'Benito Juárez' },
      tutores: [],
    })
  })

  it('los errores del servidor aparecen junto a su campo', async () => {
    simularApi({
      ...BASE,
      'GET /api/pacientes?q=RUSM880314MDFZLR05': { status: 200, cuerpo: [] },
      'POST /api/pacientes': {
        status: 400,
        cuerpo: {
          status: 400,
          codigo: 'VALIDACION',
          detail: 'Número de identificador no válido',
          errores: [{ campo: 'identificador', mensaje: 'Número de identificador no válido' }],
        },
      },
    })
    mostrar()
    const u = userEvent.setup()

    await llenarAdulta(u)
    await u.click(screen.getByRole('button', { name: 'Guardar paciente' }))

    expect(await screen.findByText('Número de identificador no válido')).toBeInTheDocument()
    expect(campo(/^Número de identificador/)).toHaveAttribute('aria-invalid', 'true')
  })

  it('valida el formato del correo', async () => {
    simularApi(BASE)
    mostrar()
    const u = userEvent.setup()

    await u.type(campo(/^Correo electrónico/), 'maria.ruiz@correo')
    await u.click(screen.getByRole('button', { name: 'Guardar paciente' }))

    expect(await screen.findByText('Escribe un correo válido, por ejemplo nombre@dominio.com')).toBeInTheDocument()
  })

  it('muestra quién registra y que queda en bitácora', async () => {
    simularApi(BASE)
    mostrar()

    expect(await screen.findByText(/Registro: Ana Torres/)).toBeInTheDocument()
    expect(screen.getByText(/queda en bitácora/)).toBeInTheDocument()
  })
})
