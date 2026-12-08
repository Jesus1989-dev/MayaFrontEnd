import { describe, expect, it, vi } from 'vitest'

/** Antecedentes gineco-obstétricos: el formulario trabaja con texto y la API con números, fechas y null. */
const { enviado } = vi.hoisted(() => ({ enviado: { cuerpo: null as unknown } }))
vi.mock('../shared/api/cliente', () => ({
  api: {
    put: (_url: string, cuerpo: unknown) => {
      enviado.cuerpo = cuerpo
      return Promise.resolve(cuerpo)
    },
  },
}))

import { CAMPOS_GINECO, aTextos, guardarGinecoObstetricos, type TextosGineco } from './ginecoApi'

describe('antecedentes gineco-obstétricos', () => {
  it('convierte números, deja las fechas como texto y manda lo vacío como null', async () => {
    const textos = Object.fromEntries(CAMPOS_GINECO.map((c) => [c, ''])) as TextosGineco
    await guardarGinecoObstetricos(3, { ...textos, menarcaEdad: '12', gestas: '2', partos: '1', fechaUltimaMenstruacion: '2026-11-20', ritmoMenstrual: ' 28x5 ' })
    expect(enviado.cuerpo).toMatchObject({
      menarcaEdad: 12, gestas: 2, partos: 1, cesareas: null, fechaUltimaMenstruacion: '2026-11-20', ritmoMenstrual: '28x5', observaciones: null,
    })
  })

  it('sin captura previa el formulario arranca vacío', () => {
    const t = aTextos({ pacienteId: 3, registrados: false, menarcaEdad: null, gestas: 0 })
    expect(t.menarcaEdad).toBe('')
    expect(t.gestas).toBe('0')
    expect(t.observaciones).toBe('')
  })
})
