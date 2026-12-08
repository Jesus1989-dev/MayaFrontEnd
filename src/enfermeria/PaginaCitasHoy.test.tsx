import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { diaSiguiente, hoyIso } from '../agenda/api'
import { renderConRutas, simularApi } from '../test/utilidades'
import type { CitaDelDia } from './api'
import { PaginaCitasHoy } from './PaginaCitasHoy'

const HOY = hoyIso()
const MANANA = diaSiguiente(HOY)

function cita(id: number, hora: string, paciente: string, curp: string, estado: CitaDelDia['estado']): CitaDelDia {
  return {
    id,
    hora,
    pacienteId: id * 10,
    paciente,
    numeroExpediente: `00048${id}`,
    curp,
    medicoId: 3,
    medico: 'Dr. Luis Méndez',
    tipo: 'PRIMERA_VEZ',
    motivo: 'Consulta de primera vez',
    estado,
  }
}

const CITAS = [
  cita(4, '09:30', 'Pedro Castillo Mora', 'CAMP780923HDFSRD01', 'NO_SE_PRESENTO'),
  cita(5, '10:00', 'José Ramírez Ortiz', 'RAOJ850210HDFMRS06', 'PROGRAMADA'),
  cita(6, '10:30', 'María Fernanda Ruiz Salgado', 'RUSM880314MDFZLR05', 'PROGRAMADA'),
  cita(7, '11:00', 'Lucía Herrera Gómez', 'HEGL920505MDFRMC02', 'LLEGO'),
]

function mostrar() {
  return renderConRutas(
    [
      { path: '/enfermeria/citas', element: <PaginaCitasHoy /> },
      { path: '/enfermeria/somatometria', element: <p>pantalla de somatometría</p> },
    ],
    '/enfermeria/citas',
  )
}

const fila = (paciente: string) => screen.getByRole('row', { name: new RegExp(paciente) })

describe('PaginaCitasHoy (enfermería · confirmar llegada)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${HOY}T08:00:00`))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('lista las citas de hoy con su estado y cuántas faltan por llegar', async () => {
    simularApi({ 'GET /api/citas/hoy': { status: 200, cuerpo: CITAS } })
    mostrar()

    expect(await screen.findByText('Fichas de hoy · 2 pendientes de llegada')).toBeInTheDocument()
    expect(fila('José Ramírez Ortiz')).toHaveTextContent('Por llegar')
    expect(fila('Lucía Herrera Gómez')).toHaveTextContent('Llegó')
    expect(fila('Pedro Castillo Mora')).toHaveTextContent('No se presentó')
    expect(within(fila('José Ramírez Ortiz')).getByRole('button', { name: 'Confirmar llegada' })).toBeInTheDocument()
  })

  it('filtra por CURP, nombre o expediente sin distinguir acentos', async () => {
    simularApi({ 'GET /api/citas/hoy': { status: 200, cuerpo: CITAS } })
    mostrar()
    const u = userEvent.setup()
    await screen.findByText('Fichas de hoy · 2 pendientes de llegada')

    const campo = screen.getByLabelText('Buscar por CURP, nombre o expediente')
    const todas = screen.getAllByRole('row').length
    await u.type(campo, 'lucia')
    // Filtra al pulsar «Buscar».
    expect(screen.getAllByRole('row')).toHaveLength(todas)
    await u.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(screen.getAllByRole('row')).toHaveLength(2) // encabezado + Lucía

    await u.clear(campo)
    await u.type(campo, 'rusm880314{Enter}')
    expect(fila('María Fernanda Ruiz Salgado')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(2)

    await u.clear(campo)
    await u.type(campo, 'nadie{Enter}')
    expect(screen.getByText('Ninguna cita de hoy coincide con «nadie».')).toBeInTheDocument()

    await u.click(screen.getByRole('button', { name: 'Limpiar' }))
    expect(screen.getAllByRole('row')).toHaveLength(todas)
  })

  it('confirmar la llegada actualiza la fila y ofrece tomar la somatometría', async () => {
    let llego = false
    const api = simularApi({
      'GET /api/citas/hoy': () => ({
        status: 200,
        cuerpo: CITAS.map((c) => (c.id === 5 && llego ? { ...c, estado: 'LLEGO' } : c)),
      }),
      'POST /api/citas/5/llegada': () => {
        llego = true
        return { status: 200, cuerpo: { ...CITAS[1], estado: 'LLEGO' } }
      },
    })
    const router = mostrar()
    const u = userEvent.setup()

    await u.click(within(await screen.findByRole('row', { name: /José Ramírez Ortiz/ })).getByRole('button', { name: 'Confirmar llegada' }))

    const tomar = await within(fila('José Ramírez Ortiz')).findByRole('button', { name: 'Tomar somatometría' })
    expect(api).toHaveBeenCalledWith('/api/citas/5/llegada', expect.objectContaining({ method: 'POST' }))
    await u.click(tomar)
    expect(await screen.findByText('pantalla de somatometría')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?cita=5')
  })

  it('marca que el paciente no se presentó', async () => {
    const api = simularApi({
      'GET /api/citas/hoy': { status: 200, cuerpo: CITAS },
      'POST /api/citas/6/no-show': { status: 200, cuerpo: { ...CITAS[2], estado: 'NO_SE_PRESENTO' } },
    })
    mostrar()
    const u = userEvent.setup()

    await u.click(within(await screen.findByRole('row', { name: /María Fernanda/ })).getByRole('button', { name: 'No se presentó' }))

    expect(api).toHaveBeenCalledWith('/api/citas/6/no-show', expect.objectContaining({ method: 'POST' }))
  })

  it('reprograma a quien no se presentó en un horario libre del mismo médico', async () => {
    const agendaManana = {
      fecha: MANANA,
      medico: { id: 3, nombre: 'Dr. Luis Méndez', especialidad: 'Medicina interna' },
      horarios: [
        { hora: '08:00', estado: 'OCUPADO', cita: { id: 1, paciente: 'Otro', tipo: 'SUBSECUENTE' } },
        { hora: '08:30', estado: 'DISPONIBLE', cita: null },
        { hora: '09:00', estado: 'DISPONIBLE', cita: null },
      ],
    }
    const api = simularApi({
      'GET /api/citas/hoy': { status: 200, cuerpo: CITAS },
      [`GET /api/agenda?medicoId=3&fecha=${MANANA}`]: { status: 200, cuerpo: agendaManana },
      'POST /api/citas/4/reprogramar': {
        status: 201,
        cuerpo: { id: 9, pacienteId: 40, paciente: 'Pedro Castillo Mora', numeroExpediente: '000484', medicoId: 3, fecha: MANANA, hora: '08:30', tipo: 'PRIMERA_VEZ', motivo: 'x', estado: 'PROGRAMADA' },
      },
    })
    mostrar()
    const u = userEvent.setup()

    await u.click(within(await screen.findByRole('row', { name: /Pedro Castillo Mora/ })).getByRole('button', { name: 'Reprogramar' }))
    const formulario = screen.getByRole('group', { name: 'Reprogramar a Pedro Castillo Mora' })
    expect(within(formulario).getByLabelText('Nuevo día')).toHaveValue(MANANA)
    const horario = within(formulario).getByLabelText('Nuevo horario')
    await within(horario).findByRole('option', { name: '08:30' })
    expect(within(horario).queryByRole('option', { name: '08:00' })).not.toBeInTheDocument()

    await u.selectOptions(horario, '08:30')
    await u.click(within(formulario).getByRole('button', { name: 'Confirmar' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Pedro Castillo Mora quedó reprogramado(a) para mañana a las 08:30')
    const [, init] = api.mock.calls.find(([url]) => url === '/api/citas/4/reprogramar')!
    expect(JSON.parse(init!.body as string)).toEqual({ fecha: MANANA, hora: '08:30' })
  })

  it('muestra el motivo si una acción falla', async () => {
    simularApi({
      'GET /api/citas/hoy': { status: 200, cuerpo: CITAS },
      'POST /api/citas/5/llegada': {
        status: 409,
        cuerpo: { status: 409, codigo: 'TRANSICION_INVALIDA', detail: 'La cita ya está en estado "Llegó": no se puede confirmar la llegada.' },
      },
    })
    mostrar()
    const u = userEvent.setup()

    await u.click(within(await screen.findByRole('row', { name: /José Ramírez Ortiz/ })).getByRole('button', { name: 'Confirmar llegada' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('no se puede confirmar la llegada')
  })
})
