import { describe, expect, it } from 'vitest'
import { calcularEdad, datosDeCurp, entidadDeCurp, esCurpValida } from './curp'

describe('CURP', () => {
  it('acepta CURPs válidas sin importar mayúsculas ni espacios', () => {
    expect(esCurpValida('RUSM880314MDFZLR05')).toBe(true)
    expect(esCurpValida(' rusm880314mdfzlr05 ')).toBe(true)
    expect(esCurpValida('GOLA150301MDFMPNA0')).toBe(true)
  })

  it('rechaza dígito verificador, fecha o formato incorrectos', () => {
    expect(esCurpValida('RUSM880314MDFZLR04')).toBe(false)
    expect(esCurpValida('RUSM880230MDFZLR05')).toBe(false)
    expect(esCurpValida('RUSM880314MZZZLR05')).toBe(false)
    expect(esCurpValida('XXXXX')).toBe(false)
  })

  it('extrae fecha de nacimiento y sexo', () => {
    expect(datosDeCurp('RUSM880314MDFZLR05')).toEqual({ fechaNacimiento: '1988-03-14', sexo: 'MUJER' })
    expect(datosDeCurp('PECJ900712HDFRRN08')).toEqual({ fechaNacimiento: '1990-07-12', sexo: 'HOMBRE' })
    expect(datosDeCurp('GOLA150301MDFMPNA0')?.fechaNacimiento).toBe('2015-03-01')
    expect(datosDeCurp('invalida')).toBeNull()
  })

  it('propone la entidad de nacimiento según la clave de la CURP', () => {
    expect(entidadDeCurp('RUSM880314MDFZLR05', ['Ciudad de México', 'Jalisco'])).toBe('Ciudad de México')
    expect(entidadDeCurp('RUSM880314MDFZLR05', [])).toBe('Ciudad de México')
    expect(entidadDeCurp('RUSM880314MDFZLR05', ['Jalisco'])).toBeNull()
    expect(entidadDeCurp('invalida', [])).toBeNull()
  })
})

describe('calcularEdad', () => {
  const hoy = new Date(2026, 10, 30) // 30 nov 2026

  it('cuenta años cumplidos', () => {
    expect(calcularEdad('1988-03-14', hoy)).toBe(38)
    expect(calcularEdad('2008-11-30', hoy)).toBe(18)
    expect(calcularEdad('2008-12-01', hoy)).toBe(17)
  })

  it('devuelve null para fechas vacías, inválidas o futuras', () => {
    expect(calcularEdad('', hoy)).toBeNull()
    expect(calcularEdad('2027-01-01', hoy)).toBeNull()
  })
})
