import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import { PaginaConfiguracionLaboratorio } from './PaginaConfiguracionLaboratorio'

/** Administración · Configuración de laboratorio (pedido de Angie, 07/12): 10 por horario, cada 15 o 20 minutos. */
describe('PaginaConfiguracionLaboratorio', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => vi.unstubAllGlobals())

  it('muestra la configuración y guarda los horarios cada 15 minutos', async () => {
    const api = simularApi({
      'GET /api/v1/laboratorio/configuracion': { status: 200, cuerpo: { pacientesPorHorario: 10, minutosEntreHorarios: 20 } },
      'GET /api/auth/csrf': { status: 204, cuerpo: undefined },
      'PUT /api/v1/laboratorio/configuracion': { status: 200, cuerpo: { pacientesPorHorario: 10, minutosEntreHorarios: 15 } },
    })
    renderConRutas([{ path: '/', element: <PaginaConfiguracionLaboratorio /> }])
    const u = userEvent.setup()

    expect(await screen.findByLabelText('Pacientes por horario')).toHaveValue(10)
    const minutos = screen.getByLabelText('Horarios cada')
    expect(minutos).toHaveValue('20')
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['15 minutos', '20 minutos'])

    await u.selectOptions(minutos, '15')
    expect(screen.getByText(/07:00, 07:15, 07:30/)).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Configuración guardada.')
    const [, init] = api.mock.calls.find(([url, i]) => url === '/api/v1/laboratorio/configuracion' && i?.method === 'PUT')!
    expect(JSON.parse(init!.body as string)).toEqual({ pacientesPorHorario: 10, minutosEntreHorarios: 15 })
  })

  it('no deja guardar un cupo fuera de 1 a 100', async () => {
    simularApi({
      'GET /api/v1/laboratorio/configuracion': { status: 200, cuerpo: { pacientesPorHorario: 10, minutosEntreHorarios: 20 } },
    })
    renderConRutas([{ path: '/', element: <PaginaConfiguracionLaboratorio /> }])
    const u = userEvent.setup()

    const pacientes = await screen.findByLabelText('Pacientes por horario')
    await u.clear(pacientes)
    await u.type(pacientes, '150')
    expect(screen.getByText('Escribe un número de 1 a 100.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  })
})
