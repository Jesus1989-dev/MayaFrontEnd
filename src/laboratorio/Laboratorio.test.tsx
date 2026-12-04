import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import type { Llegadas, VistaMuestra } from './api'
import { PaginaAgendaLab } from './PaginaAgendaLab'
import { PaginaLlegadasLab } from './PaginaLlegadasLab'
import { PaginaMuestra } from './PaginaMuestra'

const LLEGADAS: Llegadas = {
  fecha: '2026-11-30',
  pendientes: 1,
  filas: [
    {
      clave: '1-POR_LLEGAR',
      hora: '10:40',
      pacienteId: 60,
      paciente: 'María Fernanda Ruiz Salgado',
      expediente: '000482',
      curp: 'RUSM880314MDFZLR05',
      identificador: '12345678903',
      rfc: null,
      estudios: ['Química sanguínea (6 elementos)', 'Biometría hemática completa'],
      medico: 'Dr. Luis Méndez',
      estado: 'POR_LLEGAR',
      prioridad: 'ORDINARIA',
      ordenes: [1, 2],
      motivoUrgencia: null,
      asistenciaConfirmada: false,
    },
    {
      clave: '2-EN_LABORATORIO',
      hora: '10:15',
      pacienteId: 61,
      paciente: 'Lucía Herrera Gómez',
      expediente: '000317',
      curp: 'HEGL920505MDFRMC02',
      identificador: '31876543211',
      rfc: null,
      estudios: ['Perfil de lípidos'],
      medico: 'Dra. Elena López',
      estado: 'EN_LABORATORIO',
      prioridad: 'ORDINARIA',
      ordenes: [3],
      motivoUrgencia: null,
      asistenciaConfirmada: false,
    },
  ],
}

function muestra(cambios: Partial<VistaMuestra> = {}): VistaMuestra {
  return {
    id: 9,
    folio: 'LAB-2026-11-0482-01',
    ordenId: 1,
    pacienteId: 60,
    paciente: 'María Fernanda Ruiz Salgado',
    expediente: '000482',
    estudio: 'Química sanguínea (6 elementos)',
    estado: 'EN_PROCESO',
    prioridad: 'ORDINARIA',
    diagnosticoPresuntivo: null,
    preguntaClinica: null,
    creadaEn: '2026-11-30T16:40:00Z',
    tomadaEn: '2026-11-30T16:48:00Z',
    enProcesoEn: '2026-11-30T16:50:00Z',
    validadaEn: null,
    validadaPor: null,
    sinReactivos: false,
    analizadorSinRespuesta: false,
    repeticiones: 0,
    resultados: [
      { codigo: 'GLU', nombre: 'Glucosa', valor: 148, unidad: 'mg/dL', referencia: '70 – 99', estado: 'ALTO' },
      { codigo: 'UREA', nombre: 'Urea', valor: 28, unidad: 'mg/dL', referencia: '15 – 40', estado: 'NORMAL' },
    ],
    interpretacion: null,
    observaciones: null,
    fotoArchivoId: null,
    otras: [],
    motivoUrgencia: null,
    ...cambios,
  }
}

const mostrarMuestra = () =>
  renderConRutas([{ path: '/laboratorio/muestra', element: <PaginaMuestra /> }], '/laboratorio/muestra?id=9')

describe('Laboratorio', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('recepción confirma la llegada de todas las órdenes del paciente', async () => {
    const api = simularApi({
      'GET /api/laboratorio/llegadas': { status: 200, cuerpo: LLEGADAS },
      'POST /api/laboratorio/llegadas/confirmar': { status: 204 },
    })
    renderConRutas([{ path: '/', element: <PaginaLlegadasLab /> }])
    const u = userEvent.setup()

    expect(await screen.findByText('Órdenes de hoy · 1 pendientes de llegada')).toBeInTheDocument()
    const fila = screen.getByRole('row', { name: /María F. Ruiz Salgado/ })
    expect(fila).toHaveTextContent('Química sanguínea (6 elementos), Biometría hemática completa')
    expect(fila).toHaveTextContent('Por llegar')
    expect(screen.getByRole('row', { name: /Lucía Herrera/ })).toHaveTextContent('Llegó · en toma')

    // Como el mockup: nombre abreviado, médico corto y la siguiente por llegar resaltada con el botón principal.
    expect(fila).toHaveTextContent('Dr. Méndez')
    expect(fila).toHaveClass('fila--destacada')
    expect(within(fila).getByRole('button', { name: 'Confirmar llegada' })).toHaveClass('boton--primario')
    expect(within(fila).getByRole('button', { name: 'No se presentó' })).toHaveClass('enlace')

    await u.click(within(fila).getByRole('button', { name: 'Confirmar llegada' }))
    expect(await screen.findByRole('status')).toHaveTextContent('María Fernanda Ruiz Salgado pasó a toma de muestra.')
    const [, init] = api.mock.calls.find(([url]) => url === '/api/laboratorio/llegadas/confirmar')!
    expect(JSON.parse(init!.body as string)).toEqual({ ordenes: [1, 2] })
  })

  it('el laboratorista confirma que el paciente llegó al cubículo de toma', async () => {
    const api = simularApi({
      'GET /api/laboratorio/agenda': {
        status: 200,
        cuerpo: {
          fecha: '2026-12-01',
          pendientes: 1,
          filas: [
            {
              clave: '1',
              hora: '11:20',
              pacienteId: 60,
              paciente: 'María Fernanda Ruiz Salgado',
              expediente: '000482',
              estudios: ['Química sanguínea (6 elementos)'],
              cubiculo: null,
              estado: 'POR_LLEGAR',
              muestras: [9],
            },
            {
              clave: '2',
              hora: '10:50',
              pacienteId: 61,
              paciente: 'Lucía Herrera Gómez',
              expediente: '000317',
              estudios: ['Química sanguínea (6 elementos)'],
              cubiculo: 'Lab-1',
              estado: 'REALIZADO',
              muestras: [10],
            },
          ],
        },
      },
      'POST /api/laboratorio/agenda/llegada': { status: 204 },
    })
    renderConRutas([{ path: '/', element: <PaginaAgendaLab /> }])
    const u = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'Confirmar llegada a laboratorio' })).toBeInTheDocument()
    expect(await screen.findByText('Estudios de hoy · 1 pendientes de llegada')).toBeInTheDocument()
    const lucia = screen.getByRole('row', { name: /Lucía Herrera/ })
    expect(lucia).toHaveTextContent('Lab-1')
    expect(lucia).toHaveTextContent('Realizado')

    const maria = screen.getByRole('row', { name: /María F\. Ruiz Salgado/ })
    expect(maria).toHaveTextContent('Química sanguínea')
    expect(maria).toHaveTextContent('Por llegar')
    await u.click(within(maria).getByRole('button', { name: 'Confirmar llegada' }))

    expect(await screen.findByRole('status')).toHaveTextContent('María Fernanda Ruiz Salgado pasó al cubículo de toma.')
    const [, init] = api.mock.calls.find(([url]) => url === '/api/laboratorio/agenda/llegada')!
    expect(JSON.parse(init!.body as string)).toEqual({ muestras: [9] })
  })

  it('recepción filtra por CURP', async () => {
    simularApi({ 'GET /api/laboratorio/llegadas': { status: 200, cuerpo: LLEGADAS } })
    renderConRutas([{ path: '/', element: <PaginaLlegadasLab /> }])
    const u = userEvent.setup()

    await screen.findByRole('row', { name: /María F. Ruiz Salgado/ })
    await u.type(screen.getByLabelText('Buscar por identificador único o CURP o RFC o nombre'), 'HEGL920505MDFRMC02')
    await u.click(screen.getByRole('button', { name: 'Buscar' }))

    expect(screen.queryByRole('row', { name: /María F. Ruiz Salgado/ })).not.toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Lucía Herrera/ })).toBeInTheDocument()
  })

  it('muestra los resultados fuera de rango y valida con la interpretación', async () => {
    const api = simularApi({
      'GET /api/laboratorio/muestras/9': { status: 200, cuerpo: muestra() },
      'POST /api/laboratorio/muestras/9/validar': {
        status: 200,
        cuerpo: muestra({ estado: 'VALIDADA', validadaEn: '2026-11-30T18:05:00Z', validadaPor: 'QFB Sofía Núñez', interpretacion: 'Glucosa elevada.' }),
      },
    })
    mostrarMuestra()
    const u = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'María F. Ruiz Salgado · Química sanguínea' })).toBeInTheDocument()
    expect(screen.getByText(/Muestra LAB-2026-11-0482-01/)).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Glucosa/ })).toHaveTextContent('148 ↑')
    expect(screen.getByRole('row', { name: /Glucosa/ })).toHaveTextContent('Fuera de rango')
    expect(screen.getByRole('row', { name: /Urea/ })).toHaveTextContent('Normal')

    await u.type(screen.getByLabelText('Interpretación del laboratorio'), 'Glucosa elevada.')
    await u.click(screen.getByRole('button', { name: 'Validar y firmar química sanguínea' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Validada y firmada por QFB Sofía Núñez')
    const [, init] = api.mock.calls.find(([url]) => url === '/api/laboratorio/muestras/9/validar')!
    expect(JSON.parse(init!.body as string)).toEqual({ interpretacion: 'Glucosa elevada.' })
  })

  it('avisa que el analizador no responde y reintenta', async () => {
    const api = simularApi({
      'GET /api/laboratorio/muestras/9': { status: 200, cuerpo: muestra({ resultados: [], analizadorSinRespuesta: true }) },
      'POST /api/laboratorio/muestras/9/reintentar': { status: 200, cuerpo: muestra() },
    })
    mostrarMuestra()
    const u = userEvent.setup()

    expect(await screen.findByText('Química sanguínea (6 elementos): el analizador no responde')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Reintentar conexión' }))

    expect(await screen.findByRole('row', { name: /Glucosa/ })).toBeInTheDocument()
    expect(api).toHaveBeenCalledWith('/api/laboratorio/muestras/9/reintentar', expect.objectContaining({ method: 'POST' }))
  })

  it('avisa que la biometría del mismo paciente no responde y la reintenta desde la química', async () => {
    let reintentada = false
    const api = simularApi({
      'GET /api/laboratorio/muestras/9': () => ({
        status: 200,
        cuerpo: muestra({
          otras: reintentada ? [] : [{ id: 10, estudio: 'Biometría hemática completa', analizadorSinRespuesta: true, sinReactivos: false }],
        }),
      }),
      'POST /api/laboratorio/muestras/10/reintentar': () => {
        reintentada = true
        return { status: 200, cuerpo: muestra({ id: 10 }) }
      },
    })
    mostrarMuestra()
    const u = userEvent.setup()

    expect(await screen.findByText('Biometría hemática completa: el analizador no responde')).toBeInTheDocument()
    expect(screen.getByText(/Los resultados de química sanguínea ya llegaron\. Los de biometría hemática completa/)).toBeInTheDocument()
    expect(screen.getByLabelText('Sin foto')).toHaveTextContent('FOTO')

    await u.click(screen.getByRole('button', { name: 'Reintentar conexión' }))
    await vi.waitFor(() => expect(screen.queryByText(/el analizador no responde/)).not.toBeInTheDocument())
    expect(api).toHaveBeenCalledWith('/api/laboratorio/muestras/10/reintentar', expect.objectContaining({ method: 'POST' }))
  })

  it('sin reactivos no procede: registra el motivo y el tiempo estimado, y firma el evento (no reprograma)', async () => {
    let registrada = false
    const api = simularApi({
      // Al registrar que no procede, el servidor descarta la muestra.
      'GET /api/laboratorio/muestras/9': () =>
        registrada
          ? { status: 404, cuerpo: { codigo: 'NO_ENCONTRADO', detail: 'La muestra no existe.' } }
          : { status: 200, cuerpo: muestra({ estado: 'PENDIENTE', tomadaEn: null, enProcesoEn: null, resultados: [], sinReactivos: true }) },
      'POST /api/laboratorio/muestras/9/no-procede': () => {
        registrada = true
        return { status: 204 }
      },
    })
    mostrarMuestra()
    const u = userEvent.setup()

    expect(await screen.findByText('NO HAY REACTIVOS EN EXISTENCIA')).toBeInTheDocument()
    expect(screen.getByText('Procede estudio')).toBeInTheDocument()
    expect(screen.getByText('No procede estudio')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuar estudio' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Reprogramar estudios' })).not.toBeInTheDocument()
    const equipo = screen.getByRole('region', { name: 'Equipo médico' })
    expect(within(equipo).getByLabelText('Motivo')).toHaveValue('No hay reactivos en existencia')

    const fecha = within(equipo).getByLabelText('Tiempo estimado para reprogramar')
    await u.clear(fecha)
    await u.type(fecha, '2099-12-15')
    await u.click(within(equipo).getByRole('button', { name: 'Validar y firmar evento' }))

    expect(await screen.findByRole('status')).toHaveTextContent('El médico recibió el aviso para decidir y la orden quedó "Por programar"')
    const [, init] = api.mock.calls.find(([url]) => url === '/api/laboratorio/muestras/9/no-procede')!
    expect(JSON.parse(init!.body as string)).toEqual({ causa: 'EQUIPO', motivo: 'No hay reactivos en existencia', fecha: '2099-12-15' })
  })

  it('procede el estudio: continuar pasa a la toma', async () => {
    const api = simularApi({
      'GET /api/laboratorio/muestras/9': { status: 200, cuerpo: muestra({ estado: 'PENDIENTE', tomadaEn: null, enProcesoEn: null, resultados: [] }) },
      'POST /api/laboratorio/muestras/9/toma': { status: 200, cuerpo: muestra({ estado: 'TOMADA', enProcesoEn: null, resultados: [] }) },
    })
    mostrarMuestra()
    const u = userEvent.setup()

    await u.click(await screen.findByRole('button', { name: 'Continuar estudio' }))
    expect(await screen.findByRole('button', { name: 'Procesar en el analizador' })).toBeInTheDocument()
    expect(api).toHaveBeenCalledWith('/api/laboratorio/muestras/9/toma', expect.objectContaining({ method: 'POST' }))
  })

  it('no procede por el paciente: pide el motivo, "Otro" exige observaciones y firma el evento', async () => {
    const api = simularApi({
      'GET /api/laboratorio/muestras/9': { status: 200, cuerpo: muestra({ estado: 'PENDIENTE', tomadaEn: null, enProcesoEn: null, resultados: [] }) },
      'POST /api/laboratorio/muestras/9/no-procede': { status: 204 },
    })
    mostrarMuestra()
    const u = userEvent.setup()

    const paciente = await screen.findByRole('region', { name: 'Paciente' })
    await u.click(within(paciente).getByRole('button', { name: 'Validar y firmar evento' }))
    expect(within(paciente).getByText('Elige el motivo.')).toBeInTheDocument()
    await u.selectOptions(within(paciente).getByLabelText('Motivo'), 'Otro')
    await u.click(within(paciente).getByRole('button', { name: 'Validar y firmar evento' }))
    expect(within(paciente).getByText('Con "Otro", describe lo que pasó.')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalledWith('/api/laboratorio/muestras/9/no-procede', expect.anything())

    await u.selectOptions(within(paciente).getByLabelText('Motivo'), 'No cumplió indicaciones (ayuno o preparación)')
    await u.type(within(paciente).getByLabelText('Observaciones'), 'Llegó con gripa')
    await u.click(within(paciente).getByRole('button', { name: 'Validar y firmar evento' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Evento firmado: el estudio no procede.')
    const [, init] = api.mock.calls.find(([url]) => url === '/api/laboratorio/muestras/9/no-procede')!
    expect(JSON.parse(init!.body as string)).toEqual({
      causa: 'PACIENTE',
      motivo: 'No cumplió indicaciones (ayuno o preparación)',
      observaciones: 'Llegó con gripa',
    })
  })

  it('ya no ofrece "Repetir muestra" y una muestra urgente muestra el motivo del médico', async () => {
    simularApi({
      'GET /api/laboratorio/muestras/9': {
        status: 200,
        cuerpo: muestra({ estado: 'TOMADA', enProcesoEn: null, resultados: [], prioridad: 'URGENTE', motivoUrgencia: 'Descartar apendicitis.' }),
      },
    })
    mostrarMuestra()

    expect(await screen.findByRole('button', { name: 'Procesar en el analizador' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Repetir muestra' })).not.toBeInTheDocument()
    expect(screen.getByRole('note', { name: 'Motivo de la urgencia' })).toHaveTextContent('Descartar apendicitis.')
  })
})
