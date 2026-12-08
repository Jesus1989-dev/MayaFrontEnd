import { api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp1'

/**
 * Historia clínica por consulta (plan de historia clínica, etapas 2, 4 y 5): cada sección se guarda por cita y se cierra
 * al firmar la nota (una nota de corrección la reabre).
 */
export type InterrogatorioV1 = components['schemas']['Interrogatorio']
export type InterrogatorioRespuesta = components['schemas']['InterrogatorioRespuesta']
export type Sistema = NonNullable<InterrogatorioV1['sistemasConHallazgos']>[number]['sistema']

export const SISTEMAS: { valor: Sistema; etiqueta: string }[] = [
  { valor: 'CARDIOVASCULAR', etiqueta: 'Cardiovascular' },
  { valor: 'RESPIRATORIO', etiqueta: 'Respiratorio' },
  { valor: 'DIGESTIVO', etiqueta: 'Digestivo' },
  { valor: 'GENITOURINARIO', etiqueta: 'Genitourinario' },
  { valor: 'ENDOCRINO', etiqueta: 'Endocrino' },
  { valor: 'NERVIOSO', etiqueta: 'Nervioso' },
  { valor: 'MUSCULOESQUELETICO', etiqueta: 'Musculoesquelético' },
  { valor: 'PIEL_ANEXOS', etiqueta: 'Piel y anexos' },
  { valor: 'HEMATOLOGICO', etiqueta: 'Hematológico' },
  { valor: 'PSIQUICO', etiqueta: 'Psíquico' },
  { valor: 'ORGANOS_SENTIDOS', etiqueta: 'Órganos de los sentidos' },
]

export const interrogatorio = (citaId: number) => api.get<InterrogatorioRespuesta>(`/api/v1/citas/${citaId}/interrogatorio`)

export const guardarInterrogatorio = (citaId: number, datos: InterrogatorioV1) =>
  api.put<InterrogatorioRespuesta>(`/api/v1/citas/${citaId}/interrogatorio`, datos)

export type Textos = {
  fuente: '' | 'DIRECTO' | 'INDIRECTO' | 'MIXTO'
  informanteNombre: string
  informanteParentesco: string
  inicio: string
  evolucion: string
  sintomas: string
  tratamientosPrevios: string
  estadoActual: string
  /** Sistemas con alteraciones y su hallazgo; los que no están quedan «sin alteraciones». */
  hallazgos: Partial<Record<Sistema, string>>
}

export const deRespuesta = (r: InterrogatorioRespuesta): Textos => {
  const i = r.interrogatorio
  return {
    fuente: (i?.fuente ?? '') as Textos['fuente'],
    informanteNombre: i?.informanteNombre ?? '',
    informanteParentesco: i?.informanteParentesco ?? '',
    inicio: i?.inicio ?? '',
    evolucion: i?.evolucion ?? '',
    sintomas: i?.sintomas ?? '',
    tratamientosPrevios: i?.tratamientosPrevios ?? '',
    estadoActual: i?.estadoActual ?? '',
    hallazgos: Object.fromEntries((i?.sistemasConHallazgos ?? []).map((h) => [h.sistema, h.hallazgo])),
  }
}

export const aEntrada = (t: Textos): InterrogatorioV1 => ({
  fuente: t.fuente || null,
  informanteNombre: t.fuente && t.fuente !== 'DIRECTO' ? t.informanteNombre : null,
  informanteParentesco: t.fuente && t.fuente !== 'DIRECTO' ? t.informanteParentesco : null,
  inicio: t.inicio,
  evolucion: t.evolucion,
  sintomas: t.sintomas,
  tratamientosPrevios: t.tratamientosPrevios,
  estadoActual: t.estadoActual,
  sistemasConHallazgos: SISTEMAS.filter((s) => t.hallazgos[s.valor] !== undefined).map((s) => ({
    sistema: s.valor,
    hallazgo: t.hallazgos[s.valor] ?? '',
  })),
})


// ── Exploración física (etapa 4) ──
export type ExploracionV1 = components['schemas']['ExploracionFisica']
export type ExploracionRespuesta = components['schemas']['ExploracionFisicaRespuesta']
export type Segmento = NonNullable<ExploracionV1['segmentosConHallazgos']>[number]['segmento']

export const SEGMENTOS: { valor: Segmento; etiqueta: string }[] = [
  { valor: 'CABEZA', etiqueta: 'Cabeza' },
  { valor: 'CUELLO', etiqueta: 'Cuello' },
  { valor: 'TORAX', etiqueta: 'Tórax' },
  { valor: 'ABDOMEN', etiqueta: 'Abdomen' },
  { valor: 'EXTREMIDADES', etiqueta: 'Extremidades' },
  { valor: 'GENITALES', etiqueta: 'Genitales' },
  { valor: 'NEUROLOGICO', etiqueta: 'Neurológico' },
]

export type TextosExploracion = { habitus: string; genitalesExplorados: boolean; hallazgos: Partial<Record<Segmento, string>> }

export const deExploracion = (r: ExploracionRespuesta): TextosExploracion => ({
  habitus: r.exploracion?.habitusExterior ?? '',
  genitalesExplorados: r.exploracion?.genitalesExplorados ?? false,
  hallazgos: Object.fromEntries((r.exploracion?.segmentosConHallazgos ?? []).map((h) => [h.segmento, h.hallazgo])),
})

/** Los genitales no explorados no llevan hallazgo; los demás segmentos sin hallazgo quedan «normales». */
export const aExploracion = (t: TextosExploracion): ExploracionV1 => ({
  habitusExterior: t.habitus,
  genitalesExplorados: t.genitalesExplorados,
  segmentosConHallazgos: SEGMENTOS.filter((s) => t.hallazgos[s.valor] !== undefined && (s.valor !== 'GENITALES' || t.genitalesExplorados)).map(
    (s) => ({ segmento: s.valor, hallazgo: t.hallazgos[s.valor] ?? '' }),
  ),
})

export const exploracion = (citaId: number) => api.get<ExploracionRespuesta>(`/api/v1/citas/${citaId}/exploracion-fisica`)

export const guardarExploracion = (citaId: number, datos: ExploracionV1) =>
  api.put<ExploracionRespuesta>(`/api/v1/citas/${citaId}/exploracion-fisica`, datos)

// ── Pronóstico e indicación terapéutica (etapa 5) ──
export type PronosticoV1 = components['schemas']['PronosticoTratamiento']
export type PronosticoRespuesta = components['schemas']['PronosticoTratamientoRespuesta']
export type MedicamentoV1 = NonNullable<PronosticoV1['medicamentos']>[number]

export const VIAS: { valor: NonNullable<MedicamentoV1['via']>; etiqueta: string }[] = [
  { valor: 'ORAL', etiqueta: 'Oral' },
  { valor: 'SUBLINGUAL', etiqueta: 'Sublingual' },
  { valor: 'INTRAMUSCULAR', etiqueta: 'Intramuscular' },
  { valor: 'INTRAVENOSA', etiqueta: 'Intravenosa' },
  { valor: 'SUBCUTANEA', etiqueta: 'Subcutánea' },
  { valor: 'TOPICA', etiqueta: 'Tópica' },
  { valor: 'INHALADA', etiqueta: 'Inhalada' },
  { valor: 'OFTALMICA', etiqueta: 'Oftálmica' },
  { valor: 'OTICA', etiqueta: 'Ótica' },
  { valor: 'NASAL', etiqueta: 'Nasal' },
  { valor: 'RECTAL', etiqueta: 'Rectal' },
  { valor: 'VAGINAL', etiqueta: 'Vaginal' },
  { valor: 'OTRA', etiqueta: 'Otra' },
]

export const PRONOSTICOS: { valor: NonNullable<PronosticoV1['pronosticoVida']>; etiqueta: string }[] = [
  { valor: 'BUENO', etiqueta: 'Bueno' },
  { valor: 'RESERVADO', etiqueta: 'Reservado' },
  { valor: 'MALO', etiqueta: 'Malo' },
]

/** Lo guardado, o vacío; los medicamentos sin nada escrito no se mandan. */
export const dePronostico = (r: PronosticoRespuesta): Required<PronosticoV1> => ({
  pronosticoVida: r.pronosticoTratamiento?.pronosticoVida ?? null,
  pronosticoFuncion: r.pronosticoTratamiento?.pronosticoFuncion ?? null,
  comentarioPronostico: r.pronosticoTratamiento?.comentarioPronostico ?? '',
  medicamentos: r.pronosticoTratamiento?.medicamentos ?? [],
  medidasGenerales: r.pronosticoTratamiento?.medidasGenerales ?? '',
})

export const aPronostico = (p: Required<PronosticoV1>): PronosticoV1 => ({
  ...p,
  medicamentos: p.medicamentos.filter((m) => [m.medicamento, m.dosis, m.periodicidad, m.duracion].some((x) => x && x.trim())),
})

export const pronostico = (citaId: number) => api.get<PronosticoRespuesta>(`/api/v1/citas/${citaId}/pronostico-tratamiento`)

export const guardarPronostico = (citaId: number, datos: PronosticoV1) =>
  api.put<PronosticoRespuesta>(`/api/v1/citas/${citaId}/pronostico-tratamiento`, datos)
