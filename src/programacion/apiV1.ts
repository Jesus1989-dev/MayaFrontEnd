/**
 * Programar cita de estudios y agenda de estudios contra maya-main (fases 4 y 5 de la migración).
 *
 * maya-main guarda las órdenes pedidas sin fecha como «por programar» y las lista por área
 * (GET /ordenes-laboratorio/por-programar y /ordenes-imagen/por-programar); cada recepción ve solo la suya (403 en la
 * otra). Programar es reprogramar cada orden con su día y hora. Aquí se arman, con esas órdenes, las vistas que ya usa
 * la pantalla (pendientes por solicitud, bloque de laboratorio, bloques de imagen, horarios y agenda).
 *
 * Diferencias con el backend actual:
 * - Los horarios se calculan aquí (laboratorio cada 20 min de 07:00 a 13:20; imagen cada 30 min de 08:00 a 15:30) y
 *   en imagen se marcan ocupados los de la misma sala con la agenda de ese día. Laboratorio no tiene cupo por módulo.
 * - La sala de imagen es la de su estudio (maya-main tiene tres salas fijas); no hay módulos de toma.
 * - El turno de urgencias programa la orden para este momento.
 * - El aviso «sin horario» al médico no existe en maya-main: no hace nada.
 */
import { rolDelToken } from '../shared/api/backend'
import { ApiError, api } from '../shared/api/cliente'
import type { components as Lab } from '../shared/api/v1/mvp2'
import type { components as Img } from '../shared/api/v1/mvp3'
import type { EstadoOrden } from '../laboratorio/api'
import type { Prioridad } from '../solicitud/api'
import type {
  AgendaEstudios,
  BloqueImagen,
  BloqueLaboratorio,
  FilaAgendaEstudios,
  Horario,
  Pendiente,
  Programa,
  Programado,
  ResultadoProgramacion,
  TipoEstudio,
  VistaEstudio,
  VistaSolicitudProgramar,
} from './api'

type PendienteLabV1 = Lab['schemas']['OrdenLaboratorioPorProgramar']
type GrupoHoyLabV1 = Lab['schemas']['GrupoOrdenesHoy']
type PendienteImgV1 = Img['schemas']['OrdenImagenPorProgramar']
type HoyImgV1 = Img['schemas']['OrdenesImagenHoy']

/** Las solicitudes de imagen se identifican en la pantalla con su id más este desplazamiento. */
const DESPLAZAMIENTO_IMAGEN = 1_000_000
const LUGAR_LABORATORIO = 'Laboratorio clínico'

const dos = (n: number) => String(n).padStart(2, '0')
const hoyIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}
const horaLocal = (momento: string) => {
  const d = new Date(momento)
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`
}
const momento = (fecha: string, hora: string) => new Date(`${fecha}T${hora}:00`).toISOString()

/** Cada recepción de estudios ve solo su área: la otra ni se pide (respondería 403). */
const veLaboratorio = () => rolDelToken() !== 'RECEPCION_GABINETE'
const veImagen = () => rolDelToken() !== 'RECEPCION_LABORATORIO'

/** 403 = la otra área: esa recepción no la ve. */
const sinPermisoEsVacio = <T,>(promesa: Promise<T[]>) =>
  promesa.catch((e: unknown) => {
    if (e instanceof ApiError && e.status === 403) return [] as T[]
    throw e
  })

async function pendientesV1() {
  const [lab, img] = await Promise.all([
    veLaboratorio() ? sinPermisoEsVacio(api.get<PendienteLabV1[]>('/api/v1/ordenes-laboratorio/por-programar')) : [],
    veImagen() ? sinPermisoEsVacio(api.get<PendienteImgV1[]>('/api/v1/ordenes-imagen/por-programar')) : [],
  ])
  return { lab, img }
}

const ESTADO_LAB: Record<string, EstadoOrden> = {
  POR_REPROGRAMAR: 'POR_PROGRAMAR',
  NO_SE_PRESENTO: 'NO_SE_PRESENTO',
  POR_LLEGAR: 'POR_LLEGAR',
  LLEGO: 'EN_LABORATORIO',
  REALIZADA: 'REALIZADO',
}
const ESTADO_IMG: Record<string, EstadoOrden> = {
  POR_PROGRAMAR: 'POR_PROGRAMAR',
  NO_SE_PRESENTO: 'NO_SE_PRESENTO',
  POR_LLEGAR: 'POR_LLEGAR',
  LLEGO: 'EN_GABINETE',
  REALIZADO: 'REALIZADO',
  INFORME_FIRMADO: 'VALIDADA',
  CANCELADA: 'CANCELADA',
}
const ETIQUETA: Record<EstadoOrden, string> = {
  POR_PROGRAMAR: 'Por programar',
  POR_LLEGAR: 'Programada',
  EN_LABORATORIO: 'En laboratorio',
  NO_SE_PRESENTO: 'No se presentó',
  EN_GABINETE: 'En gabinete',
  REALIZADO: 'Realizado',
  VALIDADA: 'Validada',
  CANCELADA: 'Cancelada',
}

export async function pendientes(): Promise<Pendiente[]> {
  const { lab, img } = await pendientesV1()
  const porSolicitud = new Map<number, Pendiente>()
  for (const p of lab) {
    const id = p.orden.solicitudId
    const actual = porSolicitud.get(id)
    if (actual) {
      actual.estudios.push(p.orden.estudio.nombre)
      actual.noProcedio ||= p.orden.estado === 'NO_SE_PRESENTO'
      continue
    }
    porSolicitud.set(id, {
      id,
      folio: p.orden.folioSolicitud,
      creadaEn: p.solicitadaEn,
      prioridad: p.prioridad as Prioridad,
      pacienteId: p.paciente.id,
      paciente: p.paciente.nombre,
      expediente: p.paciente.numeroExpediente,
      medico: p.medico.nombre,
      estudios: [p.orden.estudio.nombre],
      motivoUrgencia: p.motivoUrgencia ?? null,
      noProcedio: p.orden.estado === 'NO_SE_PRESENTO',
    })
  }
  for (const p of img) {
    const id = p.orden.solicitudId + DESPLAZAMIENTO_IMAGEN
    const actual = porSolicitud.get(id)
    if (actual) {
      actual.estudios.push(p.orden.estudio.nombre)
      continue
    }
    porSolicitud.set(id, {
      id,
      folio: p.orden.folioSolicitud,
      creadaEn: p.solicitadaEn,
      prioridad: p.prioridad as Prioridad,
      pacienteId: p.orden.paciente.id,
      paciente: p.orden.paciente.nombre,
      expediente: p.orden.paciente.numeroExpediente,
      medico: p.orden.medico.nombre,
      estudios: [p.orden.estudio.nombre],
      motivoUrgencia: p.motivoUrgencia ?? null,
      noProcedio: p.orden.estado === 'NO_SE_PRESENTO',
    })
  }
  // Las urgentes primero y después por antigüedad (como maya-main ordena cada lista).
  return [...porSolicitud.values()].sort(
    (a, b) => Number(b.prioridad === 'URGENTE') - Number(a.prioridad === 'URGENTE') || a.creadaEn.localeCompare(b.creadaEn),
  )
}

/** Edad desde la fecha de nacimiento de la CURP (posiciones 5 a 10). */
function edadDeCurp(curp: string): number {
  const m = /^.{4}(\d{2})(\d{2})(\d{2})/.exec(curp)
  if (!m) return 0
  const anio = Number(m[1]) + (/[A-Z]/.test(curp.charAt(16)) ? 2000 : 1900)
  const hoy = new Date()
  let edad = hoy.getFullYear() - anio
  if (hoy.getMonth() + 1 < Number(m[2]) || (hoy.getMonth() + 1 === Number(m[2]) && hoy.getDate() < Number(m[3]))) edad -= 1
  return edad
}

/**
 * Última vista de cada solicitud. Al programarla deja de estar en «por programar» y maya-main ya no la lista; la
 * pantalla la vuelve a pedir para mostrar lo programado, así que se responde con esta copia actualizada.
 */
const vistas = new Map<number, VistaSolicitudProgramar>()

export async function solicitud(id: number): Promise<VistaSolicitudProgramar> {
  const vista = await solicitudPorProgramar(id).catch((e: unknown) => {
    const guardada = vistas.get(id)
    if (e instanceof ApiError && e.status === 404 && guardada) return guardada
    throw e
  })
  vistas.set(id, vista)
  return vista
}

async function solicitudPorProgramar(id: number): Promise<VistaSolicitudProgramar> {
  const { lab, img } = await pendientesV1()
  const hoy = hoyIso()
  if (id < DESPLAZAMIENTO_IMAGEN) {
    const ordenes = lab.filter((p) => p.orden.solicitudId === id)
    if (!ordenes.length) throw new ApiError(404, 'NO_ENCONTRADO', 'Esa solicitud ya no tiene estudios por programar.')
    const p = ordenes[0]
    const estudios: VistaEstudio[] = ordenes.map((o) => ({
      ordenId: o.orden.id,
      folio: o.orden.folioSolicitud,
      codigo: o.orden.estudio.codigoLoinc ?? '',
      estudio: o.orden.estudio.nombre,
      tipo: 'LABORATORIO',
      area: 'Laboratorio',
      prioridad: o.prioridad as Prioridad,
      preparacion: '',
      estado: ESTADO_LAB[o.orden.estado] ?? 'POR_PROGRAMAR',
      estadoEtiqueta: ETIQUETA[ESTADO_LAB[o.orden.estado] ?? 'POR_PROGRAMAR'],
      fecha: null,
      hora: null,
      lugar: null,
      noProcede: null,
    }))
    const bloque: BloqueLaboratorio = {
      ordenes: ordenes.map((o) => o.orden.id),
      estudios: ordenes.map((o) => o.orden.estudio.nombre),
      modulos: [LUGAR_LABORATORIO],
      ayunoHoras: null,
      indicaciones: '',
      hayUrgenteSinCita: false,
      propuesta: { fecha: hoy, lugar: LUGAR_LABORATORIO, hora: null },
      urgente: p.prioridad === 'URGENTE',
      sinHorarioHoy: false,
    }
    return {
      id,
      folio: p.orden.folioSolicitud,
      creadaEn: p.solicitadaEn,
      prioridad: p.prioridad as Prioridad,
      motivoUrgencia: p.motivoUrgencia ?? null,
      diagnostico: null,
      paciente: { id: p.paciente.id, nombre: p.paciente.nombre, edad: edadDeCurp(p.paciente.curp), expediente: p.paciente.numeroExpediente, curp: p.paciente.curp },
      medico: p.medico.nombre,
      especialidad: null,
      estudios,
      laboratorio: bloque,
      imagen: [],
      hoy,
    }
  }
  const ordenes = img.filter((p) => p.orden.solicitudId + DESPLAZAMIENTO_IMAGEN === id)
  if (!ordenes.length) throw new ApiError(404, 'NO_ENCONTRADO', 'Esa solicitud ya no tiene estudios por programar.')
  const p = ordenes[0]
  const imagen: BloqueImagen[] = ordenes.map((o) => ({
    ordenId: o.orden.id,
    folio: o.orden.folioSolicitud,
    estudio: o.orden.estudio.nombre,
    modalidad: o.orden.estudio.modalidad,
    prioridad: o.prioridad as Prioridad,
    salas: [{ id: 1, clave: o.orden.sala.codigo, equipo: o.orden.sala.nombre, disponible: true }],
    indicaciones: null,
    sinHorarioHoy: false,
    propuesta: null,
  }))
  return {
    id,
    folio: p.orden.folioSolicitud,
    creadaEn: p.solicitadaEn,
    prioridad: p.prioridad as Prioridad,
    motivoUrgencia: p.motivoUrgencia ?? null,
    diagnostico: null,
    paciente: { id: p.orden.paciente.id, nombre: p.orden.paciente.nombre, edad: 0, expediente: p.orden.paciente.numeroExpediente, curp: '' },
    medico: p.orden.medico.nombre,
    especialidad: null,
    estudios: ordenes.map((o) => ({
      ordenId: o.orden.id,
      folio: o.orden.folioSolicitud,
      codigo: o.orden.estudio.modalidad,
      estudio: o.orden.estudio.nombre,
      tipo: 'IMAGEN' as TipoEstudio,
      area: 'Imagen',
      prioridad: o.prioridad as Prioridad,
      preparacion: '',
      estado: ESTADO_IMG[o.orden.estado] ?? 'POR_PROGRAMAR',
      estadoEtiqueta: ETIQUETA[ESTADO_IMG[o.orden.estado] ?? 'POR_PROGRAMAR'],
      fecha: null,
      hora: null,
      lugar: o.orden.sala.codigo,
      noProcede: null,
    })),
    laboratorio: null,
    imagen,
    hoy,
  }
}

function horas(inicio: string, fin: string, minutos: number): string[] {
  const [hi, mi] = inicio.split(':').map(Number)
  const [hf, mf] = fin.split(':').map(Number)
  const lista: string[] = []
  for (let t = hi * 60 + mi; t <= hf * 60 + mf; t += minutos) lista.push(`${dos(Math.floor(t / 60))}:${dos(t % 60)}`)
  return lista
}

export async function horarios(tipo: TipoEstudio, fecha: string, opciones: { orden?: number }): Promise<{ fecha: string; horarios: Horario[] }> {
  const ahora = new Date()
  const esHoy = fecha === hoyIso()
  const pasado = (h: string) => esHoy && h <= `${dos(ahora.getHours())}:${dos(ahora.getMinutes())}`
  if (tipo === 'LABORATORIO') {
    return { fecha, horarios: horas('07:00', '13:20', 20).map((hora) => ({ hora, ocupado: false, pasado: pasado(hora) })) }
  }
  // Imagen: ocupado si otra orden de la misma sala ya tiene esa hora ese día.
  const [agenda, { img }] = await Promise.all([api.get<HoyImgV1>(`/api/v1/ordenes-imagen/hoy?fecha=${fecha}`), pendientesV1()])
  const sala = img.find((p) => p.orden.id === opciones.orden)?.orden.sala.codigo
  const ocupadas = new Set(
    agenda.ordenes.filter((o) => o.hora && o.estado !== 'CANCELADA' && o.sala.codigo === sala).map((o) => horaLocal(o.hora as string)),
  )
  return { fecha, horarios: horas('08:00', '15:30', 30).map((hora) => ({ hora, ocupado: ocupadas.has(hora), pasado: pasado(hora) })) }
}

export async function programar(id: number, p: Programa): Promise<ResultadoProgramacion> {
  const vista = await solicitud(id)
  const programados: Programado[] = []
  const ahora = new Date()
  const ahoraHora = `${dos(ahora.getHours())}:${dos(ahora.getMinutes())}`
  if (p.laboratorio && vista.laboratorio) {
    const hora = p.laboratorio.hora ?? ahoraHora
    for (const ordenId of vista.laboratorio.ordenes) {
      await api.post(`/api/v1/ordenes-laboratorio/${ordenId}/reprogramacion`, { fechaHora: momento(p.laboratorio.fecha, hora) })
      const estudio = vista.estudios.find((e) => e.ordenId === ordenId)?.estudio ?? ''
      programados.push({ ordenId, estudio, fecha: p.laboratorio.fecha, hora: p.laboratorio.hora, lugar: LUGAR_LABORATORIO, indicaciones: null })
    }
  }
  for (const i of p.imagen) {
    const hora = i.hora ?? ahoraHora
    await api.post(`/api/v1/ordenes-imagen/${i.ordenId}/reprogramacion`, { fechaHora: momento(i.fecha, hora) })
    const bloque = vista.imagen.find((b) => b.ordenId === i.ordenId)
    programados.push({ ordenId: i.ordenId, estudio: bloque?.estudio ?? '', fecha: i.fecha, hora: i.hora, lugar: bloque?.salas[0]?.clave ?? null, indicaciones: null })
  }
  // Lo programado queda en la copia de la vista: maya-main ya no la lista como «por programar».
  vistas.set(id, {
    ...vista,
    estudios: vista.estudios.map((e) => {
      const p = programados.find((x) => x.ordenId === e.ordenId)
      return p ? { ...e, estado: 'POR_LLEGAR', estadoEtiqueta: ETIQUETA.POR_LLEGAR, fecha: p.fecha, hora: p.hora, lugar: p.lugar } : e
    }),
  })
  return { programados, pacienteConCorreo: true }
}

export async function agenda(fecha: string): Promise<AgendaEstudios> {
  const dia = fecha || hoyIso()
  const [lab, img] = await Promise.all([
    veLaboratorio() ? sinPermisoEsVacio(api.get<GrupoHoyLabV1[]>(`/api/v1/ordenes-laboratorio/hoy?fecha=${dia}`)) : [],
    !veImagen() ? [] : api.get<HoyImgV1>(`/api/v1/ordenes-imagen/hoy?fecha=${dia}`).then(
      (r) => r.ordenes,
      (e: unknown) => {
        if (e instanceof ApiError && e.status === 403) return []
        throw e
      },
    ),
  ])
  if (lab.length || !img.length) {
    const filas: FilaAgendaEstudios[] = lab.map((g, i) => {
      const estado = ESTADO_LAB[g.ordenes[0]?.estado ?? 'POR_LLEGAR'] ?? 'POR_LLEGAR'
      return {
        clave: `lab-${i}`,
        hora: horaLocal(g.hora),
        pacienteId: g.paciente.id,
        paciente: g.paciente.nombre,
        expediente: g.paciente.numeroExpediente,
        estudios: g.ordenes.map((o) => o.estudio.nombre),
        lugar: LUGAR_LABORATORIO,
        prioridad: 'ORDINARIA',
        motivoUrgencia: null,
        estado,
        estadoEtiqueta: ETIQUETA[estado],
        asistenciaConfirmada: false,
      }
    })
    return { fecha: dia, area: 'LABORATORIO', filas }
  }
  const filas: FilaAgendaEstudios[] = img.map((o) => {
    const estado = ESTADO_IMG[o.estado] ?? 'POR_LLEGAR'
    return {
      clave: `img-${o.id}`,
      hora: o.hora ? horaLocal(o.hora) : 'Sin hora',
      pacienteId: o.paciente.id,
      paciente: o.paciente.nombre,
      expediente: o.paciente.numeroExpediente,
      estudios: [`${o.estudio.nombre} · ${o.numeroAcceso}`],
      lugar: o.sala.codigo,
      prioridad: 'ORDINARIA',
      motivoUrgencia: null,
      estado,
      estadoEtiqueta: ETIQUETA[estado],
      asistenciaConfirmada: false,
    }
  })
  return { fecha: dia, area: 'IMAGEN', filas }
}
