import { describe, expect, it } from 'vitest'
import { quienConfirmaLlegada, type Medico } from './api'

/** Quién confirma la llegada de las citas de un médico (revisión del 07/12). */
describe('quién confirma la llegada', () => {
  const medico = (cambios: Partial<Medico>): Medico => ({ id: 3, nombre: 'Elena López', especialidad: null, ...cambios })

  it('si la cuenta atiende el consultorio, la confirma ella', () => {
    expect(quienConfirmaLlegada(medico({ confirmanLlegada: ['Recepción Demo'], loAtiendes: true }))).toBe(
      'Tú confirmas su llegada en «Citas del consultorio».',
    )
  })

  it('si no, dice qué recepción o enfermería la confirma', () => {
    expect(quienConfirmaLlegada(medico({ confirmanLlegada: ['Patricia Gómez', 'Recepción Demo'], loAtiendes: false }))).toBe(
      'La llegada la confirma su consultorio: Patricia Gómez, Recepción Demo.',
    )
  })

  it('un médico sin recepción confirma él mismo', () => {
    expect(quienConfirmaLlegada(medico({ confirmanLlegada: [], loAtiendes: false }))).toBe(
      'La llegada la confirma Elena López en «Mis citas de hoy».',
    )
  })

  it('con el backend actual, que no lo informa, no dice nada', () => {
    expect(quienConfirmaLlegada(medico({}))).toBeNull()
  })
})
