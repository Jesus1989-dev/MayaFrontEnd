import { api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp1'

export type GinecoV1 = components['schemas']['AntecedentesGinecoObstetricos']

/** Campos que captura el médico; en el formulario todo va como texto ('' = sin dato). */
export const CAMPOS_GINECO = [
  'menarcaEdad', 'ritmoMenstrual', 'fechaUltimaMenstruacion', 'inicioVidaSexualEdad',
  'gestas', 'partos', 'cesareas', 'abortos', 'anticoncepcion',
  'citologiaFecha', 'citologiaResultado', 'mastografiaFecha', 'mastografiaResultado', 'observaciones',
] as const
export type CampoGineco = (typeof CAMPOS_GINECO)[number]
export type TextosGineco = Record<CampoGineco, string>
const NUMERICOS: CampoGineco[] = ['menarcaEdad', 'inicioVidaSexualEdad', 'gestas', 'partos', 'cesareas', 'abortos']

export const aTextos = (g: GinecoV1): TextosGineco =>
  Object.fromEntries(CAMPOS_GINECO.map((c) => [c, g[c] === null || g[c] === undefined ? '' : String(g[c])])) as TextosGineco

const aEntrada = (t: TextosGineco) =>
  Object.fromEntries(
    CAMPOS_GINECO.map((c) => {
      const v = t[c].trim()
      return [c, v === '' ? null : NUMERICOS.includes(c) ? Number(v) : v]
    }),
  )

export const ginecoObstetricos = (pacienteId: number) =>
  api.get<GinecoV1>(`/api/v1/pacientes/${pacienteId}/antecedentes-gineco-obstetricos`)

export const guardarGinecoObstetricos = (pacienteId: number, t: TextosGineco) =>
  api.put<GinecoV1>(`/api/v1/pacientes/${pacienteId}/antecedentes-gineco-obstetricos`, aEntrada(t))

