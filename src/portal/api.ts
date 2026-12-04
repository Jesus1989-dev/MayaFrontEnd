import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { esMayaMain } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import * as v1 from './apiV1'

/** ESTUDIO y NOTA en el backend actual; LABORATORIO, IMAGEN y NOTA en maya-main. */
export type TipoItem = 'ESTUDIO' | 'NOTA' | 'LABORATORIO' | 'IMAGEN'

export interface ItemPortal {
  tipo: TipoItem
  id: number
  titulo: string
  fecha: string
  validado: boolean
  visible: boolean
}

export interface VistaPortal {
  portalActivo: boolean
  institucion: string
  items: ItemPortal[]
}

export const claveItem = (i: { tipo: TipoItem; id: number }) => `${i.tipo}-${i.id}`

export function usePortalPaciente(pacienteId: number | null) {
  return useQuery({
    queryKey: ['portal', pacienteId ?? 0],
    queryFn: () =>
      esMayaMain() && pacienteId !== null ? v1.vista(pacienteId) : api.get<VistaPortal>(`/api/pacientes/${pacienteId}/portal`),
    enabled: pacienteId !== null,
    retry: false,
  })
}

export function useGuardarPortal(pacienteId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (items: { tipo: TipoItem; id: number; visible: boolean }[]) =>
      esMayaMain() ? v1.guardar(pacienteId, items) : api.put<VistaPortal>(`/api/pacientes/${pacienteId}/portal`, { items }),
    onSuccess: (vista) => queryClient.setQueryData(['portal', pacienteId], vista),
  })
}

export function useConfiguracionPortal() {
  return useQuery({ queryKey: ['portal', 'configuracion'], queryFn: () => (esMayaMain() ? v1.configuracion() : api.get<{ activo: boolean }>('/api/portal/configuracion')) })
}

export function useCambiarConfiguracion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (activo: boolean) =>
      esMayaMain() ? v1.cambiarConfiguracion(activo) : api.put<{ activo: boolean }>('/api/portal/configuracion', { activo }),
    onSuccess: (c) => queryClient.setQueryData(['portal', 'configuracion'], c),
  })
}
