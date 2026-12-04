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

  it('la especialidad filtra la lista de médicos', async () => {
    simularApi(BASE)
    mostrar()
    const u = userEvent.setup()

    await agendaCargada()
    await u.selectOptions(screen.getByLabelText('Especialidad / Área'), 'Medicina familiar')

    const medico = screen.getByLabelText('Médico')
    expect(within(medico).getAllByRole('option').map((o) => o.textContent)).toEqual(['Dra. Elena López'])
    await waitFor(() => expect(medico).toHaveValue('2'))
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
    await u.click(screen.getByRole('button', { name: 'Agendar cita' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Cita agendada: María Fernanda Ruiz Salgado a las 09:30 con Dr. Luis Méndez',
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
    await u.click(screen.getByRole('button', { name: 'Agendar cita' }))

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
    expect(within(horarios).getByRole('button', { name: '09:30 Pasado' })).toBeDisabled()
    expect(within(horarios).getByRole('button', { name: '10:30 Disponible' })).toBeEnabled()
    expect(within(screen.getByLabelText('Horario')).queryByRole('option', { name: '09:30' })).not.toBeInTheDocument()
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
    await u.click(screen.getByRole('button', { name: 'Agendar cita' }))

    expect(await screen.findByText('Elige un paciente')).toBeInTheDocument()
    expect(screen.getByLabelText('Buscar por identificador único o CURP o RFC o nombre')).toBeInTheDocument()
  })
})
