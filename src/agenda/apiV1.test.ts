import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Duración de la cita según su tipo (reunión con el cliente del 04/12) en el adaptador de agenda de maya-main. */
const { respuestas, pedidos, enviados } = vi.hoisted(() => ({
  respuestas: new Map<string, unknown>(),
  pedidos: [] as string[],
  enviados: [] as { url: string; cuerpo: unknown }[],
}))

vi.mock('../shared/api/cliente', () => ({
  ApiError: class extends Error {},
  api: {
    get: (url: string) => {
      pedidos.push(url)
      return Promise.resolve(respuestas.get(url.split('?')[0]) ?? respuestas.get(url))
    },
    post: (url: string, cuerpo: unknown) => {
      enviados.push({ url, cuerpo })
      return Promise.resolve({
        id: 9, pacienteId: 1, paciente: { id: 1, nombre: 'Ana', numeroExpediente: '000001' }, medicoId: 2,
        medico: { id: 2, nombre: 'Dr. Demo' }, inicio: '2026-12-08T17:00:00Z', fin: '2026-12-08T17:15:00Z',
        tipo: 'SUBSECUENTE', motivo: 'Dolor', estado: 'PROGRAMADA',
      })
    },
  },
}))

import { agenda, cambiarAFicha, citasDeHoy, crear, reprogramar, tipoAutomatico } from './apiV1'
import type { VistaCita } from './api'

beforeEach(() => {
  respuestas.clear()
  pedidos.length = 0
  enviados.length = 0
  respuestas.set('/api/v1/medicos', [{ id: 2, nombreCompleto: 'Dr. Demo', especialidad: null }])
  respuestas.set('/api/v1/agenda/disponibilidad', {
    medicoId: 2,
    fecha: '2026-12-08',
    duracionCitaMinutos: 15,
    espacios: [{ inicio: '2026-12-08T14:00:00Z', fin: '2026-12-08T14:15:00Z', disponible: true }],
  })
})

describe('agenda según el tipo de cita', () => {
  it('pide los espacios del tipo elegido y trae su duración', async () => {
    const a = await agenda(2, '2026-12-08', 'SUBSECUENTE')
    expect(pedidos).toContain('/api/v1/agenda/disponibilidad?medicoId=2&fecha=2026-12-08&tipo=SUBSECUENTE')
    expect(a.duracionMinutos).toBe(15)
  })

  it('al reprogramar manda el tipo elegido', async () => {
    await reprogramar(9, '2026-12-08', '11:00', 'SUBSECUENTE')
    expect(enviados[0].url).toBe('/api/v1/citas/9/reprogramacion')
    expect(enviados[0].cuerpo).toMatchObject({ tipo: 'SUBSECUENTE' })
  })
})

describe('tipo automático por especialidad (revisión de Angie del 10/12)', () => {
  it('con médico lo decide maya-main según la especialidad', async () => {
    respuestas.set('/api/v1/pacientes/1/tipo-cita', { tipo: 'SUBSECUENTE', especialidad: 'Medicina familiar' })
    expect(await tipoAutomatico(1, 2)).toBe('SUBSECUENTE')
    expect(pedidos).toContain('/api/v1/pacientes/1/tipo-cita?medicoId=2')
  })

  it('sin médico se guía por el médico de seguimiento', async () => {
    respuestas.set('/api/v1/pacientes/1', { id: 1, medicoSeguimientoId: null })
    expect(await tipoAutomatico(1)).toBe('PRIMERA_VEZ')
    expect(pedidos).toEqual(['/api/v1/pacientes/1'])
  })

  it('al agendar en «Automático» manda el tipo que le toca con ese médico', async () => {
    respuestas.set('/api/v1/pacientes/1/tipo-cita', { tipo: 'SUBSECUENTE', especialidad: 'Medicina familiar' })
    await crear({ pacienteId: 1, medicoId: 2, fecha: '2026-12-08', hora: '11:00', motivo: 'Dolor', tipo: null })
    expect(enviados[0].cuerpo).toMatchObject({ tipo: 'SUBSECUENTE', medicoId: 2 })
  })
})

describe('citas de hoy', () => {
  const cita = (id: number, estado: string, notaFirmada = false) => ({
    id, pacienteId: id, pacienteNombre: `Paciente ${id}`, numeroExpediente: '1', medicoId: 2, medicoNombre: 'Dr. Demo',
    inicio: '2026-12-08T17:00:00Z', fin: '2026-12-08T17:20:00Z', tipo: 'PRIMERA_VEZ', motivo: 'Dolor', estado,
    notaFirmada,
  })

  it('la llegada con somatometría ya registrada pasa a «En consulta» y la que no, sigue en espera', async () => {
    respuestas.set('/api/v1/citas/hoy', [
      cita(1, 'LLEGO'), cita(2, 'LLEGO'), cita(3, 'PROGRAMADA'), cita(4, 'CANCELADA'), cita(5, 'LLEGO', true),
    ])
    respuestas.set('/api/v1/somatometria/registradas', { citaIds: [2] })
    const citas = await citasDeHoy()
    expect(pedidos).toContain('/api/v1/somatometria/registradas?citaId=1&citaId=2')
    expect(citas.map((c) => [c.id, c.estado])).toEqual([
      [1, 'LLEGO'],
      [2, 'EN_CONSULTA'],
      [3, 'PROGRAMADA'],
      [5, 'ATENDIDA'],
    ])
  })

  it('con más de 200 llegadas pregunta por grupos de 200 (el máximo del backend)', async () => {
    respuestas.set('/api/v1/citas/hoy', Array.from({ length: 250 }, (_, i) => cita(i + 1, 'LLEGO')))
    respuestas.set('/api/v1/somatometria/registradas', { citaIds: [1, 250] })
    const citas = await citasDeHoy()
    const consultas = pedidos.filter((u) => u.startsWith('/api/v1/somatometria/registradas'))
    expect(consultas).toHaveLength(2)
    expect(consultas[0].split('citaId=').length - 1).toBe(200)
    expect(consultas[1].split('citaId=').length - 1).toBe(50)
    expect(citas.filter((c) => c.estado === 'EN_CONSULTA').map((c) => c.id)).toEqual([1, 250])
  })

  it('sin llegadas no pregunta por la somatometría', async () => {
    respuestas.set('/api/v1/citas/hoy', [cita(3, 'PROGRAMADA')])
    await citasDeHoy()
    expect(pedidos.some((u) => u.startsWith('/api/v1/somatometria'))).toBe(false)
  })
})

describe('cambiar cita a ficha', () => {
  const futura: VistaCita = {
    id: 9, pacienteId: 1, paciente: 'Ana', numeroExpediente: '000001', medicoId: 2, fecha: '2026-12-20',
    hora: '10:00', tipo: 'SUBSECUENTE', motivo: 'Dolor', estado: 'PROGRAMADA',
  }

  it('la pasa al primer horario libre de hoy con el mismo médico y tipo', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 8, 7, 0), toFake: ['Date'] })
    try {
      respuestas.set('/api/v1/agenda/disponibilidad', {
        medicoId: 2, fecha: '2026-12-08', duracionCitaMinutos: 15,
        espacios: [
          { inicio: new Date(2026, 11, 8, 6, 0).toISOString(), fin: '', disponible: true, estadoCita: null },
          { inicio: new Date(2026, 11, 8, 8, 0).toISOString(), fin: '', disponible: false, estadoCita: 'PROGRAMADA' },
          { inicio: new Date(2026, 11, 8, 8, 15).toISOString(), fin: '', disponible: true, estadoCita: null },
        ],
      })
      await cambiarAFicha(futura)
      expect(pedidos).toContain('/api/v1/agenda/disponibilidad?medicoId=2&fecha=2026-12-08&tipo=SUBSECUENTE')
      expect(enviados[0].url).toBe('/api/v1/citas/9/reprogramacion')
      expect(enviados[0].cuerpo).toMatchObject({
        nuevoInicio: new Date(2026, 11, 8, 8, 15).toISOString(),
        tipo: 'SUBSECUENTE',
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('sin horarios libres hoy avisa y no reprograma', async () => {
    respuestas.set('/api/v1/agenda/disponibilidad', { medicoId: 2, fecha: '', duracionCitaMinutos: 15, espacios: [] })
    await expect(cambiarAFicha(futura)).rejects.toThrow('Hoy ya no quedan horarios libres con este médico.')
    expect(enviados).toHaveLength(0)
  })
})
