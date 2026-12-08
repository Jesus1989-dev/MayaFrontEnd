import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Reprogramar desde «Confirmar llegada» sin fecha (revisión del 06/12: fallaba con «Invalid time value»). */
const { enviados } = vi.hoisted(() => ({ enviados: [] as { url: string; cuerpo: { fechaHora?: string } }[] }))

vi.mock('../shared/api/cliente', () => ({
  ApiError: class extends Error {},
  api: {
    post: (url: string, cuerpo: { fechaHora?: string }) => {
      enviados.push({ url, cuerpo })
      return Promise.resolve(undefined)
    },
  },
}))

import { accionLlegada } from './apiV1'

beforeEach(() => {
  enviados.length = 0
})

describe('reprogramar órdenes de laboratorio', () => {
  it('sin fecha, cada orden queda para mañana a las 07:00 (hora local)', async () => {
    await accionLlegada('reprogramar', [7, 8])
    const manana = new Date()
    manana.setDate(manana.getDate() + 1)
    manana.setHours(7, 0, 0, 0)
    expect(enviados.map((e) => e.url)).toEqual([
      '/api/v1/ordenes-laboratorio/7/reprogramacion',
      '/api/v1/ordenes-laboratorio/8/reprogramacion',
    ])
    expect(enviados[0].cuerpo.fechaHora).toBe(manana.toISOString())
  })

  it('con fecha, usa esa fecha', async () => {
    await accionLlegada('reprogramar', [7], '2026-12-20')
    expect(enviados[0].cuerpo.fechaHora).toBe(new Date('2026-12-20T07:00:00').toISOString())
  })

  it('con fecha y hora elegidas por la recepción, usa las dos', async () => {
    await accionLlegada('reprogramar', [7], '2026-12-20', '09:40')
    expect(enviados[0].cuerpo.fechaHora).toBe(new Date('2026-12-20T09:40:00').toISOString())
  })
})
