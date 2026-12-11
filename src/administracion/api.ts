import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { esMayaMain } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import * as v1 from './apiV1'
import * as agendaV1 from '../agenda/apiV1'
import type { Rol } from '../shared/layout/menus'

export type EstadoUsuario = 'ACTIVO' | 'BLOQUEADA' | 'PENDIENTE' | 'BAJA_PROGRAMADA' | 'BAJA' | 'VENCIDA'

export interface UsuarioPersonal {
  id: number
  usuario: string
  correo: string
  nombre: string
  rol: Rol
  rolEtiqueta: string
  especialidad: string | null
  cedulaProfesional: string | null
  consultorio: string | null
  area: string | null
  telefono: string | null
  ultimoAcceso: string | null
  ultimoAccesoFallido: boolean
  estado: EstadoUsuario
  fechaAlta: string | null
  fechaBaja: string | null
  motivoBaja: string | null
  vigenciaHasta: string | null
  /** Recepción/enfermería: médicos cuyo consultorio atiende (los ve en «Citas del consultorio»). */
  medicoIds?: number[]
  /** Especialista de imagenología: modalidades que ve e interpreta (US, DX, CT); vacío, todas (solo maya-main). */
  modalidades?: Modalidad[]
}

export type Modalidad = 'US' | 'DX' | 'CT'
export const MODALIDADES: { valor: Modalidad; etiqueta: string }[] = [
  { valor: 'US', etiqueta: 'Ultrasonido' },
  { valor: 'DX', etiqueta: 'Rayos X' },
  { valor: 'CT', etiqueta: 'Tomografía' },
]
/** «Ultrasonido · Rayos X»; sin modalidades, «Todas las modalidades». */
export const textoModalidades = (m: Modalidad[] | undefined) =>
  m && m.length > 0 ? MODALIDADES.filter((x) => m.includes(x.valor)).map((x) => x.etiqueta).join(' · ') : 'Todas las modalidades'

/** Perfiles del alta (pantalla 16), en el orden del mockup. */
export const PERFILES: { rol: Rol; etiqueta: string }[] = [
  { rol: 'MEDICO', etiqueta: 'Médico' },
  { rol: 'RECEPCION', etiqueta: 'Recepción' },
  { rol: 'RECEPCION_LABORATORIO', etiqueta: 'Recepción de laboratorio' },
  { rol: 'RECEPCION_GABINETE', etiqueta: 'Recepción de imagenología' },
  { rol: 'LABORATORISTA', etiqueta: 'Laboratorista' },
  { rol: 'ESPECIALISTA_IMAGEN', etiqueta: 'Radiólogo' },
  { rol: 'ENFERMERIA', etiqueta: 'Enfermería' },
  { rol: 'AUDITOR', etiqueta: 'Auditor' },
  { rol: 'ADMIN', etiqueta: 'Administrador' },
]

export const etiquetaRol = (rol: Rol) => PERFILES.find((p) => p.rol === rol)?.etiqueta ?? rol

export interface Alta {
  nombreCompleto: string
  correo: string
  rol: Rol
  curp?: string
  telefono?: string
  cedulaProfesional?: string
  especialidad?: string
  cedulaEspecialidad?: string
  consultorio?: string
  horario?: string
  duracionCitaMin?: number
  area?: string
  turno?: string
  agendas?: string
  vigenciaHasta?: string
  fechaAlta?: string
  modalidades?: Modalidad[]
  /** Recepción/enfermería: médicos cuyo consultorio atiende. */
  medicoIds?: number[]
}

export interface Impacto {
  fechaEfectiva: string
  citasPendientes: number
  notasSinFirmar: number
}

export interface Baja {
  motivo: string
  fechaEfectiva: string
  reasignarA?: number
  avisarPacientes: boolean
}

const CLAVE = ['admin', 'usuarios'] as const

export function useUsuarios() {
  return useQuery({ queryKey: CLAVE, queryFn: () => (esMayaMain() ? v1.listar() : api.get<UsuarioPersonal[]>('/api/admin/usuarios')) })
}

function useAccion<V>(fn: (v: V) => Promise<UsuarioPersonal>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE }),
  })
}

export const useCrearUsuario = () => useAccion((alta: Alta) => (esMayaMain() ? v1.crear(alta) : api.post<UsuarioPersonal>('/api/admin/usuarios', alta)))

export const useCambiarRol = () =>
  useAccion(({ id, rol, modalidades, medicoIds }: { id: number; rol: Rol; modalidades?: Modalidad[]; medicoIds?: number[] }) =>
    esMayaMain() ? v1.cambiarRol(id, rol, modalidades, medicoIds) : api.put<UsuarioPersonal>(`/api/admin/usuarios/${id}/rol`, { rol }),
  )

export const useDesbloquear = () =>
  useAccion((id: number) => (esMayaMain() ? v1.desbloquear(id) : api.post<UsuarioPersonal>(`/api/admin/usuarios/${id}/desbloqueo`)))

export const useReenviarEnlace = () =>
  useAccion((id: number) => (esMayaMain() ? v1.enviarEnlace(id) : api.post<UsuarioPersonal>(`/api/admin/usuarios/${id}/enlace`)))

export const useReactivar = () =>
  useAccion((id: number) => (esMayaMain() ? v1.reactivar(id) : api.post<UsuarioPersonal>(`/api/admin/usuarios/${id}/reactivacion`)))

export const useDarDeBaja = () =>
  useAccion(({ id, baja }: { id: number; baja: Baja }) =>
    esMayaMain() ? v1.darDeBaja(id, baja) : api.post<UsuarioPersonal>(`/api/admin/usuarios/${id}/baja`, baja),
  )

export function useImpactoBaja(id: number | null, fecha: string) {
  return useQuery({
    queryKey: ['admin', 'impacto', id, fecha],
    queryFn: () =>
      esMayaMain() && id !== null ? v1.impacto(id, fecha) : api.get<Impacto>(`/api/admin/usuarios/${id}/impacto-baja?fecha=${fecha}`),
    enabled: id !== null && /^\d{4}-\d{2}-\d{2}$/.test(fecha),
  })
}

export interface Medico {
  id: number
  nombre: string
  especialidad: string | null
}

export function useMedicos() {
  return useQuery({ queryKey: ['medicos'], queryFn: () => (esMayaMain() ? agendaV1.medicos() : api.get<Medico[]>('/api/medicos')) })
}

export function useDefinirContrasena() {
  return useMutation({
    mutationFn: (datos: { token: string; contrasena: string }) =>
      esMayaMain() ? v1.definirContrasena(datos.token, datos.contrasena) : api.post<void>('/api/auth/definir-contrasena', datos),
  })
}

const FORMATO_ACCESO = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** "26/11 08:02 · fallido", como la columna «Último acceso» del mockup 15. */
export function ultimoAcceso(u: UsuarioPersonal): string {
  if (!u.ultimoAcceso) return 'Sin accesos'
  const p = Object.fromEntries(FORMATO_ACCESO.formatToParts(new Date(u.ultimoAcceso)).map((x) => [x.type, x.value]))
  return `${p.day}/${p.month} ${p.hour}:${p.minute}${u.ultimoAccesoFallido ? ' · fallido' : ''}`
}

/** "2026-10-02" → "02/10/2026". */
export const fechaCorta = (iso: string) => iso.split('-').reverse().join('/')
