// Mismo algoritmo que backend/.../patients/Curp.java, para validar mientras se escribe.

const FORMATO = new RegExp(
  '^[A-Z][AEIOUX][A-Z]{2}\\d{6}[HMX]' +
    '(AS|BC|BS|CC|CL|CM|CS|CH|DF|DG|GT|GR|HG|JC|MC|MN|MS|NT|NL|OC|PL|QT|QR|SP|SL|SR|TC|TS|TL|VZ|YN|ZS|NE)' +
    '[B-DF-HJ-NP-TV-Z]{3}[A-Z\\d]\\d$',
)
const DICCIONARIO = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'

export type Sexo = 'MUJER' | 'HOMBRE' | 'NO_BINARIO'

const SEXO_POR_LETRA: Record<string, Sexo> = { M: 'MUJER', H: 'HOMBRE', X: 'NO_BINARIO' }

export function normalizarCurp(texto: string): string {
  return texto.trim().toUpperCase()
}

function fechaIso(curp: string): string | null {
  const siglo = /\d/.test(curp[16]) ? 1900 : 2000
  const anio = siglo + Number(curp.slice(4, 6))
  const mes = Number(curp.slice(6, 8))
  const dia = Number(curp.slice(8, 10))
  const fecha = new Date(anio, mes - 1, dia)
  if (fecha.getFullYear() !== anio || fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) return null
  return `${anio}-${curp.slice(6, 8)}-${curp.slice(8, 10)}`
}

function digitoVerificador(curp: string): number {
  let suma = 0
  for (let i = 0; i < 17; i++) suma += DICCIONARIO.indexOf(curp[i]) * (18 - i)
  return (10 - (suma % 10)) % 10
}

export function esCurpValida(texto: string): boolean {
  const curp = normalizarCurp(texto)
  return FORMATO.test(curp) && fechaIso(curp) !== null && digitoVerificador(curp) === Number(curp[17])
}

export function datosDeCurp(texto: string): { fechaNacimiento: string; sexo: Sexo } | null {
  if (!esCurpValida(texto)) return null
  const curp = normalizarCurp(texto)
  return { fechaNacimiento: fechaIso(curp)!, sexo: SEXO_POR_LETRA[curp[10]] }
}

/**
 * Nombres con que cada clave RENAPO (posiciones 12-13 de la CURP) aparece en el catálogo de entidades. Se incluyen
 * los nombres de maya-main y los del backend viejo, porque difieren en Coahuila, México, Michoacán y Veracruz.
 */
const ENTIDADES_POR_CLAVE: Record<string, string[]> = {
  AS: ['Aguascalientes'],
  BC: ['Baja California'],
  BS: ['Baja California Sur'],
  CC: ['Campeche'],
  CL: ['Coahuila de Zaragoza', 'Coahuila'],
  CM: ['Colima'],
  CS: ['Chiapas'],
  CH: ['Chihuahua'],
  DF: ['Ciudad de México'],
  DG: ['Durango'],
  GT: ['Guanajuato'],
  GR: ['Guerrero'],
  HG: ['Hidalgo'],
  JC: ['Jalisco'],
  MC: ['México', 'Estado de México'],
  MN: ['Michoacán de Ocampo', 'Michoacán'],
  MS: ['Morelos'],
  NT: ['Nayarit'],
  NL: ['Nuevo León'],
  OC: ['Oaxaca'],
  PL: ['Puebla'],
  QT: ['Querétaro'],
  QR: ['Quintana Roo'],
  SP: ['San Luis Potosí'],
  SL: ['Sinaloa'],
  SR: ['Sonora'],
  TC: ['Tabasco'],
  TS: ['Tamaulipas'],
  TL: ['Tlaxcala'],
  VZ: ['Veracruz de Ignacio de la Llave', 'Veracruz'],
  YN: ['Yucatán'],
  ZS: ['Zacatecas'],
  NE: ['Nacido en el extranjero'],
}

/**
 * Entidad de nacimiento que propone la CURP, como nombre del catálogo cargado. Si el catálogo aún no llegó, regresa
 * el nombre oficial para que el selector lo tome cuando se llene.
 */
export function entidadDeCurp(texto: string, catalogo: readonly string[]): string | null {
  if (!esCurpValida(texto)) return null
  const nombres = ENTIDADES_POR_CLAVE[normalizarCurp(texto).slice(11, 13)] ?? []
  return nombres.find((nombre) => catalogo.includes(nombre)) ?? (catalogo.length === 0 ? nombres[0] : null)
}

/** Años cumplidos a la fecha `hoy`. Null si la fecha falta, es inválida o es futura. */
export function calcularEdad(fechaIsoNacimiento: string, hoy: Date = new Date()): number | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaIsoNacimiento)
  if (!partes) return null
  const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])]
  let edad = hoy.getFullYear() - anio
  const aunNoCumple = hoy.getMonth() + 1 < mes || (hoy.getMonth() + 1 === mes && hoy.getDate() < dia)
  if (aunNoCumple) edad--
  return edad < 0 ? null : edad
}

export function formatearFecha(fechaIsoTexto: string): string {
  const [anio, mes, dia] = fechaIsoTexto.split('-')
  return `${dia}/${mes}/${anio}`
}
