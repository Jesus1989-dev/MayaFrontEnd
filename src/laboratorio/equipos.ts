import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp2'
import type { CambioEquipo } from '../shared/equipos/motivos'

/** Equipos del laboratorio con su estado (maya-main, reunión con el cliente del 04/12). */
export type EquipoLaboratorio = components['schemas']['EquipoLaboratorio']

const CLAVE = ['laboratorio', 'equipos'] as const

export function useEquiposLaboratorio() {
  return useQuery({ queryKey: CLAVE, queryFn: () => api.get<EquipoLaboratorio[]>('/api/v1/equipos-laboratorio') })
}

/** Fuera de servicio con su motivo (y observaciones con «Otro»), o disponible; lo cambia el laboratorista. */
export function useCambiarEquipo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, estado, motivo, observaciones }: CambioEquipo) =>
      api.put<EquipoLaboratorio>(`/api/v1/equipos-laboratorio/${id}/estado`, { estado, motivo, observaciones }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE }),
  })
}
