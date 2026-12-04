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
