import { describe, expect, it } from 'vitest'
import { detalleInicial } from './antecedentesDetalle'

/** Antecedentes completos (etapa 3): el texto anterior no se pierde al pasar al detalle. */
describe('antecedentes completos', () => {
  const base = { completos: true, actualizadosPor: null, actualizadosEn: null }
  it('sin detalle, el texto anterior de cada grupo queda en sus notas', () => {
    const d = detalleInicial({ ...base, heredofamiliares: 'Padre diabético', personalesPatologicos: 'Niega', personalesNoPatologicos: '', detalle: null })
    expect(d.heredofamiliares).toEqual({ negados: false, padecimientos: [], familiares: [], notas: 'Padre diabético' })
    expect(d.patologicos?.notas).toBe('Niega')
    expect(d.noPatologicos?.notas).toBeNull()
  })
  it('con detalle guardado, lo usa y agrega la lista de padecimientos si no venía', () => {
    const detalle = { heredofamiliares: { negados: true, familiares: [] } }
    expect(detalleInicial({ ...base, heredofamiliares: 'Negados.', personalesPatologicos: '', personalesNoPatologicos: '', detalle }).heredofamiliares).toEqual({
      negados: true,
      familiares: [],
      padecimientos: [],
    })
  })
})
