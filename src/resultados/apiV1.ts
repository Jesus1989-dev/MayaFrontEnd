/**
 * Resultados y avisos del médico contra maya-main (mvp2.yaml y mvp3.yaml). Traduce a los tipos de resultados/api.ts.
 *
 * Diferencias que se resuelven aquí:
 * - No hay un endpoint "resultados del paciente": se arma con la **evidencia de cada cita** (la misma que usa la
 *   consulta), agrupada por cita. maya-main exige una nota con diagnóstico presuntivo para crear la solicitud, así que
 *   las citas con estudios salen de las notas firmadas del paciente.
 * - La evidencia mezcla laboratorio e imagen; aquí se juntan en un solo grupo por cita (la solicitud única que pidió
 *   producto) y se marcan con el `tipo` que espera la pantalla.
 * - Un estudio pendiente no trae folio: se muestra `#orden`; los validados se completan con el folio de la solicitud y,
 *   en laboratorio, con la interpretación del informe.
 * - Los avisos vienen en dos listas (`/avisos-laboratorio` y `/avisos-imagen`) y se marcan vistos uno por uno; la
 *   pantalla pedía "marcar los del paciente" en una sola llamada.
 * - La pregunta clínica vive en la solicitud y la evidencia de la cita no la expone: queda nula (el diagnóstico
 *   presuntivo sí, porque sale de la nota).
 */
import { api } from '../shared/api/cliente'
import type { components as Lab } from '../shared/api/v1/mvp2'
import type { components as Img } from '../shared/api/v1/mvp3'
import type { components as Pac } from '../shared/api/v1/mvp1'
import { deResultado } from '../laboratorio/apiV1'
import type { EstadoOrden } from '../laboratorio/api'
import type { PacienteResumen } from '../pacientes/api'
import type { Aviso, EstudioResultado, Resultados, SolicitudResultados } from './api'

type PacienteV1 = Pac['schemas']['Paciente']
/** Se tipa solo `contenido` (el `Pagina` del contrato lo declara `unknown[]` y la intersección lo deja sin tipo). */
type PaginaNotasV1 = { contenido?: Pac['schemas']['NotaSoapResumen'][] }
type NotaResumenV1 = Pac['schemas']['NotaSoapResumen']
type EvidenciaLabV1 = Lab['schemas']['EvidenciaLaboratorioCita']
type EvidenciaLabEstudioV1 = Lab['schemas']['EvidenciaEstudio']
type ResultadoLabV1 = Lab['schemas']['ResultadoLaboratorio']
type PaginaAvisosLabV1 = { contenido?: Lab['schemas']['AvisoLaboratorio'][] }
type PaginaAvisosImgV1 = { contenido?: Img['schemas']['AvisoImagen'][] }
type EvidenciaImgV1 = Img['schemas']['EvidenciaImagenCita']
type EvidenciaImgEstudioV1 = Img['schemas']['EvidenciaEstudioImagen']
type ResultadoImgV1 = Img['schemas']['ResultadoImagen']
type ResumenLabV1 = Lab['schemas']['ResumenResultadoLaboratorio']
type ResumenImgV1 = Img['schemas']['ResumenInformeImagen']

const ESTADO_LAB: Record<string, EstadoOrden> = {
  POR_REPROGRAMAR: 'POR_PROGRAMAR',
  POR_LLEGAR: 'POR_LLEGAR',
  LLEGO: 'EN_LABORATORIO',
  NO_SE_PRESENTO: 'NO_SE_PRESENTO',
  REALIZADA: 'VALIDADA',
}

const ESTADO_IMG: Record<string, EstadoOrden> = {
  POR_PROGRAMAR: 'POR_PROGRAMAR',
  POR_LLEGAR: 'POR_LLEGAR',
  LLEGO: 'EN_GABINETE',
  NO_SE_PRESENTO: 'NO_SE_PRESENTO',
  CANCELADA: 'CANCELADA',
  REALIZADO: 'REALIZADO',
  INFORME_FIRMADO: 'REALIZADO',
}

function dePaciente(p: PacienteV1): PacienteResumen {
  return {
    id: p.id,
    numeroExpediente: p.numeroExpediente,
    nombreCompleto: p.nombreCompleto,
    curp: p.curp,
    // maya-main identifica al paciente por su CURP: no hay NSS/ISSSTE en el contrato.
    tipoIdentificador: 'OTRO',
    identificador: p.curp,
    rfc: null,
    fechaNacimiento: p.fechaNacimiento,
    edad: p.edad ?? 0,
    sexo: p.sexo === 'INDETERMINADO' ? 'NO_BINARIO' : p.sexo,
    telefono: p.telefono ?? null,
    correo: p.correo,
    alergias: p.alergias ?? null,
    fotoArchivoId: p.tieneFoto ? `paciente:${p.id}` : null,
  }
}

async function deEvidenciaLab(e: EvidenciaLabEstudioV1): Promise<EstudioResultado> {
  const validado = e.estado === 'VALIDADO'
  // Solo los validados tienen informe con folio e interpretación. Si el informe no responde, la tarjeta sigue.
  const detalle = validado
    ? await api.get<ResultadoLabV1>(`/api/v1/ordenes-laboratorio/${e.ordenId}/resultado`).catch(() => null)
    : null
  return {
    ordenId: e.ordenId,
    folio: detalle?.folioSolicitud ?? `#${e.ordenId}`,
    tipo: 'LABORATORIO',
    estudio: e.estudio.nombre,
    estado: ESTADO_LAB[e.estadoOrden] ?? 'POR_LLEGAR',
    validado,
    validadoPor: e.firma?.firmadoPor.nombre ?? null,
    validadoEn: e.validadoEn ?? e.firma?.firmadoEn ?? null,
    resultados: (e.resultados ?? []).map(deResultado),
    interpretacion: detalle?.interpretacion || null,
    observaciones: null,
    hallazgos: null,
    conclusion: null,
  }
}

async function deEvidenciaImagen(e: EvidenciaImgEstudioV1): Promise<EstudioResultado> {
  const firmado = e.estado === 'FIRMADO'
  const detalle = firmado
    ? await api.get<ResultadoImgV1>(`/api/v1/ordenes-imagen/${e.ordenId}/informe`).catch(() => null)
    : null
  return {
    ordenId: e.ordenId,
    folio: detalle?.folioSolicitud ?? `#${e.ordenId}`,
    tipo: 'IMAGEN',
    estudio: e.estudio.nombre,
    estado: ESTADO_IMG[e.estadoOrden] ?? 'POR_LLEGAR',
    validado: firmado,
    validadoPor: e.firma?.firmadoPor.nombre ?? null,
    validadoEn: e.firma?.firmadoEn ?? null,
    resultados: [],
    interpretacion: null,
    observaciones: null,
    hallazgos: detalle?.hallazgos ?? e.hallazgos ?? null,
    conclusion: detalle?.conclusion ?? e.conclusion ?? null,
    motivoNoRealizado: e.motivoNoRealizado ?? null,
    modalidad: e.estudio.modalidad ?? null,
  }
}

/** Resultados del paciente agrupados por cita: una solicitud con sus estudios de laboratorio e imagen. */
export async function resultados(pacienteId: number): Promise<Resultados> {
  const [paciente, pagina, resumenLab, resumenImg] = await Promise.all([
    api.get<PacienteV1>(`/api/v1/pacientes/${pacienteId}`),
    api.get<PaginaNotasV1>(`/api/v1/pacientes/${pacienteId}/notas-soap?tamano=100`),
    api.get<{ contenido?: ResumenLabV1[] }>(`/api/v1/pacientes/${pacienteId}/resultados-laboratorio?tamano=100`).catch(() => ({ contenido: [] })),
    api.get<{ contenido?: ResumenImgV1[] }>(`/api/v1/pacientes/${pacienteId}/informes-imagen?tamano=100`).catch(() => ({ contenido: [] })),
  ])

  // Una nota vigente por cita (la corrección reemplaza a la original, que se descarta).
  const notas = (pagina.contenido ?? []).filter((n) => n.reemplazadaPorNotaId == null)
  const porCita = new Map<number, NotaResumenV1>()
  for (const nota of notas) {
    if (nota.citaId != null && !porCita.has(nota.citaId)) porCita.set(nota.citaId, nota)
  }

  const deNota = (
    await Promise.all(
      [...porCita].map(async ([citaId, nota]): Promise<SolicitudResultados | null> => {
        // 403 si la cita es de otro médico: entonces no tiene resultados que ver aquí.
        const [lab, imagen] = await Promise.all([
          api.get<EvidenciaLabV1>(`/api/v1/citas/${citaId}/evidencia-laboratorio`).catch(() => null),
          api.get<EvidenciaImgV1>(`/api/v1/citas/${citaId}/evidencia-imagen`).catch(() => null),
        ])
        const estudios = await Promise.all([
          ...(lab?.estudios ?? []).map(deEvidenciaLab),
          ...(imagen?.estudios ?? []).map(deEvidenciaImagen),
        ])
        if (estudios.length === 0) return null
        return {
          solicitudId: citaId,
          citaId,
          solicitadaEn: nota.creadaEn,
          diagnosticoPresuntivo: nota.diagnosticoPresuntivo
            ? {
                sistema: nota.diagnosticoPresuntivo.sistema,
                codigo: nota.diagnosticoPresuntivo.codigo,
                descripcion: nota.diagnosticoPresuntivo.descripcion,
              }
            : { sistema: 'CIE10', codigo: '', descripcion: '' },
          preguntaClinica: null,
          estudios,
        }
      }),
    )
  ).filter((s): s is SolicitudResultados => s !== null)

  // Los validados de citas sin nota (p. ej. los datos de ejemplo, que se cargan sin pasar por la consulta) no salen de
  // la evidencia: se toman del expediente y se agrupan por folio de solicitud, sin nota para el diagnóstico final.
  const yaEstan = new Set(deNota.flatMap((s) => s.estudios.map((e) => e.ordenId)))
  const huerfanos = await Promise.all([
    ...(resumenLab.contenido ?? []).filter((r) => !yaEstan.has(r.ordenId)).map(deResumenLab),
    ...(resumenImg.contenido ?? []).filter((r) => !yaEstan.has(r.ordenId)).map(deResumenImagen),
  ])
  const porFolio = new Map<string, { folio: string; estudios: EstudioResultado[] }>()
  for (const h of huerfanos) {
    const grupo = porFolio.get(h.folio) ?? { folio: h.folio, estudios: [] }
    grupo.estudios.push(h.estudio)
    porFolio.set(h.folio, grupo)
  }
  const solicitudes = [...deNota]
  let sintetico = 0
  for (const grupo of porFolio.values()) {
    const primero = grupo.estudios[0]
    solicitudes.push({
      solicitudId: -(++sintetico),
      citaId: 0,
      solicitadaEn: primero.validadoEn ?? '',
      diagnosticoPresuntivo: { sistema: 'CIE10', codigo: '', descripcion: '' },
      preguntaClinica: null,
      estudios: grupo.estudios,
    })
  }

  solicitudes.sort((a, b) => b.solicitadaEn.localeCompare(a.solicitadaEn))
  return { paciente: dePaciente(paciente), solicitudes }
}

async function deResumenLab(r: ResumenLabV1): Promise<{ folio: string; estudio: EstudioResultado }> {
  // El resumen no trae los valores: se piden al informe. Si el informe no responde, la tarjeta queda con el folio.
  const detalle = await api.get<ResultadoLabV1>(`/api/v1/ordenes-laboratorio/${r.ordenId}/resultado`).catch(() => null)
  return {
    folio: r.folioSolicitud,
    estudio: {
      ordenId: r.ordenId,
      folio: r.folioSolicitud,
      tipo: 'LABORATORIO',
      estudio: r.estudio.nombre,
      estado: 'VALIDADA',
      validado: true,
      validadoPor: detalle?.firma.firmadoPor.nombre ?? null,
      validadoEn: detalle?.firma.firmadoEn ?? r.validadoEn,
      resultados: (detalle?.resultados ?? []).map(deResultado),
      interpretacion: detalle?.interpretacion || null,
      observaciones: null,
      hallazgos: null,
      conclusion: null,
    },
  }
}

async function deResumenImagen(r: ResumenImgV1): Promise<{ folio: string; estudio: EstudioResultado }> {
  const detalle = await api.get<ResultadoImgV1>(`/api/v1/ordenes-imagen/${r.ordenId}/informe`).catch(() => null)
  return {
    folio: r.folioSolicitud,
    estudio: {
      ordenId: r.ordenId,
      folio: r.folioSolicitud,
      tipo: 'IMAGEN',
      estudio: r.estudio.nombre,
      estado: 'REALIZADO',
      validado: true,
      validadoPor: r.firma.firmadoPor.nombre,
      validadoEn: r.firma.firmadoEn,
      resultados: [],
      interpretacion: null,
      observaciones: null,
      hallazgos: detalle?.hallazgos ?? null,
      conclusion: r.conclusion,
      modalidad: r.estudio.modalidad ?? null,
    },
  }
}

/** Los avisos de las dos áreas, como una sola bandeja. */
/** Texto del aviso en «Resultados nuevos» según su tipo. */
/** Motivo del catálogo de maya-main en palabras (agrupa como el backend: reactivos e insumos, descompuesto y mantenimiento). */
const MOTIVO_LAB: Record<string, string> = {
  SIN_INSUMOS: 'Sin reactivos o insumos',
  EQUIPO_DESCOMPUESTO: 'Equipo descompuesto o en mantenimiento',
  OTRO_EQUIPO: 'Otro',
  NO_CUMPLIO_INDICACIONES: 'No cumplió indicaciones (ayuno o preparación)',
  NO_EN_CONDICIONES: 'No llegó en condiciones (p. ej. enfermo)',
  OTRO_PACIENTE: 'Otro',
}

/**
 * «Paciente: No cumplió indicaciones…» del evento «no procede» de laboratorio, como en imagen (revisión del 06/12: el
 * aviso al médico no decía el motivo). Con «Otro», las observaciones.
 */
export function motivoEventoLab(
  evento: { tipo: string; motivo: string; observaciones?: string | null } | null | undefined,
): string | null {
  if (!evento) return null
  const quien = evento.tipo === 'PACIENTE' ? 'Paciente' : 'Equipo médico'
  const motivo = MOTIVO_LAB[evento.motivo] ?? evento.motivo
  const detalle = motivo === 'Otro' && evento.observaciones ? evento.observaciones : motivo
  return `${quien}: ${detalle}`
}

export function textoAviso(tipo: string, estudio: string, listo: string, motivo?: string | null): string {
  if (tipo === 'NO_PROCEDE') return `No procede: ${estudio}${motivo ? ` (${motivo})` : ''}`
  if (tipo === 'SIN_HORARIO') return `Sin horario disponible: ${estudio}`
  return `${listo}: ${estudio}`
}

export async function avisos(): Promise<Aviso[]> {
  const [lab, imagen] = await Promise.all([
    api.get<PaginaAvisosLabV1>('/api/v1/avisos-laboratorio?tamano=100'),
    api.get<PaginaAvisosImgV1>('/api/v1/avisos-imagen?tamano=100'),
  ])
  return [
    ...(lab.contenido ?? []).map((a) => ({
      id: a.id,
      pacienteId: a.paciente.id,
      paciente: a.paciente.nombre,
      expediente: a.paciente.numeroExpediente,
      ordenId: a.ordenId,
      texto: textoAviso(a.tipo, a.estudio.nombre, 'Resultado listo', motivoEventoLab(a.evento)),
      creadoEn: a.fecha,
    })),
    ...(imagen.contenido ?? []).map((a) => ({
      id: a.id,
      pacienteId: a.paciente.id,
      paciente: a.paciente.nombre,
      expediente: a.paciente.numeroExpediente,
      ordenId: a.ordenId,
      texto: textoAviso(a.tipo, a.estudio.nombre, 'Informe listo', a.motivo),
      creadoEn: a.fecha,
    })),
  ]
}

/** Marca vistos los avisos de ese paciente (maya-main los marca uno por uno). */
export async function marcarLeidos(pacienteId: number): Promise<void> {
  const [lab, imagen] = await Promise.all([
    api.get<PaginaAvisosLabV1>('/api/v1/avisos-laboratorio?tamano=100'),
    api.get<PaginaAvisosImgV1>('/api/v1/avisos-imagen?tamano=100'),
  ])
  const labIds = (lab.contenido ?? []).filter((a) => a.paciente.id === pacienteId).map((a) => a.id)
  const imagenIds = (imagen.contenido ?? []).filter((a) => a.paciente.id === pacienteId).map((a) => a.id)
  await Promise.all([
    ...labIds.map((id) => api.post<void>(`/api/v1/avisos-laboratorio/${id}/visto`)),
    ...imagenIds.map((id) => api.post<void>(`/api/v1/avisos-imagen/${id}/visto`)),
  ])
}
