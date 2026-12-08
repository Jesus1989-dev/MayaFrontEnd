import { describe, expect, it } from 'vitest'
import { estudiosNoRealizados, type EstudioResultado, type SolicitudResultados } from './api'

const estudio = (o: Partial<EstudioResultado>): EstudioResultado => ({
  ordenId: 1, folio: '#1', tipo: 'IMAGEN', estudio: 'Ultrasonido abdominal', estado: 'CANCELADA', validado: false,
  validadoPor: null, validadoEn: null, resultados: [], interpretacion: null, observaciones: null, hallazgos: null,
  conclusion: null, motivoNoRealizado: 'No procede · Equipo médico: Equipo descompuesto', ...o,
})
const solicitud = (id: number, solicitadaEn: string, estudios: EstudioResultado[]): SolicitudResultados => ({
  solicitudId: id, citaId: id, solicitadaEn, diagnosticoPresuntivo: { sistema: 'CIE10', codigo: 'R10', descripcion: 'Dolor' },
  preguntaClinica: null, estudios,
})

describe('estudios no realizados en la consulta', () => {
  it('lista el «no procede» con su motivo', () => {
    const lista = estudiosNoRealizados([solicitud(1, '2026-12-05T10:00:00Z', [estudio({})])])
    expect(lista).toEqual([
      { ordenId: 1, estudio: 'Ultrasonido abdominal', tipo: 'IMAGEN', solicitadaEn: '2026-12-05T10:00:00Z', motivo: 'No procede · Equipo médico: Equipo descompuesto' },
    ])
  })

  it('deja de mostrarlo cuando una solicitud posterior pide el mismo estudio', () => {
    const lista = estudiosNoRealizados([
      solicitud(1, '2026-12-05T10:00:00Z', [estudio({})]),
      solicitud(2, '2026-12-05T12:00:00Z', [estudio({ ordenId: 2, estado: 'POR_PROGRAMAR', motivoNoRealizado: null })]),
    ])
    expect(lista).toEqual([])
  })

  it('también cuando se vuelve a pedir desde la misma cita (maya-main agrupa por cita)', () => {
    const lista = estudiosNoRealizados([
      solicitud(1, '2026-12-05T10:00:00Z', [
        estudio({}),
        estudio({ ordenId: 2, estado: 'POR_PROGRAMAR', motivoNoRealizado: null }),
      ]),
    ])
    expect(lista).toEqual([])
  })

  it('una orden anterior del mismo estudio no cuenta como vuelta a pedir', () => {
    const lista = estudiosNoRealizados([
      solicitud(1, '2026-12-05T10:00:00Z', [
        estudio({ ordenId: 1, estado: 'POR_LLEGAR', motivoNoRealizado: null }),
        estudio({ ordenId: 2 }),
      ]),
    ])
    expect(lista.map((n) => n.ordenId)).toEqual([2])
  })

  it('no cuenta las cancelaciones por duplicado ni los estudios vigentes', () => {
    const lista = estudiosNoRealizados([
      solicitud(1, '2026-12-05T10:00:00Z', [
        estudio({ motivoNoRealizado: 'El médico la pidió dos veces' }),
        estudio({ ordenId: 3, estado: 'POR_LLEGAR', motivoNoRealizado: null }),
      ]),
    ])
    expect(lista).toEqual([])
  })
})
