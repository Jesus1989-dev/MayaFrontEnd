import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Adaptador de la campana del portal contra maya-main (mvp4): traduce el aviso de maya-main al tipo de la pantalla
 * (`RESULTADOS_DISPONIBLES` → `RESULTADO_LISTO`) y expone la marca de leídos.
 */
const { respuestas, publicados } = vi.hoisted(() => ({
  respuestas: new Map<string, unknown>(),
  publicados: [] as string[],
}))

vi.mock('../shared/api/cliente', () => ({
  api: {
    get: (url: string) => Promise.resolve(respuestas.get(url)),
    post: (url: string) => {
      publicados.push(url)
      return Promise.resolve(undefined)
    },
    put: () => Promise.resolve(undefined),
  },
}))

import { marcarNotificacionesLeidas, notificaciones } from './apiV1'

beforeEach(() => {
  respuestas.clear()
  publicados.length = 0
})

describe('Campana del portal en maya-main', () => {
  it('traduce el aviso de resultados y conserva el estudio', async () => {
    respuestas.set('/api/v1/portal/notificaciones', [
      {
        id: 9,
        pacienteId: 1,
        tipo: 'RESULTADOS_DISPONIBLES',
        objeto: 'LABORATORIO',
        objetoId: 4,
        titulo: 'Resultado disponible',
        texto: 'Perfil de lípidos ya se puede consultar.',
        fecha: '2026-12-04T15:00:00Z',
        leida: false,
      },
      {
        id: 10,
        pacienteId: 1,
        tipo: 'RECORDATORIO_CITA',
        objeto: 'CITA',
        objetoId: 117,
        titulo: 'Tu cita es hoy',
        texto: 'Tu cita con Elena Campos es el 04/12/2026 a las 09:00.',
        fecha: '2026-12-04T14:00:00Z',
        leida: true,
      },
    ])

    const lista = await notificaciones()

    expect(lista[0]).toMatchObject({
      id: 9,
      pacienteId: 1,
      tipo: 'RESULTADO_LISTO',
      cuerpo: 'Perfil de lípidos ya se puede consultar.',
      ordenId: 4,
      citaId: null,
      leida: false,
    })
    expect(lista[1]).toMatchObject({ id: 10, tipo: 'RECORDATORIO_CITA', citaId: 117, ordenId: null, leida: true })
  })

  it('marca leídos los avisos de la cuenta', async () => {
    await marcarNotificacionesLeidas()
    expect(publicados).toEqual(['/api/v1/portal/notificaciones/leidas'])
  })
})
