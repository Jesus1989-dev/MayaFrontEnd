import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import type { VistaPortal } from './api'
import { PaginaVisibilidad } from './PaginaVisibilidad'

const VISTA: VistaPortal = {
  portalActivo: true,
  institucion: 'Hospital General MAYA',
  items: [
    { tipo: 'ESTUDIO', id: 1, titulo: 'Química sanguínea (6 elementos)', fecha: '2026-11-26T16:50:00Z', validado: true, visible: true },
    { tipo: 'ESTUDIO', id: 2, titulo: 'Biometría hemática completa', fecha: '2026-11-26T16:50:00Z', validado: false, visible: false },
    { tipo: 'NOTA', id: 11, titulo: 'Nota de consulta SOAP', fecha: '2026-11-26T17:00:00Z', validado: true, visible: false },
  ],
}

const mostrar = () => renderConRutas([{ path: '/medico/portal', element: <PaginaVisibilidad /> }], '/medico/portal?paciente=60')
const interruptor = (nombre: string) => screen.getByRole('switch', { name: `Mostrar ${nombre} en el portal` })

describe('PaginaVisibilidad (pantalla 11)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('no deja mostrar un estudio sin validar', async () => {
    simularApi({ 'GET /api/pacientes/60/portal': { status: 200, cuerpo: VISTA } })
    mostrar()
    const u = userEvent.setup()

    expect(await screen.findByText('Portal del paciente en Hospital General MAYA')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Portal del paciente activo' })).toBeDisabled()
    expect(screen.getByText('Biometría hemática completa · 26/11/2026 (pendiente de validar)')).toBeInTheDocument()

    await u.click(interruptor('Biometría hemática completa'))

    expect(screen.getByText('No se puede mostrar biometría hemática completa')).toBeInTheDocument()
    expect(interruptor('Biometría hemática completa')).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled()
  })

  it('guarda solo lo que cambió', async () => {
    const api = simularApi({
      'GET /api/pacientes/60/portal': { status: 200, cuerpo: VISTA },
      'PUT /api/pacientes/60/portal': {
        status: 200,
        cuerpo: { ...VISTA, items: VISTA.items.map((i) => (i.tipo === 'NOTA' ? { ...i, visible: true } : i)) },
      },
    })
    mostrar()
    const u = userEvent.setup()

    await u.click(await screen.findByRole('switch', { name: 'Mostrar Nota de consulta SOAP en el portal' }))
    expect(screen.getAllByText('Visible para el paciente · se puede descargar en PDF')).toHaveLength(2)
    await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Cambios guardados.')
    const [, init] = api.mock.calls.find(([url, i]) => url === '/api/pacientes/60/portal' && i?.method === 'PUT')!
    expect(JSON.parse(init!.body as string)).toEqual({ items: [{ tipo: 'NOTA', id: 11, visible: true }] })
  })
})
