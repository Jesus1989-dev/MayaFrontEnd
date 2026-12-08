/**
 * Code 128, juego B (ASCII 32–127), sin dependencias: suficiente para el folio de una muestra («LAB-2026-12-0105-01»).
 * Cada símbolo son 6 anchos (barra, espacio, barra, espacio, barra, espacio) que suman 11 módulos; el cierre lleva una
 * barra de 2 módulos más. El dígito verificador (módulo 103) hace que un lector rechace una lectura dañada.
 *
 * TODO(duda): validar con un lector físico antes de producción (en desarrollo no hay lector a la mano).
 */
export const PATRONES: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232',
]
export const INICIO_B = 104
export const CIERRE = '2331112'

/** Valores del símbolo (inicio B, datos, verificador), sin el cierre. Error si hay caracteres fuera de ASCII 32–127. */
export function valoresCode128B(texto: string): number[] {
  const datos = [...texto].map((c) => {
    const codigo = c.charCodeAt(0)
    if (codigo < 32 || codigo > 127) throw new Error(`Carácter no válido para Code 128 B: «${c}»`)
    return codigo - 32
  })
  const suma = datos.reduce((total, v, i) => total + v * (i + 1), INICIO_B)
  return [INICIO_B, ...datos, suma % 103]
}

/** Anchos de barras y espacios, alternados y empezando por barra, en módulos. */
export function anchosCode128B(texto: string): number[] {
  const patrones = [...valoresCode128B(texto).map((v) => PATRONES[v]), CIERRE]
  return patrones.join('').split('').map(Number)
}
