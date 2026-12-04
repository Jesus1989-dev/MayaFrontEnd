/**
 * Visibilidad en el portal (médico, pantalla 18) y activación del portal (administrador) contra maya-main
 * (/api/v1/pacientes/{id}/documentos-portal y /configuracion-portal, mvp4.yaml).
 *
 * En maya-main cada documento se identifica por tipo (LABORATORIO, IMAGEN o NOTA) e id, y solo se pueden publicar los
 * validados o firmados (`publicable`).
 */
import { api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp4'
import type { ItemPortal, TipoItem, VistaPortal } from './api'

type DocumentoV1 = components['schemas']['DocumentoPortal']
type ConfiguracionV1 = components['schemas']['ConfiguracionPortal']

export async function vista(pacienteId: number): Promise<VistaPortal> {
  const [pagina, configuracion] = await Promise.all([
    api.get<{ contenido?: DocumentoV1[] }>(`/api/v1/pacientes/${pacienteId}/documentos-portal?tamano=100`),
    api.get<ConfiguracionV1>('/api/v1/configuracion-portal'),
  ])
  const items: ItemPortal[] = (pagina.contenido ?? []).map((d) => ({
    tipo: d.tipo,
    id: d.id,
    titulo: d.nombre,
    fecha: d.fecha,
    validado: d.publicable,
    visible: d.visible,
  }))
  return { portalActivo: configuracion.activo, institucion: '', items }
}

export async function guardar(pacienteId: number, cambios: { tipo: TipoItem; id: number; visible: boolean }[]): Promise<VistaPortal> {
  await api.put<void>(`/api/v1/pacientes/${pacienteId}/documentos-portal`, {
    cambios: cambios.map((c) => ({ tipo: c.tipo, id: c.id, visible: c.visible })),
  })
  return vista(pacienteId)
}

export const configuracion = () => api.get<ConfiguracionV1>('/api/v1/configuracion-portal')
export const cambiarConfiguracion = (activo: boolean) => api.put<ConfiguracionV1>('/api/v1/configuracion-portal', { activo })
