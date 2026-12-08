/**
 * Imagenología contra maya-main (mvp3.yaml): llegadas de gabinete, salas, agenda del radiólogo, «no procede»,
 * realizado, estudio e informe. Traduce a los tipos de gabinete/api.ts.
 *
 * Diferencias que se resuelven aquí:
 * - El posible duplicado es un booleano; «llegada aunque duplicado» primero registra «Confirmado con el médico».
 * - «En sala» es una marca de la orden (enSala), no un estado: la orden sigue en LLEGO.
 * - Las salas y su estado salen de GET /salas-imagen; fuera de servicio, no reciben estudios nuevos.
 * - Imágenes: mientras no se conecte el PACS real, la adquisición es simulada y el visor propio muestra imágenes de
 *   ejemplo de la modalidad (\`imagenesEjemplo.ts\`); también se ofrece el visor del PACS (\`enlaceVisor\`). Sin PACS no
 *   se puede firmar (como en maya-main).
 * - El informe no tiene borrador en maya-main: «guardar» solo queda en el borrador local; firmar lo manda completo.
 */
import type { MotivoFueraDeServicio } from '../shared/equipos/motivos'
import { ApiError, api } from '../shared/api/cliente'
import { seriesDeEjemplo } from './imagenesEjemplo'
import type { components } from '../shared/api/v1/mvp3'
import type { DatosNoProcede } from '../shared/noProcede/noProcede'
import type { EstadoOrden } from '../laboratorio/api'
import type { Prioridad } from '../solicitud/api'
import type {
  AccionRecepcion,
  AgendaEspecialista,
  EstadoSala,
  FilaGabinete,
  LlegadasGabinete,
  Modalidad,
  Serie,
  TextoInforme,
  VistaEstudio,
  VistaInforme,
  VistaSala,
} from './api'

type HoyV1 = components['schemas']['OrdenesImagenHoy']
type FilaV1 = components['schemas']['OrdenImagenHoy']
type TrabajoV1 = components['schemas']['TrabajoImagen']
type DetalleV1 = components['schemas']['DetalleOrdenImagen']
type InformeV1 = components['schemas']['InformeImagen']

const dos = (n: number) => String(n).padStart(2, '0')
const horaLocal = (m: string | null | undefined) => {
  if (!m) return null
  const d = new Date(m)
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`
}
const hoyIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

const ESTADO: Record<string, EstadoOrden> = {
  POR_PROGRAMAR: 'POR_PROGRAMAR',
  POR_LLEGAR: 'POR_LLEGAR',
  LLEGO: 'EN_GABINETE',
  NO_SE_PRESENTO: 'NO_SE_PRESENTO',
  CANCELADA: 'CANCELADA',
  REALIZADO: 'REALIZADO',
  INFORME_FIRMADO: 'VALIDADA',
}

/** «Confirmar llegada a la sala»: el especialista recibe al paciente que ya llegó (POST /ordenes-imagen/{id}/en-sala). */
export async function confirmarEnSala(orden: number): Promise<void> {
  await api.post(`/api/v1/ordenes-imagen/${orden}/en-sala`, {})
}

export function deFila(o: FilaV1): FilaGabinete {
  return {
    ordenId: o.id,
    folio: o.folioSolicitud,
    hora: horaLocal(o.hora),
    pacienteId: o.paciente.id,
    paciente: o.paciente.nombre,
    expediente: o.paciente.numeroExpediente,
    curp: '',
    identificador: '',
    rfc: null,
    estudio: o.estudio.nombre,
    modalidad: o.estudio.modalidad as Modalidad,
    sala: o.sala.codigo,
    estado: ESTADO[o.estado] ?? 'POR_LLEGAR',
    enSala: o.enSala,
    posibleDuplicado: o.posibleDuplicado ? { folio: null, estudio: o.estudio.nombre, fecha: null, estado: null } : null,
    medico: o.medico.nombre,
    // Revisión del 07/12: maya-main ya manda la prioridad en la agenda del día; antes salían todas «ordinarias».
    prioridad: o.prioridad as Prioridad,
    motivoUrgencia: o.motivoUrgencia ?? null,
    asistenciaConfirmada: false,
  }
}

const hoy = (fecha?: string) => api.get<HoyV1>(`/api/v1/ordenes-imagen/hoy${fecha ? `?fecha=${fecha}` : ''}`)

export async function llegadas(): Promise<LlegadasGabinete> {
  const r = await hoy()
  return { fecha: hoyIso(), pendientes: r.pendientesDeLlegada, filas: r.ordenes.map((o) => deFila(o)) }
}

export async function accionRecepcion(orden: number, accion: AccionRecepcion, aunqueDuplicado?: boolean): Promise<void> {
  if (accion === 'llegada') {
    if (aunqueDuplicado) {
      await api.post(`/api/v1/ordenes-imagen/${orden}/confirmacion-duplicado`, { motivo: 'Confirmado con el médico.' })
    }
    await api.post('/api/v1/ordenes-imagen/llegadas', { ordenesIds: [orden] })
  } else if (accion === 'no-show') {
    await api.post('/api/v1/ordenes-imagen/no-presentados', { ordenesIds: [orden] })
  } else if (accion === 'cancelar') {
    await api.post(`/api/v1/ordenes-imagen/${orden}/cancelacion`, { motivo: 'Posible duplicado: cancelada por imagenología.' })
  } else {
    // Reprogramar se hace en «Programar estudios».
    throw new ApiError(400, 'VALIDACION', 'Reprograma la orden desde «Programar estudios».')
  }
}

// Códigos DICOM de la sala (DX, CT) y los cortos de los ejemplos (RX, TC).
const NOMBRES: Record<string, string> = { US: 'Ultrasonido', RX: 'Rayos X', DX: 'Rayos X', CR: 'Rayos X', TC: 'Tomografía', CT: 'Tomografía' }

type SalaV1 = components['schemas']['SalaConEstado']

export function deSala(s: SalaV1): VistaSala {
  const modalidad = s.modalidad ?? ''
  return {
    id: s.id,
    clave: s.codigo,
    modalidad: modalidad as Modalidad,
    modalidadNombre: NOMBRES[modalidad] ?? modalidad,
    equipo: s.nombre,
    estado: s.estado,
    estudiosHoy: s.estudiosHoy,
    fija: s.fija,
    motivo: s.motivo,
    observaciones: s.observaciones,
    desde: s.desde,
  }
}

export async function salas(): Promise<VistaSala[]> {
  return (await api.get<SalaV1[]>('/api/v1/salas-imagen')).map(deSala)
}

/** Fuera de servicio, con su motivo (y observaciones con «Otro»); lo cambia el especialista en imagen. */
export async function cambiarSala(
  id: number,
  estado: EstadoSala,
  motivo?: MotivoFueraDeServicio,
  observaciones?: string,
): Promise<VistaSala> {
  return deSala(await api.put<SalaV1>(`/api/v1/salas-imagen/${id}/estado`, { estado, motivo, observaciones }))
}

/** Todas las páginas del trabajo pendiente (de 100 en 100, hasta 20): con mucho trabajo, la primera no basta. */
async function trabajoImagen(): Promise<{ contenido: TrabajoV1[] }> {
  const contenido: TrabajoV1[] = []
  for (let pagina = 0; pagina < 20; pagina++) {
    const r = await api.get<{ contenido?: TrabajoV1[]; totalPaginas?: number }>(`/api/v1/trabajo-imagen?tamano=100&pagina=${pagina}`)
    contenido.push(...(r.contenido ?? []))
    if (pagina + 1 >= (r.totalPaginas ?? 1)) break
  }
  return { contenido }
}

/**
 * Agenda del especialista de un día (hoy si no se indica; revisión del 07/12: no veía un estudio programado para mañana).
 * Solo la de hoy suma los estudios realizados de otros días que siguen por interpretar.
 */
export async function agendaEspecialista(fecha?: string): Promise<AgendaEspecialista> {
  const dia = fecha || hoyIso()
  const esHoy = dia === hoyIso()
  const [r, trabajo] = await Promise.all([
    hoy(esHoy ? undefined : dia),
    esHoy ? trabajoImagen().catch(() => ({ contenido: [] as TrabajoV1[] })) : Promise.resolve({ contenido: [] as TrabajoV1[] }),
  ])
  const filas = r.ordenes.filter((o) => o.estado !== 'CANCELADA' && o.estado !== 'NO_SE_PRESENTO').map(deFila)
  // Estudios realizados de otros días que siguen por interpretar.
  for (const t of trabajo.contenido ?? []) {
    if (filas.some((f) => f.ordenId === t.ordenId)) continue
    filas.push({
      ordenId: t.ordenId,
      folio: t.folioSolicitud,
      hora: horaLocal(t.fechaHora),
      pacienteId: t.paciente.id,
      paciente: t.paciente.nombre,
      expediente: t.paciente.numeroExpediente,
      curp: '',
      identificador: '',
      rfc: null,
      estudio: t.estudio.nombre,
      modalidad: t.estudio.modalidad as Modalidad,
      sala: t.sala.codigo,
      estado: ESTADO[t.estado] ?? 'REALIZADO',
      enSala: false,
      posibleDuplicado: null,
      medico: '',
      prioridad: t.prioridad as Prioridad,
      motivoUrgencia: null,
      asistenciaConfirmada: false,
    })
  }
  return {
    fecha: dia,
    modalidades: ['US', 'RX', 'TC'],
    pendientes: filas.filter((f) => f.estado === 'EN_GABINETE' && !f.enSala).length,
    filas,
  }
}

export async function noProcede(orden: number, d: DatosNoProcede): Promise<void> {
  await api.post(`/api/v1/ordenes-imagen/${orden}/no-procede`, {
    causa: d.causa === 'EQUIPO' ? 'EQUIPO_MEDICO' : 'PACIENTE',
    motivo: d.motivo,
    observaciones: d.observaciones?.trim() || undefined,
  })
}

export async function realizado(orden: number): Promise<void> {
  await api.post(`/api/v1/ordenes-imagen/${orden}/realizado`)
}

function deInforme(i: InformeV1): VistaInforme {
  return {
    hallazgos: i.hallazgos,
    conclusion: i.conclusion,
    estado: 'FIRMADO',
    especialista: i.firma.firmadoPor.nombre,
    actualizadoEn: i.firma.firmadoEn,
    firmadoEn: i.firma.firmadoEn,
  }
}

export async function estudio(id: number): Promise<VistaEstudio & { enlaceVisor: string | null; pacsDisponible: boolean }> {
  const d = await api.get<DetalleV1>(`/api/v1/ordenes-imagen/${id}`)
  return {
    ordenId: d.id,
    folio: d.folio,
    pacienteId: d.paciente.id,
    paciente: d.paciente.nombre,
    expediente: d.paciente.numeroExpediente,
    fotoArchivoId: null,
    estudio: d.estudio.nombre,
    modalidad: d.estudio.modalidad as Modalidad,
    sala: d.sala.codigo,
    fecha: d.fechaHora,
    estado: ESTADO[d.estado] ?? 'REALIZADO',
    medico: d.medicoSolicitante.nombre,
    diagnosticoPresuntivo: d.diagnosticoPresuntivo
      ? { sistema: d.diagnosticoPresuntivo.sistema, codigo: d.diagnosticoPresuntivo.codigo, descripcion: d.diagnosticoPresuntivo.descripcion ?? '' }
      : null,
    preguntaClinica: d.preguntaClinica ?? null,
    informe: d.informe ? deInforme(d.informe) : null,
    prioridad: d.prioridad as Prioridad,
    motivoUrgencia: null,
    enlaceVisor: d.enlaceVisor,
    pacsDisponible: d.pacsDisponible,
  }
}

/**
 * Imágenes del estudio. Mientras el PACS no esté conectado, la adquisición es simulada (pedido del cliente): un estudio
 * ya realizado muestra las imágenes de ejemplo de su modalidad; antes de adquirirlo, ninguna.
 */
export async function series(id: number): Promise<{ series: Serie[] }> {
  const d = await estudio(id)
  if (!d.pacsDisponible) throw new ApiError(503, 'SERVICIO_EXTERNO', 'No se pudo conectar con el PACS.')
  const adquirido = d.estado === 'REALIZADO' || d.estado === 'VALIDADA'
  return { series: adquirido ? await seriesDeEjemplo(d.modalidad) : [] }
}

export function guardarInforme(texto: TextoInforme): Promise<VistaInforme> {
  return Promise.resolve({
    hallazgos: texto.hallazgos,
    conclusion: texto.conclusion,
    estado: 'BORRADOR',
    especialista: '',
    actualizadoEn: new Date().toISOString(),
    firmadoEn: null,
  })
}

export async function firmarInforme(id: number, texto: TextoInforme): Promise<VistaInforme> {
  return deInforme(await api.post<InformeV1>(`/api/v1/ordenes-imagen/${id}/informe`, texto))
}
