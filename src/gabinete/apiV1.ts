/**
 * Imagenología contra maya-main (mvp3.yaml): llegadas de gabinete, salas, agenda del radiólogo, «no procede»,
 * realizado, estudio e informe. Traduce a los tipos de gabinete/api.ts.
 *
 * Diferencias que se resuelven aquí:
 * - El posible duplicado es un booleano; «llegada aunque duplicado» primero registra «Confirmado con el médico».
 * - No hay estado «en sala»: la pantalla lo recuerda en esta pestaña (sessionStorage) para mostrar el paso.
 * - Las salas son las tres fijas de maya-main (sale del catálogo de estudios) y no se pueden poner fuera de servicio.
 * - Las imágenes se ven en el visor del PACS (\`enlaceVisor\`), no en un visor propio: las series van vacías y la
 *   pantalla ofrece abrir el visor. Sin PACS no se puede firmar (como en maya-main).
 * - El informe no tiene borrador en maya-main: «guardar» solo queda en el borrador local; firmar lo manda completo.
 */
import { rolDelToken } from '../shared/api/backend'
import { ApiError, api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp3'
import type { DatosNoProcede } from '../shared/noProcede/noProcede'
import type { EstadoOrden } from '../laboratorio/api'
import type { Prioridad } from '../solicitud/api'
import type {
  AccionRecepcion,
  AgendaEspecialista,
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

// ---- «En sala»: maya-main no lo guarda; se recuerda en esta pestaña ----
const CLAVE_EN_SALA = 'maya:gabinete:en-sala'
const enSala = (): Set<number> => new Set(JSON.parse(sessionStorage.getItem(CLAVE_EN_SALA) ?? '[]') as number[])
export function confirmarEnSala(orden: number): Promise<void> {
  const ids = enSala()
  ids.add(orden)
  sessionStorage.setItem(CLAVE_EN_SALA, JSON.stringify([...ids]))
  return Promise.resolve()
}

function deFila(o: FilaV1, salas = enSala()): FilaGabinete {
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
    enSala: salas.has(o.id),
    posibleDuplicado: o.posibleDuplicado ? { folio: '', estudio: o.estudio.nombre, fecha: '', estado: 'POR_LLEGAR' } : null,
    medico: o.medico.nombre,
    prioridad: 'ORDINARIA',
    motivoUrgencia: null,
    asistenciaConfirmada: false,
  }
}

const hoy = () => api.get<HoyV1>('/api/v1/ordenes-imagen/hoy')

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
    await api.post(`/api/v1/ordenes-imagen/${orden}/cancelacion`, { motivo: 'Posible duplicado: cancelada por gabinete.' })
  } else {
    // Reprogramar se hace en «Programar estudios».
    throw new ApiError(400, 'VALIDACION', 'Reprograma la orden desde «Programar estudios».')
  }
}

const NOMBRES: Record<string, string> = { US: 'Ultrasonido', RX: 'Rayos X', TC: 'Tomografía' }

/**
 * Las tres salas fijas de maya-main (las siembra la migración V2026_12_02_101501). El catálogo de estudios de imagen
 * solo lo puede leer el médico (403 para la recepción de gabinete y el radiólogo), así que no se usa aquí.
 */
const SALAS_FIJAS = [
  { codigo: 'US-1', nombre: 'Ultrasonido 1', modalidad: 'US' },
  { codigo: 'RX-2', nombre: 'Rayos X 2', modalidad: 'RX' },
  { codigo: 'TC-1', nombre: 'Tomografía 1', modalidad: 'TC' },
]

export async function salas(): Promise<VistaSala[]> {
  // El administrador ve las salas pero no puede leer la agenda de imagen (403): sin conteo de estudios de hoy.
  const r = rolDelToken() === 'ADMINISTRADOR' ? { ordenes: [] as HoyV1['ordenes'] } : await hoy()
  return SALAS_FIJAS.map((sala, i) => ({
    id: i + 1,
    clave: sala.codigo,
    modalidad: sala.modalidad as Modalidad,
    modalidadNombre: NOMBRES[sala.modalidad] ?? sala.modalidad,
    equipo: sala.nombre,
    estado: 'DISPONIBLE',
    estudiosHoy: r.ordenes.filter((o) => o.sala.codigo === sala.codigo && o.estado !== 'CANCELADA').length,
  }))
}

export function cambiarSala(): Promise<VistaSala> {
  return Promise.reject(new ApiError(501, 'NO_DISPONIBLE', 'maya-main tiene salas fijas: todavía no se pueden poner fuera de servicio.'))
}

export async function agendaEspecialista(): Promise<AgendaEspecialista> {
  const [r, trabajo] = await Promise.all([
    hoy(),
    api.get<{ contenido?: TrabajoV1[] }>('/api/v1/trabajo-imagen?tamano=100').catch(() => ({ contenido: [] })),
  ])
  const salasEn = enSala()
  const filas = r.ordenes.filter((o) => o.estado !== 'CANCELADA' && o.estado !== 'NO_SE_PRESENTO').map((o) => deFila(o, salasEn))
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
    fecha: hoyIso(),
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

/** Sin visor propio: si el PACS responde, las series van vacías y la pantalla ofrece el visor del PACS. */
export async function series(id: number): Promise<{ series: Serie[] }> {
  const d = await estudio(id)
  if (!d.pacsDisponible) throw new ApiError(503, 'SERVICIO_EXTERNO', 'No se pudo conectar con el PACS.')
  return { series: [] }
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
