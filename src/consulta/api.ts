import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { EstadoCita, TipoCita } from '../agenda/api'
import type { PacienteResumen } from '../pacientes/api'
import { esMayaMain } from '../shared/api/backend'
import { ApiError, api } from '../shared/api/cliente'
import * as v1 from './apiV1'

export type SistemaCie = 'CIE10' | 'CIE11'

export interface Diagnostico {
  sistema: SistemaCie
  codigo: string
  descripcion: string
}

export interface VistaAdenda {
  texto: string
  autor: string
  fecha: string
}

export interface VistaNota {
  id: number
  citaId: number
  pacienteId: number
  medicoId: number
  medico: string
  subjetivo: string | null
  objetivo: string | null
  diagnosticoPresuntivo: Diagnostico | null
  diagnosticoFinal: Diagnostico | null
  plan: string | null
  notaEvolucion: string | null
  estado: 'BORRADOR' | 'FIRMADA'
  actualizadaEn: string
  firmadaEn: string | null
  adendas: VistaAdenda[]
  /** maya-main: nota de corrección (en lugar de adendas). Esta nota corrige a otra, con su motivo. */
  corrigeANotaId?: number | null
  motivoCorreccion?: string | null
  /** maya-main: una corrección firmada reemplazó a esta nota, que se conserva intacta. */
  reemplazadaPorNotaId?: number | null
  /** maya-main: diagnóstico final registrado después de firmar (fecha y médico). */
  diagnosticoFinalRegistrado?: { fecha: string; medico: string } | null
}

export interface ContextoConsulta {
  cita: { id: number; hora: string; fecha: string; tipo: TipoCita; motivo: string; estado: EstadoCita; medicoId: number }
  paciente: PacienteResumen
  somatometria: string | null
  nota: VistaNota | null
}

export interface SolicitudNota {
  subjetivo: string
  objetivo: string
  diagnosticoPresuntivo: { sistema: SistemaCie; codigo: string } | null
  diagnosticoFinal: { sistema: SistemaCie; codigo: string } | null
  plan: string
  notaEvolucion: string
}

export const textoDiagnostico = (d: Diagnostico) => `${d.codigo} · ${d.descripcion}`

export const NOMBRE_SISTEMA: Record<SistemaCie, string> = { CIE10: 'CIE-10', CIE11: 'CIE-11' }

const claveContexto = (citaId: number) => ['consulta', citaId] as const

export function useContextoConsulta(citaId: number | null) {
  return useQuery({
    queryKey: claveContexto(citaId ?? 0),
    queryFn: () =>
      esMayaMain() && citaId !== null ? v1.contexto(citaId) : api.get<ContextoConsulta>(`/api/consultas/cita/${citaId}`),
    enabled: citaId !== null,
    retry: false,
  })
}

export function useGuardarNota(citaId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ solicitud, firmar }: { solicitud: SolicitudNota; firmar: boolean }) =>
      esMayaMain()
        ? v1.guardar(citaId, queryClient.getQueryData<ContextoConsulta>(claveContexto(citaId))?.nota?.id ?? null, solicitud, firmar)
        : firmar
        ? api.post<VistaNota>(`/api/consultas/cita/${citaId}/nota/firmar`, solicitud)
        : api.put<VistaNota>(`/api/consultas/cita/${citaId}/nota`, solicitud),
    onSuccess: (nota) => {
      queryClient.setQueryData<ContextoConsulta>(claveContexto(citaId), (c) => (c ? { ...c, nota } : c))
      void queryClient.invalidateQueries({ queryKey: ['citas', 'hoy'] })
      if (nota.estado === 'FIRMADA') void queryClient.invalidateQueries({ queryKey: ['notas', nota.pacienteId] })
    },
  })
}

export function useNotasDePaciente(pacienteId: number) {
  return useQuery({
    queryKey: ['notas', pacienteId],
    queryFn: () =>
      esMayaMain() ? v1.notasDePaciente(pacienteId) : api.get<VistaNota[]>(`/api/pacientes/${pacienteId}/notas`),
  })
}

export function useAgregarAdenda() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ notaId, texto }: { notaId: number; texto: string }) =>
      api.post<VistaNota>(`/api/notas/${notaId}/adendas`, { texto }),
    onSuccess: (nota) => {
      void queryClient.invalidateQueries({ queryKey: ['notas', nota.pacienteId] })
      queryClient.setQueryData<ContextoConsulta>(claveContexto(nota.citaId), (c) => (c ? { ...c, nota } : c))
    },
  })
}

export function useBuscarCie(sistema: SistemaCie, q: string) {
  return useQuery({
    queryKey: ['cie', sistema, q],
    queryFn: () =>
      esMayaMain()
        ? v1.buscarDiagnosticos(sistema, q)
        : api.get<Diagnostico[]>(`/api/catalogos/cie?sistema=${sistema}&q=${encodeURIComponent(q)}`),
    enabled: q.trim().length >= 2,
    staleTime: Infinity,
  })
}

export function useActualizarAlergias(citaId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ pacienteId, alergias }: { pacienteId: number; alergias: string }) =>
      esMayaMain()
        ? Promise.reject(new ApiError(501, 'NO_DISPONIBLE', 'maya-main todavía no permite editar las alergias después del registro.'))
        : api.put<PacienteResumen>(`/api/pacientes/${pacienteId}/alergias`, { alergias }),
    onSuccess: (paciente) =>
      queryClient.setQueryData<ContextoConsulta>(claveContexto(citaId), (c) =>
        c ? { ...c, paciente: { ...c.paciente, ...paciente } } : c,
      ),
  })
}

/** Las pantallas usan nota de corrección (maya-main) o adendas (backend actual). */
export const usaCorreccion = () => esMayaMain()

/**
 * maya-main: crea la nota de corrección de una nota firmada (respuesta de producto del 03/12: un SOAP nuevo, sin
 * adendas). La corrección queda como borrador de la misma cita, con el contenido copiado, para editarla y firmarla.
 */
export function useCorregirNota() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ notaId, motivo }: { notaId: number; motivo: string }) => v1.corregir(notaId, motivo),
    onSuccess: (nota) => {
      void queryClient.invalidateQueries({ queryKey: claveContexto(nota.citaId) })
      void queryClient.invalidateQueries({ queryKey: ['notas', nota.pacienteId] })
    },
  })
}

/** maya-main: registra una sola vez el diagnóstico final de una nota firmada que no lo traía. */
export function useRegistrarDiagnosticoFinal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ notaId, diagnostico }: { notaId: number; diagnostico: Diagnostico }) =>
      v1.registrarDiagnosticoFinal(notaId, diagnostico),
    onSuccess: (nota) => {
      void queryClient.invalidateQueries({ queryKey: ['notas', nota.pacienteId] })
      queryClient.setQueryData<ContextoConsulta>(claveContexto(nota.citaId), (c) => (c ? { ...c, nota } : c))
    },
  })
}
