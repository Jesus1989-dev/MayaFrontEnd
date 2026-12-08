import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { VistaNota } from '../consulta/api'
import { renderConRutas, simularApi } from '../test/utilidades'
import type { Resultados } from './api'
import { PaginaResultados } from './PaginaResultados'

const E119 = { sistema: 'CIE10', codigo: 'E11.9', descripcion: 'Diabetes mellitus no insulinodependiente, sin mención de complicación' } as const

const RESULTADOS: Resultados = {
  paciente: {
    id: 60,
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
    alergias: null,
    fotoArchivoId: null,
  },
  solicitudes: [
    {
      solicitudId: 1,
      citaId: 6,
      solicitadaEn: '2026-11-26T16:50:00Z',
      diagnosticoPresuntivo: E119,
      preguntaClinica: 'Descartar diabetes.',
      estudios: [
        {
          ordenId: 1,
          folio: 'LAB-2026-11-0482',
          tipo: 'LABORATORIO',
          estudio: 'Química sanguínea (6 elementos)',
          estado: 'VALIDADA',
          validado: true,
          validadoPor: 'QFB Sofía Núñez',
          validadoEn: '2026-11-26T18:05:00Z',
          resultados: [
            { codigo: 'GLU', nombre: 'Glucosa', valor: 148, unidad: 'mg/dL', referencia: '70 – 99', estado: 'ALTO' },
            { codigo: 'COL', nombre: 'Colesterol total', valor: 231, unidad: 'mg/dL', referencia: '< 200', estado: 'ALTO' },
            { codigo: 'UREA', nombre: 'Urea', valor: 28, unidad: 'mg/dL', referencia: '15 – 40', estado: 'NORMAL' },
          ],
          interpretacion: 'Glucosa y colesterol total elevados.',
          observaciones: null,
          hallazgos: null,
          conclusion: null,
        },
        {
          ordenId: 2,
          folio: 'LAB-2026-11-0483',
          tipo: 'LABORATORIO',
          estudio: 'Biometría hemática completa',
          estado: 'EN_LABORATORIO',
          validado: false,
          validadoPor: null,
          validadoEn: null,
          resultados: [],
          interpretacion: null,
          observaciones: null,
          hallazgos: null,
          conclusion: null,
        },
        {
          ordenId: 3,
          folio: 'IMG-2026-11-0091',
          tipo: 'IMAGEN',
          estudio: 'Ultrasonido abdominal',
          estado: 'VALIDADA',
          validado: true,
          validadoPor: 'Dr. Raúl Ibarra',
          validadoEn: '2026-11-26T19:00:00Z',
          resultados: [],
          interpretacion: null,
          observaciones: null,
          hallazgos: 'Hígado con aumento difuso de la ecogenicidad.',
          conclusion: 'Esteatosis hepática leve.',
        },
      ],
    },
  ],
}

const NOTA = {
  id: 11,
  citaId: 6,
  pacienteId: 60,
  medicoId: 3,
  medico: 'Dr. Luis Méndez',
  diagnosticoPresuntivo: E119,
  estado: 'FIRMADA',
  adendas: [],
} as unknown as VistaNota

const mostrar = () =>
  renderConRutas([{ path: '/medico/resultados', element: <PaginaResultados /> }], '/medico/resultados?paciente=60')

describe('PaginaResultados (pantalla 10)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('resume los valores fuera de rango, avisa lo que falta y marca los avisos como leídos', async () => {
    const api = simularApi({
      'GET /api/pacientes/60/resultados': { status: 200, cuerpo: RESULTADOS },
      'GET /api/pacientes/60/notas': { status: 200, cuerpo: [NOTA] },
      'POST /api/avisos/leidos': { status: 204 },
    })
    mostrar()
    const u = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'María F. Ruiz Salgado · Resultados' })).toBeInTheDocument()
    const quimica = screen.getByRole('article', { name: 'Química sanguínea (6 elementos)' })
    expect(quimica).toHaveTextContent('Validado y firmado')
    expect(quimica).toHaveTextContent('QFB Sofía Núñez')
    expect(quimica).toHaveTextContent('Glucosa 148 mg/dL ↑ · Colesterol total 231 mg/dL ↑ · 1 valor normal')
    expect(screen.getByRole('article', { name: 'Biometría hemática completa' })).toHaveTextContent('En laboratorio')
    expect(screen.getByText('Falta 1 estudio: biometría hemática completa')).toBeInTheDocument()

    const ultrasonido = screen.getByRole('article', { name: 'Ultrasonido abdominal' })
    expect(ultrasonido).toHaveTextContent('Informe firmado')
    expect(ultrasonido).toHaveTextContent('Dr. Raúl Ibarra')
    expect(ultrasonido).toHaveTextContent('Interpretación: Esteatosis hepática leve.')
    await u.click(within(ultrasonido).getByRole('button', { name: 'Ver informe completo' }))
    expect(within(ultrasonido).getByText('Hallazgos: Hígado con aumento difuso de la ecogenicidad.')).toBeInTheDocument()

    await u.click(within(quimica).getByRole('button', { name: 'Ver resultado completo' }))
    expect(within(quimica).getByText('Interpretación del laboratorio: Glucosa y colesterol total elevados.')).toBeInTheDocument()
    expect(api).toHaveBeenCalledWith('/api/avisos/leidos', expect.objectContaining({ method: 'POST' }))
  })

  it('agrega el diagnóstico provisional a la nota firmada como adenda', async () => {
    const api = simularApi({
      'GET /api/pacientes/60/resultados': { status: 200, cuerpo: RESULTADOS },
      'GET /api/pacientes/60/notas': { status: 200, cuerpo: [NOTA] },
      'POST /api/avisos/leidos': { status: 204 },
      'GET /api/catalogos/cie?sistema=CIE10&q=e11': { status: 200, cuerpo: [E119] },
      'POST /api/notas/11/adendas': { status: 200, cuerpo: NOTA },
    })
    mostrar()
    const u = userEvent.setup()

    await u.type(await screen.findByLabelText('Buscar diagnóstico final'), 'e11')
    await u.click(await screen.findByRole('option', { name: /E11\.9/ }))
    await u.click(screen.getByRole('button', { name: 'Agregar diagnóstico a la nota' }))

    expect(await screen.findByText('Diagnóstico agregado a la nota como adenda.')).toBeInTheDocument()
    const [, init] = api.mock.calls.find(([url]) => url === '/api/notas/11/adendas')!
    expect(JSON.parse(init!.body as string)).toEqual({
      texto: 'Diagnóstico final (provisional): E11.9 · Diabetes mellitus no insulinodependiente, sin mención de complicación.',
    })
  })
})
