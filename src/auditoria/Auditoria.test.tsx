import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import type { ConsultaBitacora, EventoBitacora, Historial } from './api'
import { PaginaBitacora } from './PaginaBitacora'
import { PaginaHistorial } from './PaginaHistorial'

const evento = (e: Partial<EventoBitacora>): EventoBitacora => ({
  id: 1,
  fechaHora: '2026-11-26T18:41:07Z',
  tipo: 'INFORME_FIRMADO',
  accion: 'FIRMA',
  accionEtiqueta: 'Firma',
  usuarioId: 8,
  usuario: 'Dr. Raúl Ibarra',
  rol: 'Radiólogo',
  recurso: 'Informe IMG-0091',
  pacienteId: 60,
  expediente: '000482',
  paciente: 'María Fernanda Ruiz Salgado',
  equipo: 'RX-PC04',
  ip: '10.0.4.21',
  resultado: 'PERMITIDO',
  resultadoEtiqueta: 'Permitido',
  detalle: null,
  antes: null,
  despues: null,
  ...e,
})

const DENEGADO = evento({
  id: 3,
  fechaHora: '2026-11-26T17:52:10Z',
  tipo: 'ACCESO_DENEGADO',
  accion: 'CONSULTA',
  accionEtiqueta: 'Consulta',
  usuarioId: 1,
  usuario: 'Ana Torres',
  rol: 'Recepción',
  recurso: 'Resultados de laboratorio',
  expediente: '000317',
  equipo: 'REC-PC01',
  ip: '10.0.1.8',
  resultado: 'DENEGADO',
  resultadoEtiqueta: 'Denegado (403)',
})

const CONSULTA: ConsultaBitacora = {
  desde: '2026-11-20',
  hasta: '2026-11-26',
  hayMas: false,
  eventos: [evento({}), DENEGADO],
  alertas: [{ usuarioId: 1, usuario: 'Ana Torres', denegados: 3, minutos: 10, pacientes: 3, recurso: 'Resultados de laboratorio' }],
}

describe('Bitácora general (mockup 13)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => vi.unstubAllGlobals())

  it('muestra los eventos, avisa de la actividad inusual y filtra al revisarla', async () => {
    const api = simularApi({})
    api.mockImplementation(async (url: string) => {
      const cuerpo = url.includes('usuarioId=1') ? { ...CONSULTA, eventos: [DENEGADO] } : CONSULTA
      return new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
    })
    renderConRutas([{ path: '/auditoria/bitacora', element: <PaginaBitacora /> }], '/auditoria/bitacora')
    const u = userEvent.setup()

    expect(await screen.findByText('Actividad inusual: 3 accesos denegados de Ana Torres en 10 minutos')).toBeInTheDocument()
    expect(screen.getByText(/resultados de laboratorio de 3 pacientes distintos sin permiso/)).toBeInTheDocument()
    const tabla = screen.getByRole('table')
    expect(within(tabla).getByText('Informe IMG-0091')).toBeInTheDocument()
    expect(within(tabla).getByText('Denegado (403)')).toHaveClass('resultado--denegado')
    expect(within(tabla).getByText('RX-PC04 · 10.0.4.21')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Exportar CSV' })).toHaveAttribute('href', expect.stringContaining('/api/auditoria/eventos.csv?desde='))

    await u.click(screen.getByRole('button', { name: 'Revisar eventos' }))

    expect(await screen.findByText('Mostrando solo los accesos denegados de ese usuario.')).toBeInTheDocument()
    expect(api).toHaveBeenLastCalledWith(expect.stringContaining('usuarioId=1&resultado=DENEGADO'), expect.anything())
    expect(screen.queryByText('Informe IMG-0091')).not.toBeInTheDocument()
  })

  it('aplica los filtros de usuario, acción y expediente', async () => {
    const api = simularApi({})
    api.mockImplementation(
      async () => new Response(JSON.stringify(CONSULTA), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    )
    renderConRutas([{ path: '/', element: <PaginaBitacora /> }])
    const u = userEvent.setup()
    await screen.findByRole('table')

    await u.type(screen.getByLabelText('Usuario'), 'ana')
    await u.selectOptions(screen.getByLabelText('Acción'), 'FIRMA')
    await u.type(screen.getByLabelText('Expediente o CURP'), '000482')
    await u.click(screen.getByRole('button', { name: 'Aplicar filtros' }))

    expect(api).toHaveBeenLastCalledWith(expect.stringMatching(/usuario=ana&accion=FIRMA&expediente=000482$/), expect.anything())
  })
})

const HISTORIAL: Historial = {
  paciente: { id: 60, expediente: '000482', nombre: 'María Fernanda Ruiz Salgado', curp: 'RUSM880314MDFZLR05' },
  integra: true,
  eventosVerificados: 120,
  eventos: [
    evento({}),
    evento({
      id: 2,
      fechaHora: '2026-11-26T17:02:14Z',
      tipo: 'NOTA_MODIFICADA',
      accion: 'MODIFICACION',
      accionEtiqueta: 'Modificación',
      usuario: 'Dr. Luis Méndez',
      rol: 'Médico',
      recurso: 'Nota SOAP (borrador)',
      equipo: 'CONS12-PC',
      ip: '10.0.2.15',
      detalle: 'Campo «P · Plan» · nota 12',
      antes: 'Solicitar química sanguínea. Cita de revisión con resultados.',
      despues: 'Solicitar química sanguínea y biometría hemática. Cita de revisión con resultados.',
    }),
    { ...DENEGADO, fechaHora: '2026-11-26T15:47:00Z' },
  ],
}

describe('Historial de un expediente (mockup 14)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('agrupa por día, abre la modificación con antes y después y marca la bitácora íntegra', async () => {
    simularApi({ 'GET /api/auditoria/pacientes/60/historial': { status: 200, cuerpo: HISTORIAL } })
    renderConRutas([{ path: '/auditoria/expediente', element: <PaginaHistorial /> }], '/auditoria/expediente?paciente=60')
    const u = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'María F. Ruiz Salgado · Historial' })).toBeInTheDocument()
    expect(screen.getByText('✓ Bitácora íntegra: sin alteraciones')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '26 de noviembre de 2026' })).toBeInTheDocument()

    const detalle = screen.getByRole('region', { name: 'Detalle del evento' })
    expect(within(detalle).getByRole('heading', { name: 'Modificación de la nota SOAP' })).toBeInTheDocument()
    expect(within(detalle).getByText('Campo «P · Plan»')).toBeInTheDocument()
    expect(within(detalle).getByText('Solicitar química sanguínea. Cita de revisión con resultados.')).toBeInTheDocument()
    expect(within(detalle).getByText('26/11/2026 11:02:14')).toBeInTheDocument()
    expect(within(detalle).getByRole('link', { name: 'Exportar historial del expediente (PDF)' })).toHaveAttribute(
      'href',
      '/api/auditoria/pacientes/60/historial.pdf',
    )

    await u.click(screen.getByRole('button', { name: /Acceso denegado · Resultados/ }))
    expect(within(detalle).getByRole('heading', { name: 'Acceso denegado · Resultados de laboratorio' })).toBeInTheDocument()
    expect(screen.getByText('Ana Torres · Recepción · sin permiso')).toBeInTheDocument()
  })

  it('sin paciente pide buscar el expediente', async () => {
    simularApi({
      'GET /api/auditoria/pacientes?q=000482': { status: 200, cuerpo: [HISTORIAL.paciente] },
      'GET /api/auditoria/pacientes/60/historial': { status: 200, cuerpo: { ...HISTORIAL, integra: false } },
    })
    renderConRutas([{ path: '/auditoria/expediente', element: <PaginaHistorial /> }], '/auditoria/expediente')
    const u = userEvent.setup()

    await u.type(screen.getByLabelText('Expediente, CURP o nombre'), '000482')
    await u.click(screen.getByRole('button', { name: 'Buscar' }))
    await u.click(await screen.findByRole('button', { name: /María Fernanda Ruiz Salgado/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Bitácora alterada')
  })
})
