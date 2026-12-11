/**
 * Administración del personal contra maya-main (/api/v1/personal, mvp1.yaml). Traduce a los tipos de
 * administracion/api.ts para que las pantallas 15, 16 y 17 no cambien.
 *
 * Diferencias que se resuelven aquí:
 * - El nombre va separado (nombres, primer y segundo apellido): se parte el "Nombre completo" del formulario.
 * - Roles: RADIOLOGO ↔ ESPECIALISTA_IMAGEN y ADMINISTRADOR ↔ ADMIN.
 * - El perfil es por rol: médico (cédula, especialidad del catálogo, consultorio, horario estructurado y duración),
 *   recepción o enfermería (médicos que atiende, turno y área) y los demás (cédula, área y vigencia del acceso).
 *   La especialidad se busca por nombre en el catálogo y el horario se lee del texto ("Lun a vie · 08:00 – 14:00").
 * - Estados: ACTIVO, BLOQUEADO y DADO_DE_BAJA; con una fecha de baja futura es "baja programada".
 * - "Enviar enlace" usa la recuperación de contraseña; "definir contraseña" es su confirmación.
 */
import { rolDelToken } from '../shared/api/backend'
import { api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp1'
import type { Rol } from '../shared/layout/menus'
import { hoyIso } from '../agenda/api'
import type { Alta, Baja, EstadoUsuario, Impacto, Modalidad, UsuarioPersonal } from './api'

type PersonalV1 = components['schemas']['Personal']
type AltaV1 = components['schemas']['PersonalAlta']
type PaginaV1 = components['schemas']['PaginaPersonal']
type RolV1 = components['schemas']['Rol']
type EspecialidadV1 = components['schemas']['Especialidad']
type ImpactoV1 = components['schemas']['ImpactoBaja']
type Dia = components['schemas']['HorarioConsulta']['dias'][number]

const A_V1: Partial<Record<Rol, RolV1>> = { ESPECIALISTA_IMAGEN: 'RADIOLOGO', ADMIN: 'ADMINISTRADOR' }
const DE_V1: Partial<Record<RolV1, Rol>> = { RADIOLOGO: 'ESPECIALISTA_IMAGEN', ADMINISTRADOR: 'ADMIN' }
export const rolV1 = (r: Rol): RolV1 => A_V1[r] ?? (r as RolV1)
export const rolDeV1 = (r: RolV1): Rol => DE_V1[r] ?? (r as Rol)

const ETIQUETAS: Record<Rol, string> = {
  MEDICO: 'Médico',
  RECEPCION: 'Recepción',
  ENFERMERIA: 'Enfermería',
  RECEPCION_LABORATORIO: 'Recepción de laboratorio',
  RECEPCION_GABINETE: 'Recepción de imagenología',
  LABORATORISTA: 'Laboratorista',
  ESPECIALISTA_IMAGEN: 'Radiólogo',
  AUDITOR: 'Auditor',
  ADMIN: 'Administrador',
}

/** "Lucía Fernanda Robles Soto" → nombres "Lucía Fernanda", apellidos "Robles" y "Soto". */
export function partirNombre(completo: string): { nombres: string; primerApellido: string; segundoApellido?: string } {
  const partes = completo.trim().split(/\s+/)
  if (partes.length <= 1) return { nombres: partes[0] ?? '', primerApellido: '' }
  if (partes.length === 2) return { nombres: partes[0], primerApellido: partes[1] }
  return { nombres: partes.slice(0, -2).join(' '), primerApellido: partes[partes.length - 2], segundoApellido: partes[partes.length - 1] }
}

const SEMANA: Dia[] = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'DOMINGO']
const INICIALES: Record<string, number> = { lun: 0, mar: 1, mie: 2, jue: 3, vie: 4, sab: 5, dom: 6 }

/** "Lun a vie · 08:00 – 14:00" → lunes a viernes de 08:00 a 14:00. Sin texto: lunes a viernes de 08:00 a 14:00. */
export function leerHorario(texto: string | undefined): components['schemas']['HorarioConsulta'] {
  const limpio = (texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const horas = limpio.match(/(\d{1,2}:\d{2})/g) ?? []
  const dias = [...limpio.matchAll(/\b(lun|mar|mie|jue|vie|sab|dom)/g)].map((m) => INICIALES[m[1]])
  let elegidos: Dia[] = SEMANA.slice(0, 5)
  if (dias.length >= 2 && /\ba\b/.test(limpio)) elegidos = SEMANA.slice(dias[0], dias[dias.length - 1] + 1)
  else if (dias.length >= 1) elegidos = dias.map((d) => SEMANA[d])
  const dosDigitos = (h: string) => h.padStart(5, '0')
  return { dias: elegidos, inicio: dosDigitos(horas[0] ?? '08:00'), fin: dosDigitos(horas[1] ?? '14:00') }
}

let especialidades: EspecialidadV1[] | null = null
async function catalogo(): Promise<EspecialidadV1[]> {
  especialidades ??= await api.get<EspecialidadV1[]>('/api/v1/catalogos/especialidades')
  return especialidades
}

const sinAcentos = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

async function especialidadId(nombre: string | undefined): Promise<number> {
  const lista = await catalogo()
  const buscado = sinAcentos(nombre ?? '')
  const exacta = lista.find((e) => sinAcentos(e.nombre) === buscado)
  const parcial = lista.find((e) => sinAcentos(e.nombre).includes(buscado) || buscado.includes(sinAcentos(e.nombre)))
  return (exacta ?? parcial ?? lista[0]).id
}

async function perfil(alta: Alta): Promise<AltaV1['perfil']> {
  if (alta.rol === 'MEDICO') {
    return {
      cedulaProfesional: alta.cedulaProfesional ?? '',
      especialidadId: await especialidadId(alta.especialidad),
      cedulaEspecialidad: alta.cedulaEspecialidad,
      consultorio: alta.consultorio ?? '',
      horario: leerHorario(alta.horario),
      duracionCitaMinutos: alta.duracionCitaMin ?? 30,
    }
  }
  if (alta.rol === 'RECEPCION' || alta.rol === 'ENFERMERIA') {
    return { medicoIds: alta.medicoIds ?? [], turno: alta.turno, area: alta.area ?? alta.agendas }
  }
  return {
    cedulaProfesional: alta.cedulaProfesional,
    area: alta.area ?? alta.especialidad,
    vigenciaAccesoHasta: alta.vigenciaHasta,
    ...(alta.rol === 'ESPECIALISTA_IMAGEN' ? { modalidades: alta.modalidades ?? [] } : {}),
  }
}

export async function aAlta(alta: Alta): Promise<AltaV1> {
  return {
    ...partirNombre(alta.nombreCompleto),
    curp: alta.curp ?? '',
    correoInstitucional: alta.correo,
    telefono: alta.telefono,
    fechaAlta: alta.fechaAlta ?? hoyIso(),
    rol: rolV1(alta.rol),
    perfil: await perfil(alta),
  }
}

function estado(p: PersonalV1, hoy = hoyIso()): EstadoUsuario {
  if (p.estado === 'DADO_DE_BAJA') return 'BAJA'
  if (p.estado === 'BLOQUEADO') return 'BLOQUEADA'
  if (p.fechaBaja && p.fechaBaja > hoy) return 'BAJA_PROGRAMADA'
  const vigencia = p.perfil && 'vigenciaAccesoHasta' in p.perfil ? p.perfil.vigenciaAccesoHasta : undefined
  if (vigencia && vigencia < hoy) return 'VENCIDA'
  return 'ACTIVO'
}

export function deUsuario(p: PersonalV1, lista: EspecialidadV1[]): UsuarioPersonal {
  const rol = rolDeV1(p.rol)
  const perfilV1 = p.perfil
  const medico = perfilV1 && 'especialidadId' in perfilV1 ? perfilV1 : null
  const conArea = perfilV1 && 'area' in perfilV1 ? perfilV1.area : undefined
  const cedula = perfilV1 && 'cedulaProfesional' in perfilV1 ? perfilV1.cedulaProfesional : undefined
  return {
    id: p.id,
    usuario: p.correoInstitucional.split('@')[0],
    correo: p.correoInstitucional,
    nombre: p.nombreCompleto,
    rol,
    rolEtiqueta: ETIQUETAS[rol],
    especialidad: medico ? (lista.find((e) => e.id === medico.especialidadId)?.nombre ?? null) : null,
    cedulaProfesional: cedula ?? null,
    consultorio: medico?.consultorio ?? null,
    area: conArea ?? null,
    telefono: p.telefono ?? null,
    ultimoAcceso: p.ultimoAcceso ?? null,
    ultimoAccesoFallido: p.ultimoAccesoFallido ?? false,
    estado: estado(p),
    fechaAlta: p.fechaAlta,
    fechaBaja: p.fechaBaja ?? null,
    motivoBaja: null,
    vigenciaHasta: perfilV1 && 'vigenciaAccesoHasta' in perfilV1 ? (perfilV1.vigenciaAccesoHasta ?? null) : null,
    medicoIds: perfilV1 && 'medicoIds' in perfilV1 ? (perfilV1.medicoIds ?? []) : undefined,
    modalidades: perfilV1 && 'modalidades' in perfilV1 ? (perfilV1.modalidades ?? []) : [],
  }
}

async function convertir(p: PersonalV1): Promise<UsuarioPersonal> {
  return deUsuario(p, await catalogo())
}

export async function listar(): Promise<UsuarioPersonal[]> {
  // El auditor lee el personal, pero no el catálogo de especialidades (403): ve la lista sin el nombre de la especialidad.
  const [pagina, lista] = await Promise.all([
    api.get<PaginaV1>('/api/v1/personal?tamano=100'),
    rolDelToken() === 'AUDITOR' ? [] : catalogo(),
  ])
  return ((pagina.contenido ?? []) as PersonalV1[]).map((p) => deUsuario(p, lista))
}

export async function crear(alta: Alta): Promise<UsuarioPersonal> {
  return convertir(await api.post<PersonalV1>('/api/v1/personal', await aAlta(alta)))
}

/**
 * Cambio de rol: maya-main reemplaza datos y perfil completos. Se conserva el perfil si es del mismo tipo; si no, va
 * uno vacío del rol nuevo (un médico nuevo necesita cédula y especialidad: lo rechaza con 400 y su motivo).
 */
export async function cambiarRol(id: number, rol: Rol, modalidades?: Modalidad[], medicoIds?: number[]): Promise<UsuarioPersonal> {
  const actual = await api.get<PersonalV1>(`/api/v1/personal/${id}`)
  const nuevo = rolV1(rol)
  const mismoTipo = (r: RolV1) => (r === 'MEDICO' ? 'M' : r === 'RECEPCION' || r === 'ENFERMERIA' ? 'R' : 'O')
  const perfilNuevo: AltaV1['perfil'] =
    actual.perfil && mismoTipo(actual.rol) === mismoTipo(nuevo)
      ? actual.perfil
      : mismoTipo(nuevo) === 'R'
        ? { medicoIds: [] }
        : mismoTipo(nuevo) === 'O'
          ? {}
          : (actual.perfil as AltaV1['perfil'])
  // Recepción/enfermería: el formulario puede cambiar los médicos cuyo consultorio atiende.
  const medicosActuales = (perfilNuevo as { medicoIds?: number[] }).medicoIds ?? []
  const conMedicos: AltaV1['perfil'] =
    mismoTipo(nuevo) === 'R'
      ? ({ ...(perfilNuevo as unknown as object), medicoIds: medicoIds ?? medicosActuales } as AltaV1['perfil'])
      : perfilNuevo
  // Especialista de imagenología: sus modalidades van en el perfil; en los demás roles el backend las ignora.
  const perfilFinal: AltaV1['perfil'] =
    nuevo === 'RADIOLOGO' && modalidades !== undefined ? { ...(conMedicos as object), modalidades } : conMedicos
  const cuerpo: AltaV1 = {
    nombres: actual.nombres,
    primerApellido: actual.primerApellido,
    segundoApellido: actual.segundoApellido,
    curp: actual.curp,
    correoInstitucional: actual.correoInstitucional,
    telefono: actual.telefono,
    fechaAlta: actual.fechaAlta,
    rol: nuevo,
    perfil: perfilFinal,
  }
  return convertir(await api.put<PersonalV1>(`/api/v1/personal/${id}`, cuerpo))
}

export const desbloquear = async (id: number) => convertir(await api.post<PersonalV1>(`/api/v1/personal/${id}/desbloqueo`))
export const reactivar = async (id: number) => convertir(await api.post<PersonalV1>(`/api/v1/personal/${id}/reactivacion`))

export async function darDeBaja(id: number, b: Baja): Promise<UsuarioPersonal> {
  return convertir(
    await api.post<PersonalV1>(`/api/v1/personal/${id}/baja`, {
      motivo: b.motivo,
      fechaEfectiva: b.fechaEfectiva,
      reasignarCitasAMedicoId: b.reasignarA,
      avisarPacientes: b.avisarPacientes,
    }),
  )
}

export async function impacto(id: number, fecha: string): Promise<Impacto> {
  const r = await api.get<ImpactoV1>(`/api/v1/personal/${id}/impacto-baja?fecha=${fecha}`)
  return { fechaEfectiva: r.fechaEfectiva, citasPendientes: r.citasProgramadas, notasSinFirmar: r.notasEnBorrador }
}

/** Reenvía el enlace para definir la contraseña: en maya-main es la recuperación (el token llega a Mailpit). */
export async function enviarEnlace(id: number): Promise<UsuarioPersonal> {
  const [actual, sesion] = await Promise.all([
    api.get<PersonalV1>(`/api/v1/personal/${id}`),
    api.get<components['schemas']['UsuarioSesion']>('/api/v1/auth/sesion'),
  ])
  await api.post<unknown>('/api/v1/auth/recuperacion', { institucionId: sesion.institucion.id, correo: actual.correoInstitucional })
  return convertir(actual)
}

export async function definirContrasena(token: string, contrasena: string): Promise<void> {
  await api.post<void>('/api/v1/auth/recuperacion/confirmacion', { token, nuevaContrasena: contrasena })
}
