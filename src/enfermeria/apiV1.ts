/**
 * Somatometría contra maya-main (/api/v1/citas/{id}/somatometria, mvp1.yaml).
 *
 * Diferencias que se resuelven aquí:
 * - Las referencias son de cada cita (dependen de la edad y el sexo del paciente). La frecuencia respiratoria y la
 *   temperatura (etapa 4 de la historia clínica) son opcionales: se capturan si se toman.
 * - La talla va en centímetros (estaturaCm); la pantalla la captura en metros.
 * - El estado de cada valor viene como NORMAL o FUERA_DE_RANGO; se convierte en ALTO o BAJO comparando con su rango.
 */
import { api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp1'
import { calcularImc, type EstadoMedicion, type Medicion, type Referencia, type Signo, type SolicitudSignos, type VistaSomatometria } from './api'

type ReferenciasV1 = components['schemas']['ReferenciasSomatometria']
type RangoV1 = components['schemas']['RangoReferencia'] | null
type RegistroV1 = components['schemas']['RegistroSomatometria']
type ValorV1 = components['schemas']['ValorSomatometria']

function referencia(signo: Signo, nombre: string, unidad: string, campo: Referencia['campo'], rango: RangoV1, opcional = false): Referencia {
  return { signo, nombre, unidad, campo, minimo: rango?.minimo ?? null, maximo: rango?.maximo ?? null, opcional }
}

export async function referencias(citaId: number): Promise<Referencia[]> {
  const r = await api.get<ReferenciasV1>(`/api/v1/citas/${citaId}/somatometria/referencias`)
  const imc = r.imcMinimo !== null && r.imcMaximo !== null ? { minimo: r.imcMinimo, maximo: r.imcMaximo } : null
  return [
    referencia('PESO', 'Peso', 'kg', 'pesoKg', null),
    referencia('TALLA', 'Talla', 'm', 'tallaM', null),
    referencia('IMC', 'Índice de masa corporal', 'kg/m²', null, imc),
    referencia('PRESION_SISTOLICA', 'Presión sistólica', 'mmHg', 'sistolica', r.presionSistolicaMmHg),
    referencia('PRESION_DIASTOLICA', 'Presión diastólica', 'mmHg', 'diastolica', r.presionDiastolicaMmHg),
    referencia('FRECUENCIA_CARDIACA', 'Frecuencia cardiaca', 'lpm', 'frecuenciaCardiaca', r.frecuenciaCardiacaLpm),
    referencia('SATURACION_OXIGENO', 'Oxigenación (SpO₂)', '%', 'saturacionOxigeno', r.oxigenacionPorciento),
    referencia('FRECUENCIA_RESPIRATORIA', 'Frecuencia respiratoria', 'rpm', 'frecuenciaRespiratoria', r.frecuenciaRespiratoriaRpm ?? null, true),
    referencia('TEMPERATURA', 'Temperatura', '°C', 'temperatura', r.temperaturaC ?? null, true),
  ]
}

function estado(v: NonNullable<ValorV1>): EstadoMedicion {
  if (!v.rangoReferencia || !v.estado) return 'SIN_REFERENCIA'
  if (v.estado === 'NORMAL') return 'NORMAL'
  return v.valor < v.rangoReferencia.minimo ? 'BAJO' : 'ALTO'
}

function medicion(signo: Signo, nombre: string, v: ValorV1 | undefined): Medicion[] {
  if (!v) return []
  const rango = v.rangoReferencia ? `${v.rangoReferencia.minimo}–${v.rangoReferencia.maximo} ${v.unidad}` : null
  return [{ signo, nombre, valor: v.valor, unidad: v.unidad, referencia: rango, estado: estado(v) }]
}

export function deRegistro(r: RegistroV1): VistaSomatometria {
  const mediciones = [
    ...medicion('PESO', 'Peso', r.pesoKg),
    ...medicion('TALLA', 'Talla', r.estaturaCm),
    ...medicion('PRESION_SISTOLICA', 'Presión sistólica', r.presionSistolicaMmHg),
    ...medicion('PRESION_DIASTOLICA', 'Presión diastólica', r.presionDiastolicaMmHg),
    ...medicion('FRECUENCIA_CARDIACA', 'Frecuencia cardiaca', r.frecuenciaCardiacaLpm),
    ...medicion('SATURACION_OXIGENO', 'Oxigenación (SpO₂)', r.oxigenacionPorciento),
    ...medicion('FRECUENCIA_RESPIRATORIA', 'Frecuencia respiratoria', r.frecuenciaRespiratoriaRpm),
    ...medicion('TEMPERATURA', 'Temperatura', r.temperaturaC),
  ]
  const imc = r.pesoKg && r.estaturaCm ? (calcularImc(r.pesoKg.valor, r.estaturaCm.valor / 100) ?? 0) : 0
  // Mismo resumen que el backend actual ("TA 150/82 · FC 78 · FR 16 · Temp 36.5 °C · SpO₂ 97 % · Peso 74 kg · …").
  const partes = [
    r.presionSistolicaMmHg && r.presionDiastolicaMmHg && `TA ${r.presionSistolicaMmHg.valor}/${r.presionDiastolicaMmHg.valor}`,
    r.frecuenciaCardiacaLpm && `FC ${r.frecuenciaCardiacaLpm.valor}`,
    r.frecuenciaRespiratoriaRpm && `FR ${r.frecuenciaRespiratoriaRpm.valor}`,
    r.temperaturaC && `Temp ${r.temperaturaC.valor} °C`,
    r.oxigenacionPorciento && `SpO₂ ${r.oxigenacionPorciento.valor} %`,
    r.pesoKg && `Peso ${r.pesoKg.valor} kg`,
    r.estaturaCm && `Talla ${r.estaturaCm.valor / 100} m`,
    imc && `IMC ${imc}`,
  ].filter(Boolean)
  return {
    citaId: r.citaId,
    pacienteId: r.pacienteId,
    mediciones,
    imc,
    resumen: partes.join(' · '),
    fechaRegistro: r.registradaEn,
  }
}

export async function registrar(citaId: number, s: SolicitudSignos): Promise<VistaSomatometria> {
  const r = await api.put<RegistroV1>(`/api/v1/citas/${citaId}/somatometria`, {
    pesoKg: s.pesoKg,
    estaturaCm: Math.round(s.tallaM * 1000) / 10,
    presionSistolicaMmHg: s.sistolica,
    presionDiastolicaMmHg: s.diastolica,
    oxigenacionPorciento: s.saturacionOxigeno,
    frecuenciaCardiacaLpm: s.frecuenciaCardiaca,
    frecuenciaRespiratoriaRpm: s.frecuenciaRespiratoria ?? undefined,
    temperaturaC: s.temperatura ?? undefined,
  })
  return deRegistro(r)
}
