import { screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import type { ContextoConsulta, VistaNota } from './api'
import { PaginaConsulta } from './PaginaConsulta'

const SIGNOS = 'TA 128/82 · FC 78 · SpO₂ 97 % · Temp 36.6 °C · Peso 74 kg · Talla 1.62 m · IMC 28.2'

const CONTEXTO: ContextoConsulta = {
  cita: { id: 6, hora: '10:30', fecha: '2026-12-01', tipo: 'PRIMERA_VEZ', motivo: 'Consulta de primera vez', estado: 'EN_CONSULTA', medicoId: 3 },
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
    alergias: 'Penicilina',
    fotoArchivoId: null,
  },
  somatometria: SIGNOS,
  nota: null,
}

const E119 = { sistema: 'CIE10', codigo: 'E11.9', descripcion: 'Diabetes mellitus no insulinodependiente, sin mención de complicación' } as const

function nota(cambios: Partial<VistaNota> = {}): VistaNota {
  return {
    id: 11,
    citaId: 6,
    pacienteId: 60,
    medicoId: 3,
    medico: 'Dr. Luis Méndez',
    subjetivo: 'Refiere cansancio y sed excesiva desde hace 3 semanas.',
    objetivo: SIGNOS,
    diagnosticoPresuntivo: E119,
    diagnosticoFinal: null,
    plan: 'Solicitar química sanguínea.',
    notaEvolucion: null,
    estado: 'BORRADOR',
    actualizadaEn: '2026-12-01T16:40:00Z',
    firmadaEn: null,
    adendas: [],
    ...cambios,
  }
}

const ANTERIOR = nota({
  id: 7,
  citaId: 2,
  medico: 'Dra. Elena López',
  diagnosticoPresuntivo: { sistema: 'CIE10', codigo: 'J06.9', descripcion: 'Infección aguda de las vías respiratorias superiores, no especificada' },
  estado: 'FIRMADA',
  firmadaEn: '2026-08-12T16:00:00Z',
})

const BASE = {
  'GET /api/consultas/cita/6': { status: 200, cuerpo: CONTEXTO },
  'GET /api/pacientes/60/notas': { status: 200, cuerpo: [ANTERIOR] },
  'GET /api/catalogos/cie?sistema=CIE10&q=e11': { status: 200, cuerpo: [E119] },
}

function mostrar() {
  return renderConRutas([{ path: '/medico/consulta', element: <PaginaConsulta /> }], '/medico/consulta?cita=6')
}

const area = (etiqueta: RegExp) => screen.getByLabelText(etiqueta)

async function elegirPresuntivo(u: UserEvent) {
  await u.type(screen.getByLabelText('Buscar diagnóstico presuntivo'), 'e11')
  await u.click(await screen.findByRole('option', { name: /E11\.9 · Diabetes mellitus no insulinodependiente/ }))
}

describe('PaginaConsulta (pantalla 07 · nota SOAP)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('muestra la cabecera del paciente y llena el Objetivo con los signos de enfermería', async () => {
    simularApi(BASE)
    mostrar()

    expect(await screen.findByRole('heading', { name: 'María Fernanda Ruiz Salgado' })).toBeInTheDocument()
    expect(screen.getByText('Exp. 000482 · Mujer · 38 años · CURP RUSM880314MDFZLR05')).toBeInTheDocument()
    expect(screen.getByText('Alergia: Penicilina')).toBeInTheDocument()
    expect(screen.getByText('Cita 10:30 · Primera vez')).toBeInTheDocument()
    expect(screen.getByLabelText('Sin foto')).toHaveTextContent('FOTO')
    expect(area(/^O · Objetivo/)).toHaveValue(SIGNOS)
  })

  it('sigue el orden del maquetado: catálogo con diagnóstico presuntivo y después el final', async () => {
    simularApi(BASE)
    mostrar()

    expect(await screen.findByText('A · Diagnóstico (catálogo)')).toBeInTheDocument()
    expect(screen.getByText('Diagnóstico presuntivo CIE-10')).toBeInTheDocument()
    expect(screen.getByText('Diagnóstico presuntivo CIE-11')).toBeInTheDocument()
    expect(screen.getByText('Diagnóstico final CIE-10')).toBeInTheDocument()
    expect(screen.getByText('Diagnóstico final CIE-11')).toBeInTheDocument()
    expect(screen.getByText('A · Diagnóstico final')).toBeInTheDocument()
    // Sin interruptor CIE-10 / CIE-11 (demo del 04/12): se busca en CIE-10 y se asocia el CIE-11.
    expect(screen.queryAllByRole('group', { name: /^Catálogo para/ })).toHaveLength(0)
    // Dos campos por diagnóstico (pedido del 05/12): CIE-10 y CIE-11, en el presuntivo y en el final.
    expect(screen.getByLabelText('Buscar diagnóstico presuntivo')).toBeInTheDocument()
    expect(screen.getByLabelText('Buscar CIE-11 de diagnóstico presuntivo')).toBeInTheDocument()
    expect(screen.getByLabelText('Buscar diagnóstico final')).toBeInTheDocument()
    expect(screen.getByLabelText('Buscar CIE-11 de diagnóstico final')).toBeInTheDocument()
    expect(area(/^Nota médica o de evolución/)).toHaveAttribute('placeholder', 'Se observa…')
  })

  it('no firma sin diagnóstico presuntivo del catálogo', async () => {
    const api = simularApi(BASE)
    mostrar()
    const u = userEvent.setup()

    await u.click(await screen.findByRole('button', { name: 'Firmar nota' }))

    expect(await screen.findByText('Elige un diagnóstico del catálogo antes de firmar la nota.')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalledWith('/api/consultas/cita/6/nota/firmar', expect.anything())
  })

  it('guarda el borrador con el diagnóstico elegido del catálogo', async () => {
    const api = simularApi({ ...BASE, 'PUT /api/consultas/cita/6/nota': { status: 200, cuerpo: nota() } })
    mostrar()
    const u = userEvent.setup()

    await u.type(await screen.findByLabelText(/^S · Subjetivo/), 'Refiere cansancio y sed excesiva desde hace 3 semanas.')
    await elegirPresuntivo(u)
    expect(screen.getByText('E11.9 · Diabetes mellitus no insulinodependiente, sin mención de complicación')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Guardar borrador' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Borrador guardado')
    const [, init] = api.mock.calls.find(([url, i]) => url === '/api/consultas/cita/6/nota' && i?.method === 'PUT')!
    expect(JSON.parse(init!.body as string)).toMatchObject({
      subjetivo: 'Refiere cansancio y sed excesiva desde hace 3 semanas.',
      objetivo: SIGNOS,
      diagnosticoPresuntivo: { sistema: 'CIE10', codigo: 'E11.9' },
      diagnosticoFinal: null,
    })
  })

  it('firmar pide confirmación y después la nota queda de solo lectura con adendas', async () => {
    const api = simularApi({
      ...BASE,
      'POST /api/consultas/cita/6/nota/firmar': {
        status: 200,
        cuerpo: nota({ estado: 'FIRMADA', firmadaEn: '2026-12-01T16:45:00Z' }),
      },
    })
    mostrar()
    const u = userEvent.setup()

    await screen.findByRole('heading', { name: 'María Fernanda Ruiz Salgado' })
    await elegirPresuntivo(u)
    await u.click(screen.getByRole('button', { name: 'Firmar nota' }))
    expect(screen.getByText('Una vez firmada, la nota ya no se puede editar.')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Confirmar firma' }))

    expect(await screen.findByRole('heading', { name: 'Historia clínica · Primera vez (SOAP) · Firmada' })).toBeInTheDocument()
    expect(screen.getByText(/Firmada por Dr\. Luis Méndez/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Guardar borrador' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/^S · Subjetivo/)).not.toBeInTheDocument()
    expect(api).toHaveBeenCalledWith('/api/consultas/cita/6/nota/firmar', expect.objectContaining({ method: 'POST' }))
  })

  it('lista las notas anteriores y permite agregarles una adenda', async () => {
    const api = simularApi({
      ...BASE,
      'POST /api/notas/7/adendas': {
        status: 200,
        cuerpo: { ...ANTERIOR, adendas: [{ texto: 'Persiste tos seca.', autor: 'Dr. Luis Méndez', fecha: '2026-12-01T16:50:00Z' }] },
      },
    })
    mostrar()
    const u = userEvent.setup()

    const anteriores = await screen.findByRole('region', { name: 'Notas anteriores' })
    const tarjeta = await within(anteriores).findByRole('article')
    expect(tarjeta).toHaveTextContent('Dra. Elena López')
    expect(tarjeta).toHaveTextContent('J06.9 · Infección aguda de las vías respiratorias superiores, no especificada')
    expect(tarjeta).toHaveTextContent('Firmada')

    await u.click(within(tarjeta).getByRole('button', { name: 'Agregar adenda' }))
    await u.type(within(tarjeta).getByLabelText('Texto de la adenda'), 'Persiste tos seca.')
    await u.click(within(tarjeta).getByRole('button', { name: 'Guardar adenda' }))

    const [, init] = await vi.waitFor(() => {
      const llamada = api.mock.calls.find(([url]) => url === '/api/notas/7/adendas')
      if (!llamada) throw new Error('sin llamada')
      return llamada
    })
    expect(JSON.parse(init!.body as string)).toEqual({ texto: 'Persiste tos seca.' })
  })

  it('recupera lo que se escribía si la sesión expiró antes de guardar (borrador en este equipo)', async () => {
    localStorage.setItem(
      'maya:borrador:nota-6',
      JSON.stringify({ subjetivo: 'Texto sin guardar', objetivo: SIGNOS, diagnosticoPresuntivo: null, diagnosticoFinal: null, plan: '', notaEvolucion: '' }),
    )
    simularApi(BASE)
    mostrar()

    expect(await screen.findByText(/Recuperamos lo que escribías/)).toBeInTheDocument()
    expect(area(/^S · Subjetivo/)).toHaveValue('Texto sin guardar')
    localStorage.clear()
  })

  it('actualiza las alergias desde la cabecera', async () => {
    const api = simularApi({
      ...BASE,
      'PUT /api/pacientes/60/alergias': { status: 200, cuerpo: { ...CONTEXTO.paciente, alergias: 'Penicilina; sulfas' } },
    })
    mostrar()
    const u = userEvent.setup()

    await u.click(await screen.findByRole('button', { name: /^Editar alergias/ }))
    const campo = screen.getByLabelText('Alergias')
    await u.clear(campo)
    await u.type(campo, 'Penicilina; sulfas')
    await u.click(screen.getByRole('button', { name: 'Guardar alergias' }))

    expect(await screen.findByText('Alergia: Penicilina; sulfas')).toBeInTheDocument()
    expect(api).toHaveBeenCalledWith('/api/pacientes/60/alergias', expect.objectContaining({ method: 'PUT' }))
  })
})
