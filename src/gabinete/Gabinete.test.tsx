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
    expect(await screen.findByRole('status')).toHaveTextContent('María Fernanda Ruiz Salgado llegó a imagenología (sala US-1).')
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

  it('la recepción solo consulta las salas: ve el estado y el motivo, sin botones', async () => {
    simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: { ...SESION, rol: 'RECEPCION_GABINETE' } },
      'GET /api/gabinete/salas': {
        status: 200,
        cuerpo: [
          { id: 1, clave: 'US-1', modalidad: 'US', modalidadNombre: 'Ultrasonido', equipo: 'Philips EPIQ 7', estado: 'FUERA_DE_SERVICIO', estudiosHoy: 3,
            fija: false, motivo: 'MANTENIMIENTO', observaciones: 'Cambio de transductor', desde: '2026-12-06T15:00:00Z' },
          { id: 2, clave: 'RX-2', modalidad: 'RX', modalidadNombre: 'Rayos X', equipo: 'Rayos X 2', estado: 'DISPONIBLE', estudiosHoy: 1, fija: true },
        ],
      },
    })
    renderConRutas([{ path: '/', element: <PaginaSalas /> }])

    const us1 = await screen.findByRole('row', { name: /US-1/ })
    expect(us1).toHaveTextContent('Fuera de servicio')
    expect(us1).toHaveTextContent('En mantenimiento')
    expect(us1).toHaveTextContent('Cambio de transductor')
    expect(screen.getByRole('row', { name: /RX-2/ })).toHaveTextContent('Fija: nunca queda fuera de servicio')
    expect(screen.queryByRole('button', { name: /fuera de servicio|disponible/i })).not.toBeInTheDocument()
  })

  it('el especialista pone una sala fuera de servicio con su motivo; la fija no se puede', async () => {
    const api = simularApi({
      'GET /api/auth/sesion': { status: 200, cuerpo: { ...SESION, rol: 'ESPECIALISTA_IMAGEN' } },
      'GET /api/gabinete/salas': {
        status: 200,
        cuerpo: [
          { id: 1, clave: 'US-1', modalidad: 'US', modalidadNombre: 'Ultrasonido', equipo: 'Philips EPIQ 7', estado: 'DISPONIBLE', estudiosHoy: 3, fija: false },
          { id: 2, clave: 'RX-2', modalidad: 'RX', modalidadNombre: 'Rayos X', equipo: 'Rayos X 2', estado: 'DISPONIBLE', estudiosHoy: 1, fija: true },
        ],
      },
      'PUT /api/gabinete/salas/1': {
        status: 200,
        cuerpo: { id: 1, clave: 'US-1', modalidad: 'US', modalidadNombre: 'Ultrasonido', equipo: 'Philips EPIQ 7', estado: 'FUERA_DE_SERVICIO', estudiosHoy: 3 },
      },
    })
    renderConRutas([{ path: '/', element: <PaginaSalas /> }])
    const u = userEvent.setup()

    const rx2 = await screen.findByRole('row', { name: /RX-2/ })
    expect(within(rx2).queryByRole('button')).not.toBeInTheDocument()
    expect(rx2).toHaveTextContent('Fija')
    await u.click(within(screen.getByRole('row', { name: /US-1/ })).getByRole('button', { name: 'Poner fuera de servicio' }))
    const panel = screen.getByRole('group', { name: 'Poner US-1 fuera de servicio' })
    await u.click(within(panel).getByRole('button', { name: 'Confirmar' }))
    expect(within(panel).getByText('Elige el motivo.')).toBeInTheDocument()
    await u.selectOptions(within(panel).getByLabelText('Motivo *'), 'OTRO')
    await u.click(within(panel).getByRole('button', { name: 'Confirmar' }))
    expect(within(panel).getByText('Escribe la razón en las observaciones.')).toBeInTheDocument()
    await u.type(within(panel).getByLabelText(/^Observaciones/), 'Se fue la luz')
    await u.click(within(panel).getByRole('button', { name: 'Confirmar' }))

    const [, init] = await vi.waitFor(() => {
      const llamada = api.mock.calls.find(([url]) => url === '/api/gabinete/salas/1')
      if (!llamada) throw new Error('sin llamada')
      return llamada
    })
    expect(cuerpo(init)).toEqual({ estado: 'FUERA_DE_SERVICIO', motivo: 'OTRO', observaciones: 'Se fue la luz' })
  })

  it('un estudio que no ha llegado dice «Programado · no ha llegado» y el buscador filtra la agenda', async () => {
    simularApi({
      'GET /api/gabinete/agenda': {
        status: 200,
        cuerpo: {
          fecha: '2026-12-01',
          modalidades: ['US', 'RX', 'TC'],
          pendientes: 0,
          filas: [
            fila({ ordenId: 1, estado: 'POR_LLEGAR', paciente: 'Daniel Martínez Flores', expediente: '000622' }),
            fila({ ordenId: 2, estado: 'VALIDADA', paciente: 'Rebeca Soto Pérez', expediente: '000219' }),
          ],
        },
      },
    })
    renderConRutas([{ path: '/', element: <PaginaAgendaEspecialista /> }])
    const u = userEvent.setup()

    // Antes decía «Realizado · informado» aunque el paciente ni siquiera había llegado (revisión del 07/12).
    const daniel = await screen.findByRole('row', { name: /Daniel Martínez/ })
    expect(daniel).toHaveTextContent('Programado · no ha llegado')
    expect(within(daniel).queryByRole('button')).not.toBeInTheDocument()

    await u.type(screen.getByLabelText('Buscar por nombre, expediente o folio'), '000622')
    await u.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(screen.getByRole('row', { name: /Daniel Martínez/ })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /Rebeca Soto/ })).not.toBeInTheDocument()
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

    expect(await screen.findByRole('heading', { name: 'Confirmar llegada a imagenología' })).toBeInTheDocument()
    expect(await screen.findByText('Estudios de hoy · 1 pendientes de llegada')).toBeInTheDocument()
    const lucia = screen.getByRole('row', { name: /Lucía Herrera/ })
    expect(lucia).toHaveTextContent('Realizado · por interpretar')
    expect(within(lucia).getByRole('link', { name: 'Interpretar' })).toHaveAttribute('href', '/imagen/estudio?orden=3')

    // Recepción ya la recibió: «Llegó · en espera» con «Confirmar llegada», resaltada (revisión del 07/12).
    const maria = screen.getByRole('row', { name: /María F\. Ruiz Salgado/ })
    expect(maria).toHaveTextContent('US-1')
    expect(maria).toHaveTextContent('Llegó · en espera')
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
    // El panel se abre debajo de la tabla: la pantalla baja hasta él y el cursor queda en el motivo (revisión del 06/12).
    expect(within(equipo).getByLabelText('Motivo')).toHaveFocus()
    await u.selectOptions(within(equipo).getByLabelText('Motivo'), 'Sin insumos (p. ej. no hay placas)')
    const fecha = within(equipo).getByLabelText('Tiempo estimado para reprogramar')
    await u.clear(fecha)
    await u.type(fecha, '2099-12-15')
    await u.click(within(equipo).getByRole('button', { name: 'Validar y firmar evento' }))

    expect(await screen.findByRole('status')).toHaveTextContent('regresó al médico para una nueva solicitud')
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

    await u.type(screen.getByLabelText('Interpretación'), 'Esteatosis hepática leve.')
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
