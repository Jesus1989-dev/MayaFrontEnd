import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import { hoyIso } from './api'
import { PaginaAgenda } from './PaginaAgenda'

const HOY = hoyIso()
const MEDICOS = [
  { id: 1, nombre: 'Dr. Luis Méndez', especialidad: 'Medicina interna' },
  { id: 2, nombre: 'Dra. Elena López', especialidad: 'Medicina familiar' },
]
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
  telefono: null,
  correo: null,
}

function agenda(medico = MEDICOS[0], ocupadas: Record<string, string> = { '08:00': 'José Ramírez' }) {
  const horas = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00']
  return {
    fecha: HOY,
    medico,
    horarios: horas.map((hora) =>
      ocupadas[hora]
        ? {
            hora,
            estado: 'OCUPADO',
            cita: {
              id: 9,
              pacienteId: 7,
              paciente: ocupadas[hora],
              numeroExpediente: '000221',
              medicoId: medico.id,
              fecha: HOY,
              hora,
              tipo: 'SUBSECUENTE',
              motivo: 'Seguimiento',
              estado: 'PROGRAMADA',
            },
          }
        : { hora, estado: 'DISPONIBLE', cita: null },
    ),
  }
}

const BASE = {
  'GET /api/medicos': { status: 200, cuerpo: MEDICOS },
  [`GET /api/agenda?medicoId=1&fecha=${HOY}`]: { status: 200, cuerpo: agenda() },
  [`GET /api/agenda?medicoId=2&fecha=${HOY}`]: { status: 200, cuerpo: agenda(MEDICOS[1], {}) },
  'GET /api/pacientes/482': { status: 200, cuerpo: MARIA },
}

function mostrar(ruta = '/recepcion/agenda?paciente=482') {
  return renderConRutas([{ path: '/recepcion/agenda', element: <PaginaAgenda /> }], ruta)
}

const lista = () => screen.getByRole('list', { name: 'Horarios del día' })

/** Espera a que lleguen médicos y agenda del día (José Ramírez ocupa las 08:00). */
async function agendaCargada() {
  const l = await screen.findByRole('list', { name: 'Horarios del día' })
  await within(l).findByText('José Ramírez · Subsecuente')
  return l
}

describe('PaginaAgenda (pantalla 03)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
    // Reloj fijo a primera hora: las pruebas no dependen de la hora a la que se ejecutan.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${HOY}T07:00:00`))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('muestra los horarios ocupados y disponibles del primer médico, hoy', async () => {
    simularApi(BASE)
    mostrar()

    await agendaCargada()
    expect(within(lista()).getAllByRole('button', { name: /Disponible/ })).toHaveLength(6)
    expect(screen.getByLabelText('Médico')).toHaveValue('1')
    expect(screen.getByLabelText('Día')).toHaveValue(HOY)
  })

  it('propone el médico de seguimiento del paciente y muestra su especialidad', async () => {
    simularApi({
      ...BASE,
      'GET /api/pacientes/482': { status: 200, cuerpo: { ...MARIA, medicoSeguimientoId: 2 } },
    })
    mostrar()

    await waitFor(() => expect(screen.getByLabelText('Médico')).toHaveValue('2'))
    expect(screen.getByLabelText('Especialidad / Área')).toHaveValue('Medicina familiar')
    expect(within(screen.getByLabelText('Médico')).getByRole('option', { name: 'Dra. Elena López' }))
      .toBeInTheDocument()
  })

  it('la especialidad filtra la lista de médicos', async () => {
    simularApi(BASE)
    mostrar()
    const u = userEvent.setup()

    await agendaCargada()
    await u.selectOptions(screen.getByLabelText('Especialidad / Área'), 'Medicina familiar')

    const medico = screen.getByLabelText('Médico')
    expect(within(medico).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Todos (sin médico familiar asignado)',
      'Dra. Elena López',
    ])
    await waitFor(() => expect(medico).toHaveValue('2'))
  })

  it('con «Todos» consulta la agenda de cada médico y lista sus horarios libres juntos', async () => {
    const api = simularApi(BASE)
    mostrar()
    const u = userEvent.setup()
    await agendaCargada()

    await u.selectOptions(screen.getByLabelText('Médico'), 'Todos (sin médico familiar asignado)')

    expect(screen.getByLabelText('Médico')).toHaveValue('-1')
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(`/api/agenda?medicoId=2&fecha=${HOY}`, expect.anything()),
    )
    // Según la hora en que corre la prueba, quedan horarios libres o el aviso de que ya no hay.
    expect(
      await screen.findByText(
        (_, el) =>
          el?.getAttribute('aria-label') === 'Horarios libres de todos los médicos' ||
          el?.textContent === 'No quedan horarios libres este día con ningún médico.',
      ),
    ).toBeInTheDocument()
  })


  it('agenda al paciente que viene del registro en el horario elegido', async () => {
    const api = simularApi({
      ...BASE,
      'POST /api/citas': {
        status: 201,
        cuerpo: { ...agenda().horarios[0].cita, id: 10, pacienteId: 482, paciente: MARIA.nombreCompleto, hora: '09:30', tipo: 'PRIMERA_VEZ' },
      },
    })
    mostrar()
    const u = userEvent.setup()

    expect(await screen.findByText('María Fernanda Ruiz Salgado · Exp. 000482')).toBeInTheDocument()
    await u.click(within(await agendaCargada()).getByRole('button', { name: '09:30 Disponible' }))
    expect(screen.getByLabelText('Horario')).toHaveValue('09:30')
    await u.type(screen.getByLabelText('Motivo'), 'Consulta de primera vez')
    await u.click(screen.getByRole('button', { name: 'Agendar ficha' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Ficha agendada para hoy: María Fernanda Ruiz Salgado a las 09:30 con Dr. Luis Méndez',
    )
    const [, init] = api.mock.calls.find(([url]) => url === '/api/citas')!
    expect(JSON.parse(init!.body as string)).toEqual({
      pacienteId: 482,
      medicoId: 1,
      fecha: HOY,
      hora: '09:30',
      motivo: 'Consulta de primera vez',
      tipo: null,
    })
  })

  it('un doble clic en «Agendar» manda una sola cita', async () => {
    const api = simularApi({
      ...BASE,
      'POST /api/citas': {
        status: 201,
        cuerpo: { ...agenda().horarios[0].cita, id: 10, pacienteId: 482, paciente: MARIA.nombreCompleto, hora: '09:30', tipo: 'PRIMERA_VEZ' },
      },
    })
    mostrar()
    const u = userEvent.setup()

    expect(await screen.findByText('María Fernanda Ruiz Salgado · Exp. 000482')).toBeInTheDocument()
    await u.click(within(await agendaCargada()).getByRole('button', { name: '09:30 Disponible' }))
    await u.type(screen.getByLabelText('Motivo'), 'Consulta de primera vez')

    const boton = screen.getByRole('button', { name: 'Agendar ficha' })
    boton.click()
    boton.click()

    await screen.findByRole('status')
    expect(api.mock.calls.filter(([url]) => url === '/api/citas')).toHaveLength(1)
  })

  it('si el horario está ocupado ofrece los disponibles y se elige uno con un clic', async () => {
    simularApi({
      ...BASE,
      'POST /api/citas': {
        status: 409,
        cuerpo: {
          status: 409,
          codigo: 'HORARIO_OCUPADO',
          detail: 'Dr. Luis Méndez ya tiene una cita a las 10:00',
          disponibles: ['09:30', '10:30', '11:00'],
        },
      },
    })
    mostrar()
    const u = userEvent.setup()

    await screen.findByText('María Fernanda Ruiz Salgado · Exp. 000482')
    await agendaCargada()
    await u.selectOptions(screen.getByLabelText('Horario'), '10:00')
    await u.type(screen.getByLabelText('Motivo'), 'Consulta de primera vez')
    await u.click(screen.getByRole('button', { name: 'Agendar ficha' }))

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('Dr. Luis Méndez ya tiene una cita a las 10:00')
    expect(aviso).toHaveTextContent('Elige otro horario. Disponibles hoy:')
    await u.click(within(aviso).getByRole('button', { name: '10:30' }))

    expect(screen.getByLabelText('Horario')).toHaveValue('10:30')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('en la agenda de hoy las horas que ya pasaron no se pueden elegir', async () => {
    vi.setSystemTime(new Date(`${HOY}T10:15:00`))
    simularApi(BASE)
    mostrar()

    const horarios = await agendaCargada()
    expect(within(horarios).getByRole('button', { name: '09:30 Sin cita' })).toBeDisabled()
    expect(within(horarios).getByRole('button', { name: '10:30 Disponible' })).toBeEnabled()
    expect(within(screen.getByLabelText('Horario')).queryByRole('option', { name: '09:30' })).not.toBeInTheDocument()
  })

  it('en un día anterior dice cómo quedó cada horario: atendido, no se presentó o sin cita', async () => {
    const AYER = '2026-01-05'
    const espacio = (hora: string, estadoCita: string | null) => ({
      hora,
      estado: estadoCita ? 'OCUPADO' : 'DISPONIBLE',
      estadoCita,
      cita: null,
    })
    simularApi({
      ...BASE,
      [`GET /api/agenda?medicoId=1&fecha=${AYER}`]: {
        status: 200,
        cuerpo: {
          fecha: AYER,
          medico: MEDICOS[0],
          horarios: [espacio('08:00', 'LLEGO'), espacio('08:30', 'NO_SE_PRESENTO'), espacio('09:00', null)],
        },
      },
    })
    mostrar()
    const u = userEvent.setup()
    await agendaCargada()
    await u.clear(screen.getByLabelText('Día'))
    await u.type(screen.getByLabelText('Día'), AYER)

    const horarios = await screen.findByRole('list', { name: 'Horarios del día' })
    await waitFor(() => expect(within(horarios).getByText('Atendido')).toBeInTheDocument())
    expect(within(horarios).getByText('No se presentó')).toBeInTheDocument()
    expect(within(horarios).getByRole('button', { name: '09:00 Sin cita' })).toBeDisabled()
    expect(screen.getByRole('heading', { name: 'Nueva cita' })).toBeInTheDocument()
  })

  it('lo de hoy es una ficha: el formulario dice «Nueva ficha (hoy)»', async () => {
    simularApi(BASE)
    mostrar()
    await agendaCargada()
    expect(screen.getByRole('heading', { name: 'Nueva ficha (hoy)' })).toBeInTheDocument()
    expect(screen.getByText(/Horarios para ficha de/)).toBeInTheDocument()
  })

  describe('cuando la agenda de hoy ya terminó', () => {
    const manana = new Date(`${HOY}T12:00:00`)
    manana.setDate(manana.getDate() + 1)
    const MANANA = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, '0')}-${String(manana.getDate()).padStart(2, '0')}`
    const CON_MANANA = {
      ...BASE,
      [`GET /api/agenda?medicoId=1&fecha=${MANANA}`]: { status: 200, cuerpo: agenda(MEDICOS[0], {}) },
    }

    beforeEach(() => {
      vi.setSystemTime(new Date(`${HOY}T15:00:00`))
    })

    it('abre directamente el día siguiente y lo explica', async () => {
      simularApi(CON_MANANA)
      mostrar()

      expect(await screen.findByText('La agenda de hoy ya terminó. Te mostramos el día siguiente.')).toBeInTheDocument()
      expect(screen.getByLabelText('Día')).toHaveValue(MANANA)
      expect(await within(await screen.findByRole('list', { name: 'Horarios del día' })).findByRole('button', { name: '08:00 Disponible' })).toBeEnabled()
      expect(within(screen.getByLabelText('Horario')).getByRole('option', { name: '08:00' })).toBeInTheDocument()
    })

    it('si se vuelve a hoy a mano, el horario dice que ya no quedan y ofrece el día siguiente', async () => {
      simularApi(CON_MANANA)
      mostrar()
      const u = userEvent.setup()
      await within(await screen.findByRole('list', { name: 'Horarios del día' })).findByRole('button', { name: '08:00 Disponible' })

      await u.clear(screen.getByLabelText('Día'))
      await u.type(screen.getByLabelText('Día'), HOY)

      expect(await screen.findByText('La agenda de hoy ya terminó.')).toBeInTheDocument()
      expect(within(screen.getByLabelText('Horario')).getByRole('option', { name: 'No quedan horarios este día' })).toBeInTheDocument()
      await u.click(screen.getByRole('button', { name: 'Ver el día siguiente' }))
      expect(screen.getByLabelText('Día')).toHaveValue(MANANA)
    })
  })

  it('sin paciente elegido pide buscarlo', async () => {
    simularApi(BASE)
    mostrar('/recepcion/agenda')
    const u = userEvent.setup()

    await agendaCargada()
    await u.click(screen.getByRole('button', { name: 'Agendar ficha' }))

    expect(await screen.findByText('Elige un paciente')).toBeInTheDocument()
    expect(screen.getByLabelText('Buscar por identificador único o CURP o RFC o nombre')).toBeInTheDocument()
  })
})
