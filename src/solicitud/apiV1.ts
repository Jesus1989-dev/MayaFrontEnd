/**
 * Solicitud de estudios contra maya-main (mvp2.yaml y mvp3.yaml). Una sola pantalla con laboratorio e imagen
 * (respuesta de producto 2: una sola solicitud): el adaptador manda una solicitud a cada área.
 *
 * Diferencias que se resuelven aquí:
 * - Los catálogos de laboratorio e imagen tienen ids propios: en la pantalla los de imagen van desplazados
 *   (DESPLAZAMIENTO_IMAGEN) para que no choquen, y se regresan al enviar.
 * - El médico no pone día ni hora: las órdenes quedan por programar para la recepción de cada área (respuesta 1).
 * - Prioridad ORDINARIA/URGENTE con motivo de urgencia obligatorio (respuesta 3); aplica a toda la solicitud (respuesta 10).
 * - El ayuno sale del texto de la indicación del catálogo ("ayuno de 8 horas").
 * - Lo ya pedido en la consulta sale de la evidencia de la cita (sin folio).
 */
import { ApiError, api } from '../shared/api/cliente'
import type { components as Lab } from '../shared/api/v1/mvp2'
import type { components as Img } from '../shared/api/v1/mvp3'
import type { Estudio, Opciones, Reciente, SolicitudEnvio, VistaOrden, VistaSolicitud } from './api'

type EstudioLabV1 = Lab['schemas']['EstudioLaboratorio']
type RecienteLabV1 = Lab['schemas']['EstudioRecienteLaboratorio']
type SolicitudLabV1 = Lab['schemas']['SolicitudLaboratorio']
type EvidenciaLabV1 = Lab['schemas']['EvidenciaLaboratorioCita']
type EstudioImgV1 = Img['schemas']['EstudioImagen']
type SolicitudImgV1 = Img['schemas']['SolicitudImagen']

/** Los estudios de imagen se identifican en la pantalla con su id más este desplazamiento. */
export const DESPLAZAMIENTO_IMAGEN = 1_000_000

export const ayunoDe = (indicacion: string | null | undefined): number | null => {
  const horas = /ayuno[^\d]*(\d+)\s*h/i.exec(indicacion ?? '')?.[1]
  return horas ? Number(horas) : null
}

export async function opciones(citaId: number): Promise<Opciones> {
  const [labs, imagenes, recientesLab, recientesImg, evidencia] = await Promise.all([
    api.get<EstudioLabV1[]>('/api/v1/catalogos/estudios-laboratorio'),
    api.get<EstudioImgV1[]>('/api/v1/catalogos/estudios-imagen'),
    api.get<RecienteLabV1[]>(`/api/v1/citas/${citaId}/estudios-recientes-laboratorio`).catch(() => []),
    api.get<RecienteLabV1[]>(`/api/v1/citas/${citaId}/estudios-recientes-imagen`).catch(() => []),
    api.get<EvidenciaLabV1>(`/api/v1/citas/${citaId}/evidencia-laboratorio`).catch(() => null),
  ])
  const estudios: Estudio[] = [
    ...labs.map((e) => ({ id: e.id, tipo: 'LABORATORIO' as const, codigo: e.codigoLoinc ?? String(e.id), nombre: e.nombre, ayunoHoras: ayunoDe(e.indicacion) })),
    ...imagenes.map((e) => ({ id: e.id + DESPLAZAMIENTO_IMAGEN, tipo: 'IMAGEN' as const, codigo: e.modalidad, nombre: e.nombre, ayunoHoras: ayunoDe(e.indicacion) })),
  ]
  const recientes: Reciente[] = [
    ...recientesLab.map((r) => ({ estudioId: r.estudioId, estudio: r.nombre, fecha: r.fecha.slice(0, 10) })),
    ...recientesImg.map((r) => ({ estudioId: r.estudioId + DESPLAZAMIENTO_IMAGEN, estudio: r.nombre, fecha: r.fecha.slice(0, 10) })),
  ]
  const enviadas: VistaSolicitud[] = evidencia?.estudios.length
    ? [
        {
          id: 0,
          diagnosticoPresuntivo: { sistema: 'CIE10', codigo: '', descripcion: '' },
          preguntaClinica: null,
          prioridad: 'ORDINARIA',
          creadaEn: '',
          ayunoHoras: null,
          ordenes: evidencia.estudios.map((e) => ({ folio: `#${e.ordenId}`, tipo: 'LABORATORIO', estudio: e.estudio.nombre, estado: e.estadoOrden })),
        },
      ]
    : []
  return { estudios, recientes, enviadas }
}

function ordenesDe(s: SolicitudLabV1 | SolicitudImgV1, tipo: 'LABORATORIO' | 'IMAGEN'): VistaOrden[] {
  return s.ordenes.map((o) => ({ folio: s.folio, tipo, estudio: o.estudio.nombre, estado: o.estado }))
}

/** El 409 de estudio reciente: la pantalla espera `datos.recientes` con su fecha. */
function adaptarError(e: unknown, desplazamiento: number): unknown {
  if (!(e instanceof ApiError) || e.codigo !== 'ESTUDIO_RECIENTE') return e
  const recientes = ((e.datos.estudiosRecientes as RecienteLabV1[] | undefined) ?? []).map((r) => ({
    estudioId: r.estudioId + desplazamiento,
    estudio: r.nombre,
    fecha: r.fecha.slice(0, 10),
  }))
  return new ApiError(e.status, e.codigo, e.message, e.errores, { ...e.datos, recientes })
}

export async function enviar(citaId: number, envio: SolicitudEnvio): Promise<VistaSolicitud> {
  const comun = {
    preguntaClinica: envio.preguntaClinica.trim() || undefined,
    prioridad: envio.prioridad,
    motivoUrgencia: envio.prioridad === 'URGENTE' ? envio.motivoUrgencia : undefined,
  }
  const labs = envio.estudios.filter((e) => e.estudioId < DESPLAZAMIENTO_IMAGEN)
  const imagenes = envio.estudios.filter((e) => e.estudioId >= DESPLAZAMIENTO_IMAGEN)
  let lab: SolicitudLabV1 | null = null
  let img: SolicitudImgV1 | null = null
  if (labs.length) {
    try {
      lab = await api.post<SolicitudLabV1>(`/api/v1/citas/${citaId}/solicitudes-laboratorio`, {
        ...comun,
        estudios: labs.map((e) => ({ estudioId: e.estudioId, loSolicitoDeTodosModos: e.aunqueReciente })),
      })
    } catch (e) {
      throw adaptarError(e, 0)
    }
  }
  if (imagenes.length) {
    try {
      img = await api.post<SolicitudImgV1>(`/api/v1/citas/${citaId}/solicitudes-imagen`, {
        ...comun,
        estudios: imagenes.map((e) => ({ estudioId: e.estudioId - DESPLAZAMIENTO_IMAGEN, loSolicitoDeTodosModos: e.aunqueReciente })),
      })
    } catch (e) {
      throw adaptarError(e, DESPLAZAMIENTO_IMAGEN)
    }
  }
  const base = lab ?? img
  if (!base) throw new ApiError(400, 'VALIDACION', 'Elige al menos un estudio.')
  return {
    id: base.id,
    diagnosticoPresuntivo: {
      sistema: base.diagnosticoPresuntivo.sistema,
      codigo: base.diagnosticoPresuntivo.codigo,
      descripcion: base.diagnosticoPresuntivo.descripcion ?? '',
    },
    preguntaClinica: base.preguntaClinica ?? null,
    prioridad: base.prioridad,
    creadaEn: base.creadaEn,
    ayunoHoras: null,
    ordenes: [...(lab ? ordenesDe(lab, 'LABORATORIO') : []), ...(img ? ordenesDe(img, 'IMAGEN') : [])],
  }
}
