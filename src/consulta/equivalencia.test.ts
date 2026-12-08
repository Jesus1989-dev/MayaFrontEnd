import { describe, expect, it } from 'vitest'
import { antecedentesCompletos, textoDiagnosticoCompleto, textoEquivalencia, type Diagnostico } from './api'

const E119: Diagnostico = {
  sistema: 'CIE10',
  codigo: 'E11.9',
  descripcion: 'Diabetes mellitus tipo 2 sin complicaciones',
  equivalencia: { sistema: 'CIE11', codigo: '5A11', descripcion: 'Diabetes mellitus tipo 2', exactitud: 'APROXIMADA' },
}

describe('equivalencia CIE-10 / CIE-11 (demo del 04/12)', () => {
  it('muestra el código CIE-11 asociado y si es aproximado', () => {
    expect(textoEquivalencia(E119)).toBe('CIE-11 5A11 · Diabetes mellitus tipo 2 (aproximada)')
    expect(textoDiagnosticoCompleto(E119)).toBe(
      'CIE-10 E11.9 · Diabetes mellitus tipo 2 sin complicaciones — CIE-11 5A11 · Diabetes mellitus tipo 2 (aproximada)',
    )
  })

  it('sin equivalente lo dice y sin dato de equivalencia muestra solo el diagnóstico', () => {
    const sin = { ...E119, equivalencia: { sistema: 'CIE11' as const, codigo: null, descripcion: null, exactitud: 'SIN_EQUIVALENTE' as const } }
    expect(textoEquivalencia(sin)).toBe('CIE-11: sin equivalente')
    expect(textoDiagnosticoCompleto({ ...E119, equivalencia: null })).toBe('E11.9 · Diabetes mellitus tipo 2 sin complicaciones')
  })
})

describe('antecedentes NOM-024', () => {
  it('están completos solo con los tres escritos', () => {
    const tres = { heredofamiliares: 'Madre diabética', personalesPatologicos: 'Niega', personalesNoPatologicos: 'No fuma' }
    expect(antecedentesCompletos(tres)).toBe(true)
    expect(antecedentesCompletos({ ...tres, personalesPatologicos: '  ' })).toBe(false)
  })
})
