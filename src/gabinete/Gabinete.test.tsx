import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import type { FilaGabinete, VistaEstudio } from './api'
import { PaginaAgendaEspecialista } from './PaginaAgendaEspecialista'
import { PaginaEstudioImagen } from './PaginaEstudioImagen'
import { PaginaLlegadasGabinete } from './PaginaLlegadasGabinete'
import { PaginaSalas } from './PaginaSalas'

function fila(cambios: Partial<FilaGabinete>): FilaGabinete {
  return {
    ordenId: 1,
    folio: 'IMG-2026-12-0001',
    hora: '11:20',
    pacienteId: 60,
    paciente: 'María Fernanda Ruiz Salgado',
    expediente: '000482',
    curp: 'RUSM880314MDFZLR05',
    identificador: '12345678903',
    rfc: null,
    estudio: 'Ultrasonido abdominal',
    modalidad: 'US',
    sala: 'US-1',
    estado: 'POR_LLEGAR',
    enSala: false,
    posibleDuplicado: null,
    medico: 'Dr. Luis Méndez',
    prioridad: 'ORDINARIA',
    motivoUrgencia: null,
    asistenciaConfirmada: false,
    ...cambios,
  }
}

const LLEGADAS = {
  fecha: '2026-12-01',
  pendientes: 2,
  filas: [
    fila({}),
    fila({
      ordenId: 2,
      folio: 'IMG-2026-12-0002',
      hora: '11:40',
      paciente: 'José Ramírez Ortiz',
      expediente: '000221',
      estudio: 'Radiografía de tórax PA',
      modalidad: 'RX',
      sala: 'RX-2',
      posibleDuplicado: { folio: 'IMG-2026-11-0070', estudio: 'Radiografía de tórax PA', fecha: '2026-11-20', estado: 'VALIDADA' },
    }),
    fila({ ordenId: 3, hora: '10:50', paciente: 'Lucía Herrera Gómez', estudio: 'Tomografía de cráneo simple', modalidad: 'TC', sala: 'TC-1', estado: 'REALIZADO' }),
  ],
}

const SESION = { usuario: 'raul.ibarra', nombre: 'Dr. Raúl Ibarra', rol: 'ESPECIALISTA_IMAGEN', institucionId: 1, institucion: 'Hospital' }

function estudio(cambios: Partial<VistaEstudio> = {}): VistaEstudio {
  return {
    ordenId: 1,
    folio: 'IMG-2026-11-0091',
    pacienteId: 60,
    paciente: 'María Fernanda Ruiz Salgado',
    expediente: '000482',
    fotoArchivoId: null,
    estudio: 'Ultrasonido abdominal',
    modalidad: 'US',
    sala: 'US-1',
    fecha: '2026-11-26',
    estado: 'REALIZADO',
    medico: 'Dr. Luis Méndez',
    diagnosticoPresuntivo: null,
    preguntaClinica: null,
    informe: null,
    prioridad: 'ORDINARIA',
    motivoUrgencia: null,
    ...cambios,
  }
}

const SERIES = {
  series: [
    { numero: 1, descripcion: 'Longitudinal', imagenes: 40, mmPorPixel: 0.3 },
    { numero: 2, descripcion: 'Transversal', imagenes: 32, mmPorPixel: 0.3 },
    { numero: 3, descripcion: 'Doppler color', imagenes: 24, mmPorPixel: 0.3 },
  ],
}

const cuerpo = (init: RequestInit | undefined) => JSON.parse(init!.body as string)

describe('Gabinete (Módulo 3 · imagenología)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('recepción ve sala y estado y confirma la llegada', async () => {
    const api = simularApi({
      'GET /api/gabinete/llegadas': { status: 200, cuerpo: LLEGADAS },
      'POST /api/gabinete/ordenes/1/llegada': { status: 204 },
    })
    renderConRutas([{ path: '/', element: <PaginaLlegadasGabinete /> }])
    const u = userEvent.setup()

    expect(await screen.findByText('Estudios de hoy · 2 pendientes de llegada')).toBeInTheDocument()
    const maria = screen.getByRole('row', { name: /María Fernanda/ })
    expect(maria).toHaveTextContent('US-1')
    expect(maria).toHaveTextContent('Por llegar')
    expect(screen.getByRole('row', { name: /Lucía Herrera/ })).toHaveTextContent('Realizado · por interpretar')

    await u.click(within(maria).getByRole('button', { name: 'Confirmar llegada' }))
    expect(await screen.findByRole('status')).toHaveTextContent('María Fernanda Ruiz Salgado llegó al gabinete (sala US-1).')
    const [, init] = api.mock.calls.find(([url]) => url === '/api/gabinete/ordenes/1/llegada')!
    expect(cuerpo(init)).toEqual({ aunqueDuplicado: false })
  })

  it('un posible duplicado no se confirma directo: se revisa y se confirma de todos modos', async () => {
    const api = simularApi({
      'GET /api/gabinete/llegadas': { status: 200, cuerpo: LLEGADAS },
      'POST /api/gabinete/ordenes/2/llegada': { status: 204 },
    })
    renderConRutas([{ path: '/', element: <PaginaLlegadasGabinete /> }])
    const u = userEvent.setup()

    const jose = await screen.findByRole('row', { name: /José Ramírez/ })
    expect(jose).toHaveTextContent('Posible duplicado')
    expect(within(jose).getByRole('button', { name: 'Confirmar llegada' })).toBeDisabled()

    await u.click(within(jose).getByRole('button', { name: 'Revisar' }))
    const revision = screen.getByRole('group', { name: 'Revisar posible duplicado de José Ramírez Ortiz' })
    expect(revision).toHaveTextContent('ya tiene Radiografía de tórax PA (IMG-2026-11-0070) del 20/11/2026 · Validada')
    await u.click(within(revision).getByRole('button', { name: 'Confirmar llegada de todos modos' }))

    expect(await screen.findByRole('status')).toHaveTextContent('El duplicado quedó revisado.')
    const [, init] = api.mock.calls.find(([url]) => url === '/api/gabinete/ordenes/2/llegada')!
    expect(cuerpo(init)).toEqual({ aunqueDuplicado: true })
  })

  it('recepción pone una sala fuera de servicio', async () => {
    const api = simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: { ...SESION, rol: 'RECEPCION_GABINETE' } },
      'GET /api/gabinete/salas': {
        status: 200,
        cuerpo: [{ id: 1, clave: 'US-1', modalidad: 'US', modalidadNombre: 'Ultrasonido', equipo: 'Philips EPIQ 7', estado: 'DISPONIBLE', estudiosHoy: 3 }],
      },
      'PUT /api/gabinete/salas/1': {
        status: 200,
        cuerpo: { id: 1, clave: 'US-1', modalidad: 'US', modalidadNombre: 'Ultrasonido', equipo: 'Philips EPIQ 7', estado: 'FUERA_DE_SERVICIO', estudiosHoy: 3 },
      },
    })
    renderConRutas([{ path: '/', element: <PaginaSalas /> }])
    const u = userEvent.setup()

    expect(await screen.findByRole('row', { name: /US-1/ })).toHaveTextContent('Philips EPIQ 7')
    await u.click(await screen.findByRole('switch', { name: 'US-1 disponible' }))

    const [, init] = await vi.waitFor(() => {
      const llamada = api.mock.calls.find(([url]) => url === '/api/gabinete/salas/1')
      if (!llamada) throw new Error('sin llamada')
      return llamada
    })
    expect(cuerpo(init)).toEqual({ estado: 'FUERA_DE_SERVICIO' })
  })

  it('el especialista confirma la llegada a la sala, marca el estudio realizado y lo interpreta', async () => {
    let enSala = false
    const api = simularApi({
      'GET /api/gabinete/agenda': () => ({
        status: 200,
        cuerpo: {
          fecha: '2026-12-01',
          modalidades: ['US', 'RX', 'TC'],
          pendientes: enSala ? 0 : 1,
          filas: [
            fila({ estado: 'EN_GABINETE', enSala }),
            fila({ ordenId: 3, paciente: 'Lucía Herrera Gómez', estado: 'REALIZADO', enSala: true }),
          ],
        },
      }),
      'POST /api/gabinete/ordenes/1/en-sala': () => {
        enSala = true
        return { status: 204 }
      },
      'POST /api/gabinete/ordenes/1/realizado': { status: 204 },
    })
    renderConRutas([{ path: '/', element: <PaginaAgendaEspecialista /> }])
    const u = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'Confirmar llegada a gabinete' })).toBeInTheDocument()
    expect(await screen.findByText('Estudios de hoy · 1 pendientes de llegada')).toBeInTheDocument()
    const lucia = screen.getByRole('row', { name: /Lucía Herrera/ })
    expect(lucia).toHaveTextContent('Realizado · por interpretar')
    expect(within(lucia).getByRole('link', { name: 'Interpretar' })).toHaveAttribute('href', '/imagen/estudio?orden=3')

    // Como el mockup: "Por llegar" con "Confirmar llegada", resaltada.
    const maria = screen.getByRole('row', { name: /María F\. Ruiz Salgado/ })
    expect(maria).toHaveTextContent('US-1')
    expect(maria).toHaveTextContent('Por llegar')
    expect(maria).toHaveClass('fila--destacada')
    await u.click(within(maria).getByRole('button', { name: 'Confirmar llegada' }))
    expect(await screen.findByRole('status')).toHaveTextContent('María Fernanda Ruiz Salgado entró a la sala US-1.')

    const enLaSala = await screen.findByRole('row', { name: /María F\. Ruiz Salgado.*En sala/ })
    await u.click(within(enLaSala).getByRole('button', { name: 'Estudio realizado' }))
    expect(api).toHaveBeenCalledWith('/api/gabinete/ordenes/1/realizado', expect.objectContaining({ method: 'POST' }))
  })

  it('el especialista registra que no procede (sin insumos) y ve el motivo de la urgencia', async () => {
    let registrado = false
    const api = simularApi({
      'GET /api/gabinete/agenda': () => ({
        status: 200,
        cuerpo: {
          fecha: '2026-12-01',
          modalidades: ['US', 'RX', 'TC'],
          pendientes: registrado ? 0 : 1,
          filas: registrado
            ? []
            : [fila({ estado: 'EN_GABINETE', prioridad: 'URGENTE', motivoUrgencia: 'Dolor abdominal agudo, descartar apendicitis' })],
        },
      }),
      'POST /api/gabinete/ordenes/1/no-procede': () => {
        registrado = true
        return { status: 204 }
      },
    })
    renderConRutas([{ path: '/', element: <PaginaAgendaEspecialista /> }])
    const u = userEvent.setup()

    const maria = await screen.findByRole('row', { name: /María F. Ruiz Salgado/ })
    expect(maria).toHaveTextContent('Urgente')
    expect(maria).toHaveTextContent('Motivo: Dolor abdominal agudo, descartar apendicitis')
    await u.click(within(maria).getByRole('button', { name: 'No procede estudio · María Fernanda Ruiz Salgado' }))

    const panel = screen.getByRole('region', { name: 'No procede estudio' })
    const equipo = within(panel).getByRole('region', { name: 'Equipo médico' })
    await u.selectOptions(within(equipo).getByLabelText('Motivo'), 'Sin insumos (p. ej. no hay placas)')
    const fecha = within(equipo).getByLabelText('Tiempo estimado para reprogramar')
    await u.clear(fecha)
    await u.type(fecha, '2099-12-15')
    await u.click(within(equipo).getByRole('button', { name: 'Validar y firmar evento' }))

    expect(await screen.findByRole('status')).toHaveTextContent('la orden quedó "Por programar"')
    expect(screen.queryByRole('region', { name: 'No procede estudio' })).not.toBeInTheDocument()
    const [, init] = api.mock.calls.find(([url]) => url === '/api/gabinete/ordenes/1/no-procede')!
    expect(JSON.parse(init!.body as string)).toEqual({ causa: 'EQUIPO', motivo: 'Sin insumos (p. ej. no hay placas)', fecha: '2099-12-15' })
  })

  it('el visor muestra las series; el informe no tiene borrador, se conserva en el navegador y se firma', async () => {
    localStorage.clear()
    let firmado = false
    const api = simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: SESION },
      'GET /api/gabinete/estudios/1': () => ({
        status: 200,
        cuerpo: estudio(
          firmado
            ? {
                estado: 'VALIDADA',
                informe: {
                  hallazgos: 'Hígado con aumento de ecogenicidad.',
                  conclusion: 'Esteatosis hepática leve.',
                  estado: 'FIRMADO',
                  especialista: 'Dr. Raúl Ibarra',
                  actualizadoEn: '2026-12-01T18:00:00Z',
                  firmadoEn: '2026-12-01T18:00:00Z',
                },
              }
            : {},
        ),
      }),
      'GET /api/gabinete/estudios/1/series': { status: 200, cuerpo: SERIES },
      'POST /api/gabinete/estudios/1/informe/firmar': () => {
        firmado = true
        return {
          status: 200,
          cuerpo: {
            hallazgos: 'Hígado con aumento de ecogenicidad.',
            conclusion: 'Esteatosis hepática leve.',
            estado: 'FIRMADO',
            especialista: 'Dr. Raúl Ibarra',
            actualizadoEn: '2026-12-01T18:00:00Z',
            firmadoEn: '2026-12-01T18:00:00Z',
          },
        }
      },
    })
    renderConRutas([{ path: '/imagen/estudio', element: <PaginaEstudioImagen /> }], '/imagen/estudio?orden=1')
    const u = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'María Fernanda Ruiz Salgado · Ultrasonido abdominal' })).toBeInTheDocument()
    expect(screen.getByText(/Exp\. 000482 · Orden IMG-2026-11-0091 · Solicita Dr\. Luis Méndez/)).toBeInTheDocument()
    expect(await screen.findByText('Serie 1 de 3 · Imagen 12 de 40')).toBeInTheDocument()
    expect(screen.getByText('MARÍA FERNANDA RUIZ SALGADO · US · 26/11/2026')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Brillo/contraste' })).toHaveAttribute('aria-pressed', 'true')

    await u.click(screen.getByRole('button', { name: /Serie 2: Transversal/ }))
    expect(screen.getByText('Serie 2 de 3 · Imagen 12 de 32')).toBeInTheDocument()
    screen.getByRole('img', { name: /serie 2, imagen 12/ }).focus()
    await u.keyboard('{ArrowDown}')
    expect(screen.getByText('Serie 2 de 3 · Imagen 13 de 32')).toBeInTheDocument()

    // Mockup 05 del módulo 3: ya no hay "Guardar borrador"; lo escrito queda en este navegador hasta firmar.
    expect(screen.queryByRole('button', { name: 'Guardar borrador' })).not.toBeInTheDocument()
    await u.type(screen.getByLabelText('Hallazgos'), 'Hígado con aumento de ecogenicidad.')
    expect(localStorage.getItem('maya:borrador:informe-imagen-1')).toContain('Hígado con aumento de ecogenicidad.')

    await u.type(screen.getByLabelText('Conclusión'), 'Esteatosis hepática leve.')
    await u.click(screen.getByRole('button', { name: 'Firmar informe' }))
    expect(await screen.findByText(/Firmado por Dr\. Raúl Ibarra/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Firmar informe' })).not.toBeInTheDocument()
    expect(cuerpo(api.mock.calls.find(([url]) => url === '/api/gabinete/estudios/1/informe/firmar')![1])).toEqual({
      hallazgos: 'Hígado con aumento de ecogenicidad.',
      conclusion: 'Esteatosis hepática leve.',
    })
    expect(localStorage.getItem('maya:borrador:informe-imagen-1')).toBeNull()
  })

  it('sin conexión con el PACS avisa, no deja firmar y al reintentar carga las imágenes', async () => {
    let intentos = 0
    simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: SESION },
      'GET /api/gabinete/estudios/1': { status: 200, cuerpo: estudio({ modalidad: 'RX', estudio: 'Radiografía de tórax PA' }) },
      'GET /api/gabinete/estudios/1/series': () =>
        ++intentos === 1
          ? { status: 503, cuerpo: { codigo: 'SERVICIO_EXTERNO', detail: 'No se pudo conectar con el PACS.' } }
          : { status: 200, cuerpo: { series: [{ numero: 1, descripcion: 'Posteroanterior (PA)', imagenes: 1, mmPorPixel: 0.7 }] } },
    })
    renderConRutas([{ path: '/imagen/estudio', element: <PaginaEstudioImagen /> }], '/imagen/estudio?orden=1')
    const u = userEvent.setup()

    expect(await screen.findByText('Estado alterno: No se pudo conectar con el PACS')).toBeInTheDocument()
    expect(screen.getByText('Imágenes no disponibles: no se pudo conectar con el PACS.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Firmar informe' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Guardar borrador' })).not.toBeInTheDocument()
    expect(screen.queryByText(/guardar como borrador/)).not.toBeInTheDocument()

    await u.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Serie 1 de 1 · Imagen 1 de 1')).toBeInTheDocument()
    expect(screen.queryByText('Estado alterno: No se pudo conectar con el PACS')).not.toBeInTheDocument()
  })
})
