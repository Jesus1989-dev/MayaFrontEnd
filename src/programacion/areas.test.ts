import { describe, expect, it } from 'vitest'
import { areas } from './areas'

const programado = (lugar: string | null) => ({ ordenId: 1, estudio: 'X', fecha: '2026-12-06', hora: '11:20', lugar, indicaciones: null })

describe('agenda donde aparece lo programado', () => {
  it('laboratorio con el lugar de maya-main o del backend actual', () => {
    expect(areas({ programados: [programado('Laboratorio clínico')], pacienteConCorreo: true })).toBe('laboratorio')
    expect(areas({ programados: [programado('Módulo 1')], pacienteConCorreo: true })).toBe('laboratorio')
  })

  it('imagen con una sala, y las dos si hay de ambos', () => {
    expect(areas({ programados: [programado('RX-1')], pacienteConCorreo: true })).toBe('imagen')
    expect(areas({ programados: [programado('Laboratorio clínico'), programado('RX-1')], pacienteConCorreo: true })).toBe(
      'laboratorio y en la de imagen',
    )
  })
})
