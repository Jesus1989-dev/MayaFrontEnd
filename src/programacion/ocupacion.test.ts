import { describe, expect, it } from 'vitest'
import { ocupacionLaboratorio } from './apiV1'

/** Cupo por horario de laboratorio (revisión del 06/12): la pantalla ofrecía horarios llenos. */
const grupo = (pacienteId: number, hora: string, estados: string[]) =>
  ({
    hora: new Date(`2026-12-07T${hora}:00`).toISOString(),
    paciente: { id: pacienteId, nombre: 'P', numeroExpediente: '000001', curp: 'X' },
    medico: { id: 1, nombre: 'M' },
    ordenes: estados.map((estado, i) => ({ id: pacienteId * 10 + i, estado, estudio: { id: 1, nombre: 'Química' } })),
  }) as unknown as Parameters<typeof ocupacionLaboratorio>[0][number]

describe('ocupación de los horarios de laboratorio', () => {
  it('cuenta pacientes distintos por tramo, no órdenes, con la regla del backend', () => {
    const ocupacion = ocupacionLaboratorio(
      [
        grupo(1, '07:00', ['POR_LLEGAR', 'POR_LLEGAR']), // dos estudios, un paciente
        grupo(2, '07:10', ['LLEGO']), // mismo tramo de 20 min
        grupo(3, '07:05', ['REALIZADA']),
        grupo(4, '07:00', ['NO_SE_PRESENTO']), // no ocupa
        grupo(5, '07:00', ['CANCELADA']), // no ocupa
        grupo(6, '07:20', ['POR_LLEGAR']), // siguiente tramo
      ],
      20,
    )
    expect(ocupacion.get(21)).toBe(3) // 07:00–07:19
    expect(ocupacion.get(22)).toBe(1) // 07:20–07:39
  })
})
