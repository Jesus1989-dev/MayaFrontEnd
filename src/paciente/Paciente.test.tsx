import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import type { ExpedientePortal, Inicio } from './api'
import { PaginaInicio } from './PaginaInicio'
import { PaginaNotificaciones } from './PaginaNotificaciones'
import { PaginaRegistro } from './PaginaRegistro'

const INICIO: Inicio = {
  nombre: 'María',
  expedientes: [{ pacienteId: 60, nombre: 'María Fernanda Ruiz Salgado', iniciales: 'MR', edad: 38, relacion: 'YO' }],
}

const EXPEDIENTE: ExpedientePortal = {
  paciente: INICIO.expedientes[0],
  portalActivo: true,
  proximaCita: {
    citaId: 7,
    inicio: '2026-12-24T09:30:00',
    fin: '2026-12-24T10:00:00',
    medico: 'Dr. Luis Méndez',
    especialidad: 'Medicina interna',
    consultorio: 'Consultorio 12, planta baja',
    institucion: 'Hospital General MAYA',
    asistenciaConfirmada: false,
  },
  resultados: [
    { ordenId: 1, estudio: 'Química sanguínea', tipo: 'LABORATORIO', estado: 'DISPONIBLE', fecha: '2026-11-26', resumen: '2 valores fuera de rango' },
    { ordenId: 2, estudio: 'Ultrasonido abdominal', tipo: 'IMAGEN', estado: 'DISPONIBLE', fecha: '2026-11-26', resumen: 'Informe del radiólogo' },
    {
      ordenId: 3,
      estudio: 'Biometría hemática',
      tipo: 'LABORATORIO',
      estado: 'EN_PROCESO',
      fecha: '2026-11-26',
      resumen: 'Aparecerá aquí cuando el laboratorio lo valide.',
    },
  ],
}

describe('Portal del paciente (Módulo 4)', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=token'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('registro: avisa si la CURP no tiene expediente', async () => {
    simularApi({
      'POST /api/paciente/auth/registro': {
        status: 404,
        cuerpo: {
          codigo: 'CURP_SIN_EXPEDIENTE',
          detail: 'No encontramos un expediente con esta CURP en Hospital General MAYA. Verifica que esté bien escrita o pide tu registro en recepción.',
        },
      },
    })
    renderConRutas([{ path: '/', element: <PaginaRegistro /> }])
    const u = userEvent.setup()

    expect(screen.getByRole('heading', { name: 'Crea tu cuenta' })).toBeInTheDocument()
    await u.type(screen.getByLabelText('CURP'), 'GOMA920105MDFNRL03')
    await u.type(screen.getByLabelText('Correo electrónico'), 'alejandra.gomez@correo.com')
    await u.type(screen.getByLabelText('Contraseña'), 'Segura2026!')
    await u.click(screen.getByLabelText('Acepto el aviso de privacidad y el uso de mis datos de salud.'))
    await u.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByText(/No encontramos un expediente con esta CURP/)).toBeInTheDocument()
    expect(screen.getByLabelText('CURP')).toHaveAttribute('aria-invalid', 'true')
  })

  it('registro: paso 2 con el código del correo del hospital', async () => {
    let intentos = 0
    const api = simularApi({
      'POST /api/paciente/auth/registro': { status: 200, cuerpo: { curp: 'RUSM880314MDFZLR05', correoOculto: 'ma•••@correo.com' } },
      'POST /api/paciente/auth/verificacion': () =>
        ++intentos === 1
          ? { status: 422, cuerpo: { codigo: 'CODIGO_INVALIDO', detail: 'El código no es válido o ya venció.' } }
          : { status: 200, cuerpo: { nombre: 'María Fernanda Ruiz Salgado', correo: 'maria@correo.com', institucion: 'Hospital' } },
    })
    const router = renderConRutas([
      { path: '/', element: <PaginaRegistro /> },
      { path: '/inicio', element: <p>inicio</p> },
    ])
    const u = userEvent.setup()

    await u.type(screen.getByLabelText('CURP'), 'rusm880314mdfzlr05')
    await u.type(screen.getByLabelText('Correo electrónico'), 'maria@correo.com')
    await u.type(screen.getByLabelText('Contraseña'), 'Segura2026!')
    await u.click(screen.getByLabelText('Acepto el aviso de privacidad y el uso de mis datos de salud.'))
    await u.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByText(/Enviamos un código de 6 dígitos al correo registrado en el hospital \(ma•••@correo\.com\)/)).toBeInTheDocument()
    const [, init] = api.mock.calls.find(([url]) => url === '/api/paciente/auth/registro')!
    expect(JSON.parse(init!.body as string)).toMatchObject({ curp: 'RUSM880314MDFZLR05', aceptaAviso: true })

    await u.type(screen.getByLabelText('Código de 6 dígitos'), '000000')
    await u.click(screen.getByRole('button', { name: 'Verificar y entrar' }))
    expect(await screen.findByText('Paso 2 · El código no es válido o ya venció')).toBeInTheDocument()

    await u.clear(screen.getByLabelText('Código de 6 dígitos'))
    await u.type(screen.getByLabelText('Código de 6 dígitos'), '482913')
    await u.click(screen.getByRole('button', { name: 'Verificar y entrar' }))
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/inicio'))
  })

  it('inicio: próxima cita, resultados disponibles y en proceso, y el error del PDF', async () => {
    simularApi({
      'GET /api/paciente/inicio': { status: 200, cuerpo: INICIO },
      'GET /api/paciente/expedientes/60': { status: 200, cuerpo: EXPEDIENTE },
      'GET /api/paciente/expedientes/60/estudios/1/pdf': { status: 500, cuerpo: { codigo: 'ERROR_INTERNO' } },
    })
    renderConRutas([{ path: '/inicio', element: <PaginaInicio /> }], '/inicio')
    const u = userEvent.setup()

    const cita = await screen.findByRole('region', { name: 'Próxima cita' })
    expect(cita).toHaveTextContent('Jueves 24 de diciembre · 09:30')
    expect(cita).toHaveTextContent('Dr. Luis Méndez · Consultorio 12, planta baja')
    expect(screen.getByRole('heading', { name: 'Mis resultados' })).toBeInTheDocument()

    const quimica = screen.getByRole('article', { name: 'Química sanguínea' })
    expect(quimica).toHaveTextContent('Disponible')
    expect(quimica).toHaveTextContent('26/11/2026 · 2 valores fuera de rango')
    expect(within(screen.getByRole('article', { name: 'Ultrasonido abdominal' })).getByRole('button', { name: 'Descargar PDF' })).toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Biometría hemática' })).toHaveTextContent('En proceso')
    expect(screen.queryByRole('region', { name: 'Ver expediente de' })).not.toBeInTheDocument()

    await u.click(within(quimica).getByRole('button', { name: 'Visualizar PDF' }))
    expect(await screen.findByText('No se pudo descargar el PDF')).toBeInTheDocument()
  })

  it('cuenta del tutor: cambia al expediente del menor', async () => {
    const santiago = { pacienteId: 61, nombre: 'Santiago Ortega Silva', iniciales: 'SO', edad: 9, relacion: 'TUTOR' as const }
    simularApi({
      'GET /api/paciente/inicio': { status: 200, cuerpo: { ...INICIO, expedientes: [...INICIO.expedientes, santiago] } },
      'GET /api/paciente/expedientes/60': { status: 200, cuerpo: EXPEDIENTE },
      'GET /api/paciente/expedientes/61': {
        status: 200,
        cuerpo: { ...EXPEDIENTE, paciente: santiago, proximaCita: null, resultados: [EXPEDIENTE.resultados[2]] },
      },
    })
    renderConRutas([{ path: '/inicio', element: <PaginaInicio /> }], '/inicio')
    const u = userEvent.setup()

    const selector = await screen.findByRole('region', { name: 'Ver expediente de' })
    expect(within(selector).getByRole('button', { name: /Yo/ })).toHaveAttribute('aria-pressed', 'true')
    await u.click(within(selector).getByRole('button', { name: /Santiago · 9 años/ }))

    expect(await screen.findByRole('heading', { name: 'Resultados de Santiago' })).toBeInTheDocument()
    expect(screen.getByText('Acceso como tutor(a)')).toBeInTheDocument()
    expect(screen.getByText(/El acceso termina cuando Santiago cumpla 18 años/)).toBeInTheDocument()
  })

  it('agregar al calendario: abre Google o avisa si no se pudo', async () => {
    simularApi({
      'GET /api/paciente/inicio': { status: 200, cuerpo: INICIO },
      'GET /api/paciente/expedientes/60': { status: 200, cuerpo: EXPEDIENTE },
    })
    const abrir = vi.spyOn(window, 'open').mockReturnValueOnce({} as Window).mockReturnValueOnce(null)
    renderConRutas([{ path: '/inicio', element: <PaginaInicio /> }], '/inicio')
    const u = userEvent.setup()

    await u.click(await screen.findByRole('button', { name: 'Agregar al calendario' }))
    const hoja = screen.getByRole('dialog', { name: 'Agregar al calendario' })
    await u.click(within(hoja).getByRole('button', { name: 'Google Calendar' }))
    expect(within(hoja).getByText('Cita agregada a tu calendario')).toBeInTheDocument()
    expect(abrir.mock.calls[0][0]).toContain('calendar.google.com')
    expect(abrir.mock.calls[0][0]).toContain('dates=20261224T093000%2F20261224T100000')

    await u.click(within(hoja).getByRole('button', { name: 'Outlook' }))
    expect(within(hoja).getByText('No pudimos abrir tu calendario')).toBeInTheDocument()
  })

  it('notificaciones: cita programada y recordatorios solo con "Ver cita"', async () => {
    const api = simularApi({
      'GET /api/paciente/notificaciones': {
        status: 200,
        cuerpo: [
          {
            id: 5,
            pacienteId: 60,
            tipo: 'RECORDATORIO_CITA',
            titulo: 'Recordatorio: tu cita es mañana',
            cuerpo: 'Jueves 24 de diciembre, 09:30 con Dr. Luis Méndez · Consultorio 12. Llega 15 minutos antes.',
            citaId: 7,
            creadaEn: new Date().toISOString(),
            leida: false,
            ordenId: null,
          },
          {
            id: 6,
            pacienteId: 60,
            tipo: 'RECORDATORIO_ESTUDIO',
            titulo: 'Recordatorio: tu Ultrasonido abdominal',
            cuerpo: 'Jueves 24 de diciembre. Ultrasonido abdominal: Ayuno de 6 horas y vejiga llena.',
            citaId: null,
            creadaEn: new Date().toISOString(),
            leida: false,
            ordenId: 41,
          },
          {
            id: 7,
            pacienteId: 60,
            tipo: 'CONFIRMACION_ESTUDIO',
            titulo: 'Tienes programada una cita: tu Biometría hemática completa',
            cuerpo: 'Jueves 24 de diciembre, 09:30 · Módulo 1. Llega 15 minutos antes.',
            citaId: null,
            creadaEn: new Date().toISOString(),
            leida: false,
            ordenId: 42,
          },
        ],
      },
      'POST /api/paciente/notificaciones/leidas': { status: 204 },
      'GET /api/paciente/preferencias': { status: 200, cuerpo: { citas: true, resultados: true } },
    })
    renderConRutas([{ path: '/', element: <PaginaNotificaciones /> }])

    // 03/12: en las notificaciones con fecha (cita programada y recordatorios) solo queda "Ver cita".
    const titulos = [
      'Recordatorio: tu cita es mañana',
      'Recordatorio: tu Ultrasonido abdominal',
      'Tienes programada una cita: tu Biometría hemática completa',
    ]
    for (const titulo of titulos) {
      const aviso = await screen.findByRole('article', { name: titulo })
      expect(within(aviso).getByRole('link', { name: 'Ver cita' })).toHaveAttribute('href', '/inicio?expediente=60')
      expect(within(aviso).queryByRole('button', { name: 'Confirmar asistencia' })).not.toBeInTheDocument()
    }
    await vi.waitFor(() =>
      expect(api).toHaveBeenCalledWith('/api/paciente/notificaciones/leidas', expect.objectContaining({ method: 'POST' })),
    )
    expect(screen.getByRole('switch', { name: 'Avisos de citas y estudios' })).toHaveAttribute('aria-checked', 'true')

  })
})
