import { screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import type { CitaDelDia, Referencia } from './api'
import { PaginaSomatometria } from './PaginaSomatometria'

const REFERENCIAS: Referencia[] = [
  { signo: 'PRESION_SISTOLICA', nombre: 'Presión sistólica', unidad: 'mmHg', campo: 'sistolica', minimo: 90, maximo: 129 },
  { signo: 'PRESION_DIASTOLICA', nombre: 'Presión diastólica', unidad: 'mmHg', campo: 'diastolica', minimo: 60, maximo: 84 },
  { signo: 'FRECUENCIA_CARDIACA', nombre: 'Frecuencia cardiaca', unidad: 'lpm', campo: 'frecuenciaCardiaca', minimo: 60, maximo: 100 },
  { signo: 'SATURACION_OXIGENO', nombre: 'Oxigenación (SpO₂)', unidad: '%', campo: 'saturacionOxigeno', minimo: 95, maximo: 100 },
  { signo: 'TEMPERATURA', nombre: 'Temperatura', unidad: '°C', campo: 'temperatura', minimo: 36, maximo: 37.5 },
  { signo: 'PESO', nombre: 'Peso', unidad: 'kg', campo: 'pesoKg', minimo: null, maximo: null },
  { signo: 'TALLA', nombre: 'Talla', unidad: 'm', campo: 'tallaM', minimo: null, maximo: null },
  { signo: 'IMC', nombre: 'Índice de masa corporal', unidad: 'kg/m²', campo: null, minimo: 18.5, maximo: 24.9 },
]

const base = { medicoId: 3, medico: 'Dr. Luis Méndez', tipo: 'PRIMERA_VEZ', motivo: 'Consulta' } as const
const CITAS: CitaDelDia[] = [
  { ...base, id: 5, hora: '10:00', pacienteId: 50, paciente: 'José Ramírez Ortiz', numeroExpediente: '000485', curp: 'RAOJ850210HDFMRS06', estado: 'PROGRAMADA' },
  { ...base, id: 6, hora: '10:30', pacienteId: 60, paciente: 'María Fernanda Ruiz Salgado', numeroExpediente: '000482', curp: 'RUSM880314MDFZLR05', estado: 'LLEGO' },
  { ...base, id: 7, hora: '11:00', pacienteId: 70, paciente: 'Lucía Herrera Gómez', numeroExpediente: '000487', curp: 'HEGL920505MDFRMC02', estado: 'LLEGO' },
]

const BASE = {
  'GET /api/citas/hoy': { status: 200, cuerpo: CITAS },
  'GET /api/somatometria/referencias': { status: 200, cuerpo: REFERENCIAS },
}

function mostrar(ruta = '/enfermeria/somatometria') {
  return renderConRutas(
    [
      { path: '/enfermeria/somatometria', element: <PaginaSomatometria /> },
      { path: '/enfermeria/citas', element: <p>mis citas de hoy</p> },
    ],
    ruta,
  )
}

const valor = (signo: string) => screen.getByLabelText(signo)
const renglon = (signo: string) => screen.getByRole('row', { name: new RegExp(`^${signo}`) })

async function capturar(u: UserEvent) {
  await u.type(await screen.findByLabelText('Presión sistólica'), '150')
  await u.type(valor('Presión diastólica'), '82')
  await u.type(valor('Frecuencia cardiaca'), '78')
  await u.type(valor('Oxigenación (SpO₂)'), '97')
  await u.type(valor('Temperatura'), '36.6')
  await u.type(valor('Peso'), '74')
  await u.type(valor('Talla'), '1.62')
}

describe('PaginaSomatometria (pantallas 05–06)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sin cita elegida lista solo a quienes ya llegaron', async () => {
    simularApi(BASE)
    const router = mostrar()
    const u = userEvent.setup()

    const lista = await screen.findByRole('table', { name: 'Pacientes en espera de somatometría' })
    expect(within(lista).getAllByRole('row')).toHaveLength(3) // encabezado + María + Lucía
    expect(within(lista).queryByText('José Ramírez Ortiz')).not.toBeInTheDocument()

    await u.click(within(within(lista).getByRole('row', { name: /Lucía/ })).getByRole('button', { name: 'Tomar signos' }))
    expect(router.state.location.search).toBe('?cita=7')
    expect(await screen.findByRole('heading', { name: 'Lucía Herrera Gómez' })).toBeInTheDocument()
  })

  it('desde el menú del médico los enlaces vuelven a sus propias pantallas', async () => {
    simularApi({ ...BASE, 'GET /api/citas/hoy': { status: 200, cuerpo: [CITAS[0]] } })
    renderConRutas([{ path: '/medico/somatometria', element: <PaginaSomatometria /> }], '/medico/somatometria')

    expect(await screen.findByText('Consultorio')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mis citas de hoy' })).toHaveAttribute('href', '/medico/citas')
  })

  it('evalúa cada valor contra su referencia mientras se captura y calcula el IMC', async () => {
    simularApi(BASE)
    mostrar('/enfermeria/somatometria?cita=6')
    const u = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'María Fernanda Ruiz Salgado' })).toBeInTheDocument()
    await capturar(u)

    expect(renglon('Presión sistólica')).toHaveTextContent('Fuera de rango ↑')
    expect(renglon('Frecuencia cardiaca')).toHaveTextContent('Normal')
    expect(renglon('Índice de masa corporal')).toHaveTextContent('28.2')
    expect(renglon('Índice de masa corporal')).toHaveTextContent('Fuera de rango ↑')
    expect(renglon('Peso')).toHaveTextContent('—')
  })

  it('registra la somatometría y confirma que el paciente pasó a consulta', async () => {
    const api = simularApi({
      ...BASE,
      'POST /api/citas/6/somatometria': {
        status: 201,
        cuerpo: { citaId: 6, pacienteId: 60, mediciones: [], imc: 28.2, resumen: 'TA 150/82 · FC 78 · SpO₂ 97 % · Temp 36.6 °C · Peso 74 kg · Talla 1.62 m · IMC 28.2', fechaRegistro: '2026-11-30T16:00:00Z' },
      },
    })
    mostrar('/enfermeria/somatometria?cita=6')
    const u = userEvent.setup()

    await capturar(u)
    await u.click(screen.getByRole('button', { name: 'Registrar somatometría' }))

    expect(await screen.findByRole('heading', { name: 'Somatometría registrada' })).toBeInTheDocument()
    expect(screen.getByText(/pasó a consulta con Dr\. Luis Méndez/)).toBeInTheDocument()
    expect(screen.getByText('TA 150/82 · FC 78 · SpO₂ 97 % · Temp 36.6 °C · Peso 74 kg · Talla 1.62 m · IMC 28.2')).toBeInTheDocument()
    const [, init] = api.mock.calls.find(([url]) => url === '/api/citas/6/somatometria')!
    expect(JSON.parse(init!.body as string)).toEqual({
      sistolica: 150,
      diastolica: 82,
      frecuenciaCardiaca: 78,
      saturacionOxigeno: 97,
      temperatura: 36.6,
      pesoKg: 74,
      tallaM: 1.62,
    })
  })

  it('no envía si falta un valor y marca cuál', async () => {
    const api = simularApi(BASE)
    mostrar('/enfermeria/somatometria?cita=6')
    const u = userEvent.setup()

    await u.type(await screen.findByLabelText('Presión sistólica'), '120')
    await u.click(screen.getByRole('button', { name: 'Registrar somatometría' }))

    expect(within(renglon('Presión diastólica')).getByText('Captura este valor')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalledWith('/api/citas/6/somatometria', expect.anything())
  })

  it('muestra en su renglón el error que devuelve el servidor', async () => {
    simularApi({
      ...BASE,
      'POST /api/citas/6/somatometria': {
        status: 400,
        cuerpo: {
          status: 400,
          codigo: 'VALIDACION',
          detail: 'Talla: captura un valor entre 0.30 y 2.50 m',
          errores: [{ campo: 'tallaM', mensaje: 'Talla: captura un valor entre 0.30 y 2.50 m' }],
        },
      },
    })
    mostrar('/enfermeria/somatometria?cita=6')
    const u = userEvent.setup()

    await capturar(u)
    await u.click(screen.getByRole('button', { name: 'Registrar somatometría' }))

    expect(await within(renglon('Talla')).findByText('Talla: captura un valor entre 0.30 y 2.50 m')).toBeInTheDocument()
  })
})
