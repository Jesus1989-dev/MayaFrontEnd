import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderConRutas, simularApi } from '../test/utilidades'
import { AdquisicionSimulada, PASO_ADQUISICION } from './AdquisicionSimulada'
import { seriesDeEjemplo, urlDeEjemplo } from './imagenesEjemplo'
import { PaginaAverias } from './PaginaAverias'

/** Radiólogo (pedido del cliente): adquisición simulada con imágenes de ejemplo y aviso de avería o falta de insumos. */

const IMAGENES_DX = [
  { modalidad: 'DX', serie: 1, descripcion: 'Tórax PA', origen: 'Sintética', ancho: 683, alto: 800, mmPorPixel: 0.5 },
  { modalidad: 'DX', serie: 2, descripcion: 'Tórax lateral', origen: 'Sintética', ancho: 683, alto: 800, mmPorPixel: 0.5 },
]

describe('imágenes de ejemplo', () => {
  it('se piden a la base de datos con la modalidad DICOM, también desde la del backend actual', async () => {
    const api = simularApi({ 'GET /api/v1/imagenes-ejemplo?modalidad=DX': { status: 200, cuerpo: IMAGENES_DX } })
    expect(await seriesDeEjemplo('RX')).toEqual([
      { numero: 1, descripcion: 'Tórax PA', imagenes: 1, mmPorPixel: 0.5 },
      { numero: 2, descripcion: 'Tórax lateral', imagenes: 1, mmPorPixel: 0.5 },
    ])
    expect(api).toHaveBeenCalledTimes(1)
    expect(urlDeEjemplo('TC')(2, 1)).toBe('/api/v1/imagenes-ejemplo/CT/2')
  })
})

describe('adquisición simulada', () => {
  it('las imágenes llegan una a una y al final se puede marcar el estudio como realizado', async () => {
    simularApi({ 'GET /api/v1/imagenes-ejemplo?modalidad=DX': { status: 200, cuerpo: IMAGENES_DX } })
    const alTerminar = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdquisicionSimulada estudio="Radiografía de tórax" modalidad="DX" sala="RX-1" enviando={false}
          alTerminar={alTerminar} alCancelar={() => {}} />
      </QueryClientProvider>,
    )
    const terminar = screen.getByRole('button', { name: 'Terminar · estudio realizado' })
    expect(terminar).toBeDisabled()
    expect(await screen.findByText('Adquiriendo… 0 de 2 imágenes')).toBeInTheDocument()

    // Llegan una a una, cada PASO_ADQUISICION ms.
    expect(await screen.findByText('Adquiriendo… 1 de 2 imágenes', {}, { timeout: PASO_ADQUISICION * 3 })).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Imágenes adquiridas' })).getAllByRole('img')).toHaveLength(1)
    expect(await screen.findByText('Adquisición completa: 2 imágenes.', {}, { timeout: PASO_ADQUISICION * 3 })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Tórax lateral · imagen 1' })).toHaveAttribute('src', '/api/v1/imagenes-ejemplo/DX/2')
    expect(terminar).toBeEnabled()
    terminar.click()
    expect(alTerminar).toHaveBeenCalled()
  })
})

describe('aviso de avería o falta de insumos', () => {
  const SALAS = [
    { id: 1, clave: 'US-1', modalidad: 'US', modalidadNombre: 'Ultrasonido', equipo: 'Ultrasonido 1', estado: 'DISPONIBLE', estudiosHoy: 3, fija: false },
    { id: 2, clave: 'RX-2', modalidad: 'RX', modalidadNombre: 'Rayos X', equipo: 'Rayos X 2', estado: 'DISPONIBLE', estudiosHoy: 1, fija: true },
    { id: 3, clave: 'TC-1', modalidad: 'TC', modalidadNombre: 'Tomografía', equipo: 'Tomografía 1', estado: 'FUERA_DE_SERVICIO', estudiosHoy: 0,
      fija: false, motivo: 'SIN_INSUMOS', observaciones: 'Sin medio de contraste', desde: '2026-12-06T15:00:00Z' },
  ]

  it('pide sala y tipo, pone la sala fuera de servicio con el motivo y lista los avisos activos', async () => {
    const api = simularApi({
      'GET /api/gabinete/salas': { status: 200, cuerpo: SALAS },
      // El backend actual pide el token CSRF antes de escribir.
      'GET /api/auth/csrf': { status: 204, cuerpo: undefined },
      'PUT /api/gabinete/salas/1': { status: 200, cuerpo: { ...SALAS[0], estado: 'FUERA_DE_SERVICIO' } },
    })
    renderConRutas([{ path: '/', element: <PaginaAverias /> }])
    const u = userEvent.setup()

    const activos = await screen.findByRole('region', { name: 'Avisos activos' })
    expect(await within(activos).findByRole('row', { name: /TC-1/ })).toHaveTextContent('Sin insumos')
    expect(within(activos).getByRole('row', { name: /TC-1/ })).toHaveTextContent('Sin medio de contraste')
    // Solo las salas disponibles y no fijas se pueden reportar.
    const sala = screen.getByLabelText('Sala / equipo *')
    expect(within(sala).getAllByRole('option').map((o) => o.textContent)).toEqual(['Elige la sala…', 'US-1 · Ultrasonido 1'])

    await u.click(screen.getByRole('button', { name: 'Enviar aviso' }))
    expect(screen.getByText('Elige la sala o el equipo.')).toBeInTheDocument()
    expect(screen.getByText('Elige si es una avería o falta de insumos.')).toBeInTheDocument()

    await u.selectOptions(sala, '1')
    await u.click(screen.getByRole('radio', { name: /Avería del equipo/ }))
    await u.type(screen.getByLabelText('Detalle'), 'El transductor no da imagen')
    await u.click(screen.getByRole('button', { name: 'Enviar aviso' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Aviso registrado: US-1 quedó fuera de servicio (descompuesto)')
    const [, init] = api.mock.calls.find(([url]) => url === '/api/gabinete/salas/1')!
    expect(JSON.parse(init!.body as string)).toEqual({
      estado: 'FUERA_DE_SERVICIO',
      motivo: 'DESCOMPUESTO',
      observaciones: 'El transductor no da imagen',
    })
  })

  it('un aviso resuelto pone la sala disponible otra vez', async () => {
    const api = simularApi({
      'GET /api/gabinete/salas': { status: 200, cuerpo: SALAS },
      // El backend actual pide el token CSRF antes de escribir.
      'GET /api/auth/csrf': { status: 204, cuerpo: undefined },
      'PUT /api/gabinete/salas/3': { status: 200, cuerpo: { ...SALAS[2], estado: 'DISPONIBLE' } },
    })
    renderConRutas([{ path: '/', element: <PaginaAverias /> }])
    const u = userEvent.setup()

    await u.click(await screen.findByRole('button', { name: 'Resuelto: poner disponible' }))

    expect(await screen.findByRole('status')).toHaveTextContent('TC-1 vuelve a estar disponible.')
    const [, init] = api.mock.calls.find(([url]) => url === '/api/gabinete/salas/3')!
    expect(JSON.parse(init!.body as string)).toEqual({ estado: 'DISPONIBLE' })
  })
})
