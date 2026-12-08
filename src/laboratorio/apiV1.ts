/**
 * Laboratorio contra maya-main (mvp2.yaml): confirmar llegada (recepción), agenda de hoy y lista de trabajo
 * (laboratorista), muestra (toma, analizador, firma) y «no procede». Traduce a los tipos de laboratorio/api.ts.
 *
 * Diferencias que se resuelven aquí:
 * - La muestra nace al confirmar la llegada (PENDIENTE) y se toma por su orden (POST /ordenes-laboratorio/{id}/toma).
 *   En la agenda, una fila por llegar lleva los ids de sus órdenes (para confirmar la llegada) y una llegada, los de
 *   sus muestras (para abrirlas).
 * - El analizador recibe la muestra al tomarla (simulador): «Enviar al analizador» solo vuelve a leer la muestra.
 * - Validar y firmar es una sola operación (POST /muestras/{id}/firma con la interpretación).
 * - «No procede» va por la orden, con el catálogo fijo de maya-main (sin insumos, equipo descompuesto, no cumplió
 *   indicaciones, no está en condiciones u otro). Por el equipo, el laboratorista pone la nueva fecha (8:00 del día
 *   estimado); por el paciente, la orden queda por reprogramar.
 * - maya-main no guarda la prioridad en la lista del día: se muestra «Ordinaria».
 */
import { api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp2'
import type { DatosNoProcede } from '../shared/noProcede/noProcede'
import type {
  AgendaLaboratorio,
  EstadoAgendaLab,
  EstadoMuestra,
  EstadoOrden,
  FilaAgendaLab,
  FilaLlegada,
  Llegadas,
  ResumenMuestra,
  VistaMuestra,
  VistaResultado,
} from './api'

type GrupoHoyV1 = components['schemas']['GrupoOrdenesHoy']
type MuestraV1 = components['schemas']['Muestra']
type TrabajoV1 = components['schemas']['TrabajoLaboratorio']
type ResultadoV1 = components['schemas']['ResultadoAnalito']
type MotivoV1 = components['schemas']['MotivoNoProcede']

const dos = (n: number) => String(n).padStart(2, '0')

/** Fecha local de mañana, aaaa-mm-dd. */
function manana(): string {
  const f = new Date()
  f.setDate(f.getDate() + 1)
  return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`
}
const horaLocal = (momento: string) => {
  const d = new Date(momento)
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`
}
const hoyIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

const ESTADO: Record<string, EstadoOrden> = {
  POR_REPROGRAMAR: 'POR_PROGRAMAR',
  POR_LLEGAR: 'POR_LLEGAR',
  LLEGO: 'EN_LABORATORIO',
  NO_SE_PRESENTO: 'NO_SE_PRESENTO',
  REALIZADA: 'REALIZADO',
}

const hoy = (fecha?: string) => api.get<GrupoHoyV1[]>(`/api/v1/ordenes-laboratorio/hoy${fecha ? `?fecha=${fecha}` : ''}`)

export async function llegadas(): Promise<Llegadas> {
  const grupos = await hoy()
  const filas: FilaLlegada[] = grupos.map((g, i) => ({
    clave: `lab-${i}-${g.ordenes[0]?.id ?? i}`,
    hora: horaLocal(g.hora),
    pacienteId: g.paciente.id,
    paciente: g.paciente.nombre,
    expediente: g.paciente.numeroExpediente,
    curp: g.paciente.curp,
    identificador: '',
    rfc: null,
    estudios: g.ordenes.map((o) => o.estudio.nombre),
    medico: g.medico.nombre,
    estado: ESTADO[g.ordenes[0]?.estado ?? 'POR_LLEGAR'] ?? 'POR_LLEGAR',
    prioridad: 'ORDINARIA',
    ordenes: g.ordenes.map((o) => o.id),
    motivoUrgencia: null,
    asistenciaConfirmada: false,
  }))
  return { fecha: hoyIso(), pendientes: filas.filter((f) => f.estado === 'POR_LLEGAR').length, filas }
}

export async function accionLlegada(
  accion: 'confirmar' | 'no-show' | 'reprogramar',
  ordenes: number[],
  fecha?: string,
  hora = '07:00',
): Promise<void> {
  if (accion === 'confirmar') {
    await api.post('/api/v1/ordenes-laboratorio/llegadas', { ordenesIds: ordenes })
  } else if (accion === 'no-show') {
    await api.post('/api/v1/ordenes-laboratorio/no-presentados', { ordenesIds: ordenes })
  } else {
    // La recepción elige día y hora (06/12); sin fecha, mañana a las 07:00, como el backend actual.
    const dia = fecha ?? manana()
    for (const id of ordenes) {
      await api.post(`/api/v1/ordenes-laboratorio/${id}/reprogramacion`, { fechaHora: new Date(`${dia}T${hora}:00`).toISOString() })
    }
  }
}

/** Todas las páginas de la vista (de 100 en 100, hasta 20 páginas): con mucho trabajo, la primera no basta. */
async function trabajo(vista: 'TRABAJO' | 'EN_PROCESO' | 'POR_VALIDAR'): Promise<TrabajoV1[]> {
  const filas: TrabajoV1[] = []
  for (let pagina = 0; pagina < 20; pagina++) {
    const r = await api.get<{ contenido?: TrabajoV1[]; totalPaginas?: number }>(
      `/api/v1/trabajo-laboratorio?vista=${vista}&tamano=100&pagina=${pagina}`,
    )
    filas.push(...(r.contenido ?? []))
    if (pagina + 1 >= (r.totalPaginas ?? 1)) break
  }
  return filas
}

export async function listaDeTrabajo(): Promise<ResumenMuestra[]> {
  const [porTomar, enProceso, porValidar] = await Promise.all([trabajo('TRABAJO'), trabajo('EN_PROCESO'), trabajo('POR_VALIDAR')])
  return [...porTomar, ...enProceso, ...porValidar].map((t) => ({
    id: t.muestra.id,
    folio: t.muestra.folio,
    pacienteId: t.paciente.id,
    paciente: t.paciente.nombre,
    expediente: t.paciente.numeroExpediente,
    estudio: t.estudio.nombre,
    estado: t.muestra.estado as EstadoMuestra,
    prioridad: 'ORDINARIA',
    creadaEn: t.fechaHora,
    tomadaEn: t.muestra.tomadaEn ?? null,
    conResultados: porValidar.includes(t),
    motivoUrgencia: null,
  }))
}

/** Agenda del laboratorista de un día (hoy si no se indica; pedido del cliente: ver la carga de mañana). */
export async function agenda(fecha?: string): Promise<AgendaLaboratorio> {
  const [grupos, porTomar] = await Promise.all([hoy(fecha), trabajo('TRABAJO')])
  const muestraDeOrden = new Map(porTomar.map((t) => [t.ordenId, t.muestra.id]))
  const filas: FilaAgendaLab[] = grupos.map((g, i) => {
    const estados = g.ordenes.map((o) => o.estado)
    const estado: EstadoAgendaLab = estados.every((e) => e === 'POR_LLEGAR')
      ? 'POR_LLEGAR'
      : estados.some((e) => e === 'LLEGO')
        ? 'EN_TOMA'
        : 'REALIZADO'
    const muestras = estado === 'POR_LLEGAR' ? g.ordenes.map((o) => o.id) : g.ordenes.map((o) => muestraDeOrden.get(o.id)).filter((m): m is number => m != null)
    return {
      clave: `lab-${i}-${g.ordenes[0]?.id ?? i}`,
      hora: horaLocal(g.hora),
      pacienteId: g.paciente.id,
      paciente: g.paciente.nombre,
      expediente: g.paciente.numeroExpediente,
      estudios: g.ordenes.map((o) => o.estudio.nombre),
      cubiculo: null,
      estado,
      muestras,
      prioridad: 'ORDINARIA',
      motivoUrgencia: null,
    }
  })
  return { fecha: fecha ?? hoyIso(), pendientes: filas.filter((f) => f.estado === 'POR_LLEGAR').length, filas }
}

/** En la agenda del laboratorista, «Confirmar llegada» recibe los ids de las órdenes de la fila. */
export const llegadaCubiculo = (ordenes: number[]) => accionLlegada('confirmar', ordenes)

function referencia(r: ResultadoV1): string {
  const rango = r.rangoVigente
  if (!rango) return 'Sin rango'
  if (rango.texto) return rango.texto
  return `${rango.minimo ?? ''}–${rango.maximo ?? ''} ${r.unidad}`.trim()
}

export const deResultado = (r: ResultadoV1): VistaResultado => ({
  codigo: r.codigoLoinc,
  nombre: r.nombre,
  valor: r.valor ?? 0,
  unidad: r.unidad,
  referencia: referencia(r),
  estado: r.estado === 'FUERA_DE_RANGO' ? (r.direccion === 'BAJO' ? 'BAJO' : 'ALTO') : 'NORMAL',
})

export function deMuestra(m: MuestraV1): VistaMuestra {
  return {
    id: m.id,
    folio: m.folio,
    ordenId: m.ordenId,
    pacienteId: m.paciente.id,
    paciente: m.paciente.nombre,
    expediente: m.paciente.numeroExpediente,
    estudio: m.estudio.nombre,
    estado: m.estado as EstadoMuestra,
    prioridad: 'ORDINARIA',
    diagnosticoPresuntivo: null,
    preguntaClinica: null,
    creadaEn: m.tomadaEn ?? '',
    tomadaEn: m.tomadaEn ?? null,
    enProcesoEn: m.recibidoEn ?? null,
    validadaEn: m.firma?.firmadoEn ?? null,
    validadaPor: m.firma?.firmadoPor.nombre ?? null,
    sinReactivos: false,
    analizadorSinRespuesta: m.estadoEquipo === 'NO_RESPONDIO',
    repeticiones: 0,
    resultados: m.resultados.filter((r) => r.valor != null).map(deResultado),
    interpretacion: m.interpretacion ?? null,
    observaciones: null,
    fotoArchivoId: m.paciente.tieneFoto ? `paciente:${m.paciente.id}` : null,
    otras: m.otrosEstudios
      .filter((o) => o.muestraId != null && o.estadoEquipo === 'NO_RESPONDIO')
      .map((o) => ({ id: o.muestraId as number, estudio: o.estudio.nombre, analizadorSinRespuesta: true, sinReactivos: false })),
    motivoUrgencia: null,
  }
}

export const muestra = async (id: number) => deMuestra(await api.get<MuestraV1>(`/api/v1/muestras/${id}`))

export async function accionMuestra(id: number, accion: string, cuerpo?: { interpretacion?: string; observaciones?: string }): Promise<VistaMuestra> {
  const actual = await api.get<MuestraV1>(`/api/v1/muestras/${id}`)
  if (accion === 'toma') {
    await api.post(`/api/v1/ordenes-laboratorio/${actual.ordenId}/toma`)
  } else if (accion === 'reintentar') {
    await api.post(`/api/v1/muestras/${id}/reintento`)
  } else if (accion === 'validar') {
    await api.post(`/api/v1/muestras/${id}/firma`, { interpretacion: cuerpo?.interpretacion ?? '' })
  }
  // «proceso» (enviar al analizador): maya-main lo hace al tomar la muestra; solo se vuelve a leer.
  return muestra(id)
}

export async function reintentarOtra(otra: number): Promise<VistaMuestra> {
  await api.post(`/api/v1/muestras/${otra}/reintento`)
  return muestra(otra)
}

/** Texto del motivo de la pantalla → catálogo fijo de maya-main. */
export function motivoV1(d: DatosNoProcede): MotivoV1 {
  const m = d.motivo.toLowerCase()
  if (d.causa === 'EQUIPO') {
    if (/reactivo|insumo|placa/.test(m)) return 'SIN_INSUMOS'
    if (/descompuesto|mantenimiento/.test(m)) return 'EQUIPO_DESCOMPUESTO'
    return 'OTRO_EQUIPO'
  }
  if (/indicaciones|ayuno|preparaci/.test(m)) return 'NO_CUMPLIO_INDICACIONES'
  if (/enfermo|condiciones/.test(m)) return 'NO_EN_CONDICIONES'
  return 'OTRO_PACIENTE'
}

export async function noProcede(muestraId: number, d: DatosNoProcede): Promise<void> {
  const actual = await api.get<MuestraV1>(`/api/v1/muestras/${muestraId}`)
  const motivo = motivoV1(d)
  const otro = motivo === 'OTRO_EQUIPO' || motivo === 'OTRO_PACIENTE'
  await api.post(`/api/v1/ordenes-laboratorio/${actual.ordenId}/no-procede`, {
    tipo: d.causa === 'EQUIPO' ? 'EQUIPO_MEDICO' : 'PACIENTE',
    motivo,
    observaciones: d.observaciones?.trim() || (otro ? d.motivo : undefined),
    nuevaFechaHora: d.causa === 'EQUIPO' && d.fecha ? new Date(`${d.fecha}T08:00:00`).toISOString() : undefined,
  })
}
