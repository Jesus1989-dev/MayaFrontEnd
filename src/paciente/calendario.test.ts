import { describe, expect, it } from 'vitest'
import { enlaceGoogle, eventoDeEstudio, fechaCita, fechaCorta, horaLocal, sumarMinutos } from './calendario'

describe('fecha corta del portal', () => {
  it('acepta la fecha sola y la fecha con hora de maya-main', () => {
    expect(fechaCorta('2026-11-26')).toBe('26/11/2026')
    // Mediodía UTC: el mismo día en la zona de México.
    expect(fechaCorta('2026-12-06T18:30:00Z')).toBe('06/12/2026')
  })
})

describe('agregar al calendario', () => {
  it('conserva la hora local de la institución (antes salía en UTC: 09:30 → 15:30)', () => {
    expect(horaLocal('2026-12-24T09:30:00-06:00')).toBe('2026-12-24T09:30:00')
    expect(fechaCita(horaLocal('2026-12-24T09:30:00-06:00'))).toBe('Jueves 24 de diciembre · 09:30')
    expect(sumarMinutos('2026-12-24T23:45:00', 30)).toBe('2026-12-25T00:15:00')
  })

  it('un estudio programado arma su evento de 30 minutos con las indicaciones', () => {
    const evento = eventoDeEstudio({
      ordenId: 5, estudio: 'Química sanguínea', tipo: 'LABORATORIO', estado: 'EN_PROCESO', fecha: null, resumen: '',
      programadoPara: '2026-12-10T08:20:00', indicaciones: 'Ayuno de 8 horas.',
    })
    expect(evento).toEqual({
      titulo: 'Estudio de laboratorio · Química sanguínea',
      inicio: '2026-12-10T08:20:00',
      fin: '2026-12-10T08:50:00',
      lugar: 'Laboratorio clínico',
      detalle: 'Estudio: Química sanguínea. Indicaciones: Ayuno de 8 horas.',
    })
    expect(enlaceGoogle(evento)).toContain('dates=20261210T082000%2F20261210T085000')
  })
})
