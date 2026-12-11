import type { Antecedentes, AntecedentesDetalle } from './api'

type Heredo = NonNullable<AntecedentesDetalle['heredofamiliares']>
export type Familiar = NonNullable<Heredo['familiares']>[number]
export type Padecimiento = NonNullable<Heredo['padecimientos']>[number]['padecimiento']

/** Casillas de antecedentes heredofamiliares (Angie, 08/12): al marcar una se abre su explicación. */
export const PADECIMIENTOS: { valor: Padecimiento; etiqueta: string }[] = [
  { valor: 'DIABETES', etiqueta: 'Diabetes' },
  { valor: 'HIPERTENSION', etiqueta: 'Hipertensión arterial' },
  { valor: 'CANCER', etiqueta: 'Cáncer' },
  { valor: 'CARDIOPATIA', etiqueta: 'Cardiopatía' },
  { valor: 'NEFROPATIA', etiqueta: 'Enfermedad renal' },
  { valor: 'OBESIDAD', etiqueta: 'Obesidad' },
  { valor: 'TIROIDES', etiqueta: 'Enfermedad tiroidea' },
  { valor: 'ASMA', etiqueta: 'Asma o alergias' },
  { valor: 'NEUROLOGICA', etiqueta: 'Epilepsia o enfermedad neurológica' },
  { valor: 'MENTAL', etiqueta: 'Enfermedad mental' },
  { valor: 'GENETICA', etiqueta: 'Enfermedad genética o congénita' },
  { valor: 'OTRO', etiqueta: 'Otro' },
]

/** Casillas de personales patológicos y no patológicos: cada una abre su campo. */
export const PATOLOGICOS = [
  { campo: 'enfermedades', etiqueta: 'Enfermedades previas' },
  { campo: 'cirugias', etiqueta: 'Cirugías' },
  { campo: 'traumatismos', etiqueta: 'Traumatismos' },
  { campo: 'hospitalizaciones', etiqueta: 'Hospitalizaciones' },
  { campo: 'transfusiones', etiqueta: 'Transfusiones' },
  { campo: 'adicciones', etiqueta: 'Adicciones' },
] as const

export const NO_PATOLOGICOS = [
  { campo: 'higiene', etiqueta: 'Hábitos higiénicos' },
  { campo: 'tabaquismo', etiqueta: 'Tabaquismo' },
  { campo: 'alcoholismo', etiqueta: 'Alcohol' },
  { campo: 'actividadFisica', etiqueta: 'Actividad física' },
  { campo: 'alimentacion', etiqueta: 'Alimentación' },
  { campo: 'vacunacion', etiqueta: 'Vacunación' },
  { campo: 'vivienda', etiqueta: 'Vivienda' },
] as const

/**
 * Detalle para el formulario: el guardado o, si los antecedentes se capturaron solo como texto, ese texto en las notas
 * de cada grupo (así no se pierde lo anterior).
 */
export function detalleInicial(a: Antecedentes): AntecedentesDetalle {
  if (a.detalle) return { ...a.detalle, heredofamiliares: { padecimientos: [], ...a.detalle.heredofamiliares } }
  return {
    heredofamiliares: { negados: false, padecimientos: [], familiares: [], notas: a.heredofamiliares || null },
    patologicos: { negados: false, notas: a.personalesPatologicos || null },
    noPatologicos: { notas: a.personalesNoPatologicos || null },
  }
}
