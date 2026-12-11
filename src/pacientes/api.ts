import { useMutation, useQuery } from '@tanstack/react-query'
import { esMayaMain } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import * as v1 from './apiV1'
import type { Sexo } from './curp'

export type TipoIdentificador = 'NSS' | 'ISSSTE' | 'OTRO'
export type EstadoCivil = 'SOLTERO' | 'CASADO' | 'UNION_LIBRE' | 'SEPARADO' | 'DIVORCIADO' | 'VIUDO'

export const TIPOS_IDENTIFICADOR: Record<TipoIdentificador, string> = {
  NSS: 'NSS (IMSS)',
  ISSSTE: 'ISSSTE',
  OTRO: 'Otro',
}

export const SEXOS: Record<Sexo, string> = { MUJER: 'Mujer', HOMBRE: 'Hombre', NO_BINARIO: 'No binario' }

export const ESTADOS_CIVILES: Record<EstadoCivil, string> = {
  SOLTERO: 'Soltero(a)',
  CASADO: 'Casado(a)',
  UNION_LIBRE: 'Unión libre',
  SEPARADO: 'Separado(a)',
  DIVORCIADO: 'Divorciado(a)',
  VIUDO: 'Viudo(a)',
}

export interface PacienteResumen {
  id: number
  numeroExpediente: string
  nombreCompleto: string
  curp: string
  tipoIdentificador: TipoIdentificador
  identificador: string
  rfc: string | null
  fechaNacimiento: string
  edad: number
  sexo: Sexo
  telefono: string | null
  correo: string | null
  alergias?: string | null
  fotoArchivoId?: string | null
  /** maya-main: médico que lleva su seguimiento; define la cita subsecuente y el médico por defecto. */
  medicoSeguimientoId?: number | null
}

export interface TutorSolicitud {
  curp: string
  nombreCompleto: string
  parentesco: string
  telefono: string
  correo: string
  documentoAcredita: string
  documentoArchivoId: string | null
  aceptaAvisoPrivacidad: boolean
}

export interface SolicitudRegistro {
  tipoIdentificador: TipoIdentificador
  identificador: string
  curp: string
  rfc: string
  nombres: string
  primerApellido: string
  segundoApellido: string
  fechaNacimiento: string
  sexo: Sexo
  estadoCivil: EstadoCivil
  ocupacion: string
  entidadNacimiento: string
  telefono: string
  correo: string
  domicilio: {
    calle: string
    numeroExterior: string
    numeroInterior: string
    codigoPostal: string
    colonia: string
    municipio: string
    entidad: string
    localidad: string
  }
  contactoEmergencia: { nombre: string; parentesco: string; telefono: string }
  tutores: TutorSolicitud[]
  fotoArchivoId: string | null
}

export interface DatosCodigoPostal {
  codigoPostal: string
  municipio: string
  entidad: string
  ciudad: string | null
  colonias: string[]
}

/** Búsqueda por CURP, nombre o expediente, contra el backend que esté activo. */
export const buscarPacientes = (q: string) =>
  esMayaMain() ? v1.buscar(q) : api.get<PacienteResumen[]>(`/api/pacientes?q=${encodeURIComponent(q)}`)

export function useBuscarPacientes(q: string) {
  return useQuery({
    queryKey: ['pacientes', 'buscar', q],
    queryFn: () => buscarPacientes(q),
    enabled: q.trim().length >= 2,
  })
}

export function useRegistrarPaciente() {
  return useMutation({
    mutationFn: (solicitud: SolicitudRegistro) =>
      esMayaMain() ? v1.registrar(solicitud) : api.post<PacienteResumen>('/api/pacientes', solicitud),
  })
}

export function useCodigoPostal(cp: string) {
  return useQuery({
    queryKey: ['catalogos', 'cp', cp],
    queryFn: () => api.get<DatosCodigoPostal>(`/api/catalogos/cp/${cp}`),
    // maya-main no tiene catálogo de códigos postales (licencia de SEPOMEX): colonia y municipio se capturan a mano.
    enabled: /^\d{5}$/.test(cp) && !esMayaMain(),
    retry: false,
    staleTime: Infinity,
  })
}

export function useEntidades() {
  return useQuery({
    queryKey: ['catalogos', 'entidades'],
    queryFn: () => (esMayaMain() ? v1.nombresDeEntidades() : api.get<string[]>('/api/catalogos/entidades')),
    staleTime: Infinity,
  })
}
