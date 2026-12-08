import { describe, expect, it } from 'vitest'
import { anchosCode128B, CIERRE, INICIO_B, PATRONES, valoresCode128B } from './code128'

const suma = (p: string) => [...p].reduce((t, c) => t + Number(c), 0)

describe('tabla Code 128', () => {
  it('tiene los 106 símbolos y el cierre con la forma de la norma', () => {
    expect(PATRONES).toHaveLength(106)
    for (const p of PATRONES) {
      expect(p).toMatch(/^[1-4]{6}$/)
      expect(suma(p)).toBe(11)
      // Las barras (posiciones 1, 3 y 5) suman un número par de módulos y los espacios, impar.
      expect((Number(p[0]) + Number(p[2]) + Number(p[4])) % 2).toBe(0)
    }
    expect(new Set(PATRONES).size).toBe(106)
    expect(CIERRE).toBe('2331112')
    expect(suma(CIERRE)).toBe(13)
  })

  it('los símbolos conocidos están en su lugar', () => {
    expect(PATRONES[0]).toBe('212222') // espacio
    expect(PATRONES[INICIO_B]).toBe('211214') // inicio B
    expect(PATRONES[103]).toBe('211412') // inicio A
    expect(PATRONES[105]).toBe('211232') // inicio C
  })
})

describe('codificación B', () => {
  it('calcula el verificador módulo 103 con el peso de cada posición', () => {
    // «AB»: 104 + 33·1 + 34·2 = 205 → 205 mod 103 = 102.
    expect(valoresCode128B('AB')).toEqual([104, 33, 34, 102])
  })

  it('el folio de una muestra mide 11 módulos por símbolo más 13 del cierre', () => {
    const folio = 'LAB-2026-12-0105-01'
    const anchos = anchosCode128B(folio)
    expect(anchos.reduce((t, a) => t + a, 0)).toBe(11 * (folio.length + 2) + 13)
    expect(anchos.length % 2).toBe(1) // empieza y termina en barra
  })

  it('rechaza caracteres fuera del juego B', () => {
    expect(() => anchosCode128B('Muestra ñ')).toThrow(/no válido/)
  })
})
