import { describe, expect, it } from 'vitest'
import { aEntrada, aExploracion, aPronostico, deExploracion, dePronostico, deRespuesta } from './historiaApi'

/** Interrogatorio (etapa 2): lo que se manda y lo que se lee. */
describe('interrogatorio', () => {
  it('solo manda los sistemas con alteraciones y quita al informante si la fuente es directa', () => {
    const base = deRespuesta({ citaId: 1, registrado: false, editable: true })
    expect(base.fuente).toBe('')
    expect(base.hallazgos).toEqual({})
    const entrada = aEntrada({ ...base, fuente: 'DIRECTO', informanteNombre: 'X', hallazgos: { RESPIRATORIO: 'Tos' } })
    expect(entrada.informanteNombre).toBeNull()
    expect(entrada.sistemasConHallazgos).toEqual([{ sistema: 'RESPIRATORIO', hallazgo: 'Tos' }])
    expect(aEntrada({ ...base, fuente: 'MIXTO', informanteNombre: 'Rosa' }).informanteNombre).toBe('Rosa')
  })
})

describe('exploración física', () => {
  it('los genitales no explorados no mandan hallazgo; los segmentos normales no van', () => {
    const base = { habitus: 'Consciente', genitalesExplorados: false, hallazgos: { TORAX: 'Estertores', GENITALES: 'X' } }
    expect(aExploracion(base).segmentosConHallazgos).toEqual([{ segmento: 'TORAX', hallazgo: 'Estertores' }])
    expect(aExploracion({ ...base, genitalesExplorados: true }).segmentosConHallazgos).toHaveLength(2)
    expect(deExploracion({ citaId: 1, registrada: false, editable: true }).hallazgos).toEqual({})
  })
})

describe('pronóstico e indicación terapéutica', () => {
  it('no manda los medicamentos vacíos', () => {
    const p = dePronostico({ citaId: 1, registrado: false, editable: true })
    const conVacio = { ...p, medicamentos: [{ medicamento: '', dosis: '', via: 'ORAL' as const, periodicidad: '' }, { medicamento: 'Ibuprofeno', dosis: '1', via: 'ORAL' as const, periodicidad: 'Cada 8 horas' }] }
    expect(aPronostico(conVacio).medicamentos).toHaveLength(1)
  })
})
