import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { EstadoCita, TipoCita } from '../agenda/api'
import type { PacienteResumen } from '../pacientes/api'
import { esMayaMain } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import { leerBorradorLocal } from '../shared/borradorLocal'
import * as v1 from './apiV1'
import * as pacientesV1 from '../pacientes/apiV1'

export type SistemaCie = 'CIE10' | 'CIE11'

/** Código del otro catálogo asociado al diagnóstico (al elegir CIE-10 se asocia el de CIE-11). */
export interface Equivalencia {
  sistema: SistemaCie
  codigo: string | null
  descripcion: string | null
  /** ELEGIDA: el médico eligió un código distinto del que sugiere la tabla de la OMS. */
  exactitud: 'EXACTA' | 'APROXIMADA' | 'SIN_EQUIVALENTE' | 'ELEGIDA'
}

export interface Diagnostico {
  sistema: SistemaCie
  codigo: string
  descripcion: string
  /** maya-main: equivalencia en el otro catálogo. El backend viejo no la trae. */
  equivalencia?: Equivalencia | null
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
  diagnosticoPresuntivo: ClaveDiagnostico | null
  diagnosticoFinal: ClaveDiagnostico | null
  plan: string
  notaEvolucion: string
}

/** Lo que se envía: el código y, si lo hay, el código del otro catálogo (CIE-11 si el diagnóstico es CIE-10). */
export interface ClaveDiagnostico {
  sistema: SistemaCie
  codigo: string
  codigoEquivalente?: string
}

export const claveDiagnostico = (d: Diagnostico): ClaveDiagnostico => ({
  sistema: d.sistema,
  codigo: d.codigo,
  ...(d.equivalencia?.codigo ? { codigoEquivalente: d.equivalencia.codigo } : {}),
})

export const textoDiagnostico = (d: Diagnostico) => `${d.codigo} · ${d.descripcion}`

/** "CIE-11 5A11 · Diabetes mellitus tipo 2 (aproximada)", o null si no hay equivalencia que mostrar. */
export function textoEquivalencia(d: Diagnostico): string | null {
  const e = d.equivalencia
  if (!e) return null
  if (e.exactitud === 'SIN_EQUIVALENTE' || !e.codigo) return `${NOMBRE_SISTEMA[e.sistema]}: sin equivalente`
  const nota = e.exactitud === 'APROXIMADA' ? ' (aproximada)' : e.exactitud === 'ELEGIDA' ? ' (elegido por el médico)' : ''
  return `${NOMBRE_SISTEMA[e.sistema]} ${e.codigo} · ${e.descripcion ?? ''}${nota}`
}

/** Diagnóstico con su equivalencia en una línea, para las notas firmadas y los resúmenes. */
export const textoDiagnosticoCompleto = (d: Diagnostico) => {
  const equivalencia = textoEquivalencia(d)
  return equivalencia ? `${NOMBRE_SISTEMA[d.sistema]} ${textoDiagnostico(d)} — ${equivalencia}` : textoDiagnostico(d)
}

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
        ? pacientesV1.cambiarAlergias(pacienteId, alergias)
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

/** Antecedentes del paciente que pide la NOM-024 (demo con el cliente del 04/12). */
export interface Antecedentes {
  heredofamiliares: string
  personalesPatologicos: string
  personalesNoPatologicos: string
  /** Los tres escritos: lo exige la consulta de primera vez antes de firmar. */
  completos: boolean
  /** Antecedentes completos (etapa 3 de la historia clínica); nulo si se capturaron solo como texto. */
  detalle: AntecedentesDetalle | null
  actualizadosPor: string | null
  actualizadosEn: string | null
}

export type AntecedentesDetalle = import('../shared/api/v1/mvp1').components['schemas']['AntecedentesDetalle']

export const antecedentesCompletos = (a: Pick<Antecedentes, 'heredofamiliares' | 'personalesPatologicos' | 'personalesNoPatologicos'>) =>
  [a.heredofamiliares, a.personalesPatologicos, a.personalesNoPatologicos].every((t) => t.trim() !== '')

/** Solo maya-main tiene antecedentes; con el backend viejo la sección no se muestra. */
export const usaAntecedentes = () => esMayaMain()

export function useAntecedentes(pacienteId: number | null) {
  return useQuery({
    queryKey: ['antecedentes', pacienteId ?? 0],
    queryFn: () => v1.antecedentes(pacienteId!),
    enabled: pacienteId !== null && usaAntecedentes(),
  })
}

export function useGuardarAntecedentesDetalle(pacienteId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (detalle: AntecedentesDetalle) => v1.guardarAntecedentesDetalle(pacienteId, detalle),
    onSuccess: (guardados) => queryClient.setQueryData(['antecedentes', pacienteId], guardados),
  })
}

export function useGuardarAntecedentes(pacienteId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (a: Pick<Antecedentes, 'heredofamiliares' | 'personalesPatologicos' | 'personalesNoPatologicos'>) =>
      v1.guardarAntecedentes(pacienteId, a),
    onSuccess: (guardados) => queryClient.setQueryData(['antecedentes', pacienteId], guardados),
  })
}

/** Clave del borrador de la nota que se guarda en este equipo mientras se escribe la consulta. */
export const claveBorradorNota = (citaId: number) => `nota-${citaId}`

/**
 * Diagnóstico presuntivo de la consulta, para la solicitud de estudios (revisión del 07/12: si el médico escribía el
 * diagnóstico y pasaba a la solicitud sin «Guardar borrador», la solicitud salía vacía). Como la consulta: lo que se
 * escribe en este equipo y aún no se guarda manda sobre la nota del servidor, salvo que la nota ya esté firmada.
 */
export function presuntivoDeLaConsulta(contexto: ContextoConsulta): Diagnostico | null {
  const servidor = contexto.nota?.diagnosticoPresuntivo ?? null
  if (contexto.nota?.estado === 'FIRMADA') return servidor
  const local = leerBorradorLocal<{ diagnosticoPresuntivo?: Diagnostico | null }>(claveBorradorNota(contexto.cita.id))
  return local?.diagnosticoPresuntivo ?? servidor
}
