import { screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContextoConsulta } from '../consulta/api'
import { renderConRutas, simularApi } from '../test/utilidades'
import type { Opciones, VistaSolicitud } from './api'
import { PaginaSolicitud } from './PaginaSolicitud'

const E119 = { sistema: 'CIE10', codigo: 'E11.9', descripcion: 'Diabetes mellitus no insulinodependiente, sin mención de complicación' } as const

const CONTEXTO: ContextoConsulta = {
  cita: { id: 6, hora: '10:30', fecha: '2026-12-01', tipo: 'PRIMERA_VEZ', motivo: 'Consulta', estado: 'EN_CONSULTA', medicoId: 3 },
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
  somatometria: null,
  nota: null,
}

const OPCIONES: Opciones = {
  estudios: [
    { id: 1, tipo: 'LABORATORIO', codigo: 'QS6', nombre: 'Química sanguínea (6 elementos)', ayunoHoras: 8 },
    { id: 2, tipo: 'LABORATORIO', codigo: 'BHC', nombre: 'Biometría hemática completa', ayunoHoras: null },
    { id: 3, tipo: 'LABORATORIO', codigo: 'HBA1C', nombre: 'Hemoglobina glucosilada', ayunoHoras: null },
    { id: 8, tipo: 'IMAGEN', codigo: 'USABD', nombre: 'Ultrasonido abdominal', ayunoHoras: 6 },
  ],
  recientes: [],
  enviadas: [],
}

const ENVIADA: VistaSolicitud = {
  id: 1,
  diagnosticoPresuntivo: E119,
  preguntaClinica: 'Descartar diabetes y dislipidemia.',
  prioridad: 'ORDINARIA',
  creadaEn: '2026-12-01T16:50:00Z',
  ayunoHoras: 8,
  ordenes: [
    { folio: 'LAB-2026-12-0482', tipo: 'LABORATORIO', estudio: 'Química sanguínea (6 elementos)', estado: 'POR_LLEGAR' },
    { folio: 'LAB-2026-12-0483', tipo: 'LABORATORIO', estudio: 'Biometría hemática completa', estado: 'POR_LLEGAR' },
    { folio: 'IMG-2026-12-0091', tipo: 'IMAGEN', estudio: 'Ultrasonido abdominal', estado: 'POR_LLEGAR' },
  ],
}

function base(opciones: Opciones = OPCIONES, contexto: ContextoConsulta = CONTEXTO) {
  return {
    'GET /api/consultas/cita/6': { status: 200, cuerpo: contexto },
    'GET /api/consultas/cita/6/solicitudes': { status: 200, cuerpo: opciones },
    'GET /api/catalogos/cie?sistema=CIE10&q=e11': { status: 200, cuerpo: [E119] },
  }
}

function mostrar() {
  return renderConRutas([{ path: '/medico/solicitud', element: <PaginaSolicitud /> }], '/medico/solicitud?cita=6')
}

async function elegirPresuntivo(u: UserEvent) {
  await u.type(await screen.findByLabelText('Buscar diagnóstico presuntivo'), 'e11')
  await u.click(await screen.findByRole('option', { name: /E11\.9 · Diabetes mellitus no insulinodependiente/ }))
}

const casilla = (nombre: string) => screen.getByRole('checkbox', { name: nombre })

describe('PaginaSolicitud (pantalla 08 · solicitud de estudios)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('resume las órdenes que se crearán y la indicación de ayuno', async () => {
    simularApi(base())
    mostrar()
    const u = userEvent.setup()

    expect(await screen.findByText(/› María F\. Ruiz Salgado · Exp\. 000482/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Consulta' })).toHaveAttribute('href', '/medico/consulta?cita=6')
    await u.click(await screen.findByRole('checkbox', { name: 'Química sanguínea (6 elementos)' }))
    await u.click(casilla('Biometría hemática completa'))
    await u.selectOptions(screen.getByLabelText('Estudio de imagen'), 'Ultrasonido abdominal')

    expect(screen.getByText('Se crearán 2 órdenes de laboratorio y 1 de imagen, ligadas a esta consulta.')).toBeInTheDocument()
    expect(screen.getByText('Indicación al paciente: ayuno de 8 horas.')).toBeInTheDocument()
  })

  it('toma el diagnóstico presuntivo de la consulta aunque la nota no se haya guardado', async () => {
    // El médico lo escribió en la consulta y pasó a la solicitud sin «Guardar borrador» (revisión del 07/12).
    localStorage.setItem('maya:borrador:nota-6', JSON.stringify({ subjetivo: 'Sed', diagnosticoPresuntivo: E119 }))
    try {
      simularApi(base())
      mostrar()

      expect(await screen.findByText(/E11\.9 · Diabetes mellitus no insulinodependiente/)).toBeInTheDocument()
      expect(screen.getByText(/Tomado de la consulta/)).toBeInTheDocument()
    } finally {
      localStorage.removeItem('maya:borrador:nota-6')
    }
  })

  it('usa el diagnóstico presuntivo de la nota y no envía sin él', async () => {
    const api = simularApi(base())
    mostrar()
    const u = userEvent.setup()

    await u.click(await screen.findByRole('checkbox', { name: 'Química sanguínea (6 elementos)' }))
    await u.click(screen.getByRole('button', { name: 'Enviar solicitud' }))

    expect(
      screen.getByText('Indica un diagnóstico presuntivo: laboratorio e imagen lo necesitan para interpretar el estudio.'),
    ).toBeInTheDocument()
    expect(api).not.toHaveBeenCalledWith('/api/consultas/cita/6/solicitudes', expect.objectContaining({ method: 'POST' }))
  })

  it('trae el diagnóstico de la nota si ya lo tiene', async () => {
    simularApi(base(OPCIONES, { ...CONTEXTO, nota: { diagnosticoPresuntivo: E119 } as ContextoConsulta['nota'] }))
    mostrar()

    expect(await screen.findByText(/E11\.9 · Diabetes mellitus no insulinodependiente/)).toBeInTheDocument()
  })

  it('un estudio reciente exige marcar "Lo solicito de todos modos"', async () => {
    const api = simularApi({
      ...base({ ...OPCIONES, recientes: [{ estudioId: 2, estudio: 'Biometría hemática completa', fecha: '2026-09-02' }] }),
      'POST /api/consultas/cita/6/solicitudes': { status: 201, cuerpo: ENVIADA },
    })
    mostrar()
    const u = userEvent.setup()

    await elegirPresuntivo(u)
    await u.click(casilla('Biometría hemática completa'))
    expect(screen.getByText('Se solicitó Biometría hemática completa el 02/09/2026.')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Enviar solicitud' }))
    expect(screen.getByText('Confirma los estudios recientes o quítalos de la solicitud.')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalledWith('/api/consultas/cita/6/solicitudes', expect.objectContaining({ method: 'POST' }))

    await u.click(casilla('Lo solicito de todos modos'))
    await u.click(screen.getByRole('button', { name: 'Enviar solicitud' }))

    await screen.findByText(/Solicitud enviada/)
    const [, init] = api.mock.calls.find(([url, i]) => url === '/api/consultas/cita/6/solicitudes' && i?.method === 'POST')!
    expect(JSON.parse(init!.body as string)).toMatchObject({
      diagnosticoPresuntivo: { sistema: 'CIE10', codigo: 'E11.9' },
      prioridad: 'ORDINARIA',
      estudios: [{ estudioId: 2, aunqueReciente: true }],
    })
  })

  it('al enviar muestra los folios creados', async () => {
    const api = simularApi({ ...base(), 'POST /api/consultas/cita/6/solicitudes': { status: 201, cuerpo: ENVIADA } })
    mostrar()
    const u = userEvent.setup()

    await elegirPresuntivo(u)
    await u.type(screen.getByLabelText('¿Qué necesitas saber? (pregunta clínica)'), 'Descartar diabetes y dislipidemia.')
    // Mockup 11: la prioridad va en su tarjeta, con la descripción de cada opción.
    const prioridad = screen.getByRole('radiogroup', { name: 'Prioridad de la solicitud' })
    expect(within(prioridad).getByRole('radio', { name: 'Normal' })).toBeChecked()
    expect(within(prioridad).getByRole('radio', { name: 'Normal' })).toHaveAccessibleDescription(
      'Se programa en la siguiente fecha disponible',
    )
    expect(screen.queryByText('Urgente: escribe el motivo')).not.toBeInTheDocument()
    await u.click(within(prioridad).getByRole('radio', { name: 'Urgente' }))
    expect(screen.getByRole('note')).toHaveTextContent(
      'El motivo aparece en la orden y en la lista de recepción, laboratorio e imagenología.',
    )
    await u.click(casilla('Química sanguínea (6 elementos)'))
    await u.click(screen.getByRole('button', { name: 'Enviar solicitud' }))
    // Urgente: el motivo es obligatorio.
    expect(await screen.findByText('Indica el motivo de la urgencia: aplica a todos los estudios de la solicitud.')).toBeInTheDocument()
    await u.type(screen.getByLabelText('Motivo de urgencia *'), 'Dolor abdominal intenso.')
    await u.click(casilla('Biometría hemática completa'))
    await u.selectOptions(screen.getByLabelText('Estudio de imagen'), 'Ultrasonido abdominal')
    await u.click(screen.getByRole('button', { name: 'Enviar solicitud' }))

    const aviso = await screen.findByRole('status')
    expect(aviso).toHaveTextContent('Solicitud enviada')
    expect(aviso).toHaveTextContent('Laboratorio: orden LAB-2026-12-0482, LAB-2026-12-0483 · Imagen: orden IMG-2026-12-0091.')
    const [, init] = api.mock.calls.find(([url, i]) => url === '/api/consultas/cita/6/solicitudes' && i?.method === 'POST')!
    expect(JSON.parse(init!.body as string)).toEqual({
      diagnosticoPresuntivo: { sistema: 'CIE10', codigo: 'E11.9' },
      preguntaClinica: 'Descartar diabetes y dislipidemia.',
      prioridad: 'URGENTE',
      motivoUrgencia: 'Dolor abdominal intenso.',
      estudios: [
        { estudioId: 1, aunqueReciente: false },
        { estudioId: 2, aunqueReciente: false },
        { estudioId: 8, aunqueReciente: false },
      ],
    })
  })
})
