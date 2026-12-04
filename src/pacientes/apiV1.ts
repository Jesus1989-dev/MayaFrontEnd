/**
 * Pacientes contra maya-main (/api/v1, contrato mvp1.yaml). Traduce entre los tipos que ya usan las pantallas
 * (api.ts) y los de maya-main, para que el formulario de registro y el buscador no cambien.
 *
 * Diferencias que se resuelven aquí:
 * - La búsqueda viene paginada y solo trae id, expediente, nombre, CURP y nacimiento: el sexo sale de la CURP.
 * - Las entidades van por clave INEGI ("09"), no por nombre.
 * - Sexo: NO_BINARIO del frontend es INDETERMINADO en maya-main.
 * - Los archivos no se suben aparte: los documentos de los tutores viajan en el mismo multipart del alta y la foto
 *   se sube después con PUT /pacientes/{id}/foto. Por eso, con maya-main, "subir" un archivo solo lo guarda en
 *   memoria (archivoLocal) hasta enviar el registro.
 * - No hay catálogo de códigos postales (licencia de SEPOMEX): la colonia y el municipio se capturan a mano.
 * - Tipo de identificador, número y RFC no existen en maya-main (pacientes sin CURP: pendiente de diseño).
 */
import { ApiError, api } from '../shared/api/cliente'
import type { ArchivoSubido } from '../shared/api/archivos'
import type { components } from '../shared/api/v1/mvp1'
import type { Sexo } from './curp'
import type { PacienteResumen, SolicitudRegistro } from './api'

type PacienteV1 = components['schemas']['Paciente']
type ResumenV1 = components['schemas']['PacienteResumen']
type PaginaV1 = components['schemas']['PaginaPacientes']
type AltaV1 = components['schemas']['PacienteAlta']
type EntidadV1 = components['schemas']['EntidadFederativa']
type ExistenteV1 = components['schemas']['PacienteExistente']

// ---------- Archivos en memoria hasta registrar ----------

const archivos = new Map<string, File>()
let consecutivo = 0

/** Guarda el archivo en memoria y devuelve un id local ("local:N") que el formulario usa como si estuviera subido. */
export function guardarArchivoLocal(archivo: File): ArchivoSubido {
  consecutivo += 1
  const id = `local:${consecutivo}`
  archivos.set(id, archivo)
  return { id, nombre: archivo.name, tipoContenido: archivo.type, tamano: archivo.size }
}

function archivoLocal(id: string | null | undefined): File | undefined {
  return id ? archivos.get(id) : undefined
}

// ---------- Conversiones ----------

const SEXO_DE_LETRA: Record<string, Sexo> = { H: 'HOMBRE', M: 'MUJER', X: 'NO_BINARIO' }

/** Edad cumplida a la fecha de hoy. */
export function edad(fechaNacimiento: string, hoy = new Date()): number {
  const [a, m, d] = fechaNacimiento.split('-').map(Number)
  let anios = hoy.getFullYear() - a
  if (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d)) anios -= 1
  return anios
}

function base(id: number, numeroExpediente: string, nombreCompleto: string, curp: string, fechaNacimiento: string): PacienteResumen {
  return {
    id,
    numeroExpediente,
    nombreCompleto,
    curp,
    tipoIdentificador: 'OTRO',
    identificador: '',
    rfc: null,
    fechaNacimiento,
    edad: edad(fechaNacimiento),
    sexo: SEXO_DE_LETRA[curp.charAt(10)] ?? 'NO_BINARIO',
    telefono: null,
    correo: null,
  }
}

export function deResumen(p: ResumenV1): PacienteResumen {
  return base(p.id, p.numeroExpediente, p.nombreCompleto, p.curp, p.fechaNacimiento)
}

export function dePaciente(p: PacienteV1): PacienteResumen {
  return {
    ...base(p.id, p.numeroExpediente, p.nombreCompleto, p.curp, p.fechaNacimiento),
    edad: p.edad ?? edad(p.fechaNacimiento),
    sexo: p.sexo === 'INDETERMINADO' ? 'NO_BINARIO' : p.sexo,
    telefono: p.telefono ?? null,
    correo: p.correo,
    alergias: p.alergias ?? null,
    fotoArchivoId: p.tieneFoto ? `paciente:${p.id}` : null,
  }
}

// ---------- Entidades federativas (por clave) ----------

let entidades: EntidadV1[] | null = null

async function catalogoEntidades(): Promise<EntidadV1[]> {
  entidades ??= await api.get<EntidadV1[]>('/api/v1/catalogos/entidades-federativas')
  return entidades
}

/** Nombres para los selectores del formulario (el frontend trabaja con nombres). */
export async function nombresDeEntidades(): Promise<string[]> {
  return (await catalogoEntidades()).map((e) => e.nombre)
}

function clave(nombre: string, lista: EntidadV1[]): string {
  return lista.find((e) => e.nombre === nombre)?.clave ?? nombre
}

const vacio = (texto: string) => (texto.trim() ? texto.trim() : undefined)

/** "Resolución judicial" en el texto libre del formulario → RESOLUCION_JUDICIAL; si no, acta de nacimiento. */
const documentoTutor = (texto: string): components['schemas']['DocumentoTutor'] =>
  /resoluci/i.test(texto) ? 'RESOLUCION_JUDICIAL' : 'ACTA_NACIMIENTO'

export function aAlta(s: SolicitudRegistro, lista: EntidadV1[]): AltaV1 {
  const contacto = s.contactoEmergencia
  const conContacto = [contacto.nombre, contacto.parentesco, contacto.telefono].some((v) => v.trim())
  return {
    nombres: s.nombres.trim(),
    primerApellido: s.primerApellido.trim(),
    segundoApellido: vacio(s.segundoApellido),
    curp: s.curp,
    fechaNacimiento: s.fechaNacimiento,
    sexo: s.sexo === 'NO_BINARIO' ? 'INDETERMINADO' : s.sexo,
    estadoCivil: s.estadoCivil,
    entidadNacimiento: clave(s.entidadNacimiento, lista),
    correo: s.correo.trim(),
    telefono: vacio(s.telefono),
    ocupacion: vacio(s.ocupacion),
    domicilio: {
      calle: s.domicilio.calle.trim(),
      numeroExterior: s.domicilio.numeroExterior.trim(),
      numeroInterior: vacio(s.domicilio.numeroInterior) ?? null,
      codigoPostal: s.domicilio.codigoPostal,
      colonia: s.domicilio.colonia.trim(),
      municipioAlcaldia: s.domicilio.municipio.trim(),
      localidad: vacio(s.domicilio.localidad) ?? null,
      entidadResidencia: clave(s.domicilio.entidad, lista),
    },
    contactoEmergencia: conContacto ? contacto : undefined,
    tutores: s.tutores.length
      ? s.tutores.map((t) => ({
          curp: t.curp,
          nombreCompleto: t.nombreCompleto.trim(),
          parentesco: t.parentesco.trim(),
          telefono: t.telefono.trim(),
          correo: t.correo.trim(),
          documentoAcredita: documentoTutor(t.documentoAcredita),
          aceptaAvisoPrivacidad: true as const,
        }))
      : undefined,
  }
}

/** Nombres de campo de maya-main que el formulario llama distinto. */
function campoDelFormulario(campo: string): string {
  return campo
    .replace('domicilio.municipioAlcaldia', 'domicilio.municipio')
    .replace('domicilio.entidadResidencia', 'domicilio.entidad')
    .replace(/^documentoTutor(\d)$/, (_, n: string) => `tutores[${Number(n) - 1}].documentoArchivoId`)
}

// ---------- Operaciones ----------

export async function buscar(q: string): Promise<PacienteResumen[]> {
  const pagina = await api.get<PaginaV1>(`/api/v1/pacientes?q=${encodeURIComponent(q)}&tamano=20`)
  return (pagina.contenido ?? []).map(deResumen)
}

export async function obtener(id: number): Promise<PacienteResumen> {
  return dePaciente(await api.get<PacienteV1>(`/api/v1/pacientes/${id}`))
}

export async function registrar(s: SolicitudRegistro): Promise<PacienteResumen> {
  const alta = aAlta(s, await catalogoEntidades())
  let creado: PacienteV1
  try {
    if (s.tutores.length) {
      const datos = new FormData()
      datos.append('datos', new Blob([JSON.stringify(alta)], { type: 'application/json' }))
      s.tutores.forEach((t, i) => {
        const archivo = archivoLocal(t.documentoArchivoId)
        if (archivo) datos.append(`documentoTutor${i + 1}`, archivo)
      })
      creado = await api.formulario<PacienteV1>('POST', '/api/v1/pacientes', datos)
    } else {
      creado = await api.post<PacienteV1>('/api/v1/pacientes', alta)
    }
  } catch (e) {
    throw adaptarError(e, s.curp)
  }
  const foto = archivoLocal(s.fotoArchivoId)
  if (foto) {
    const datos = new FormData()
    datos.append('foto', foto)
    await api.formulario<unknown>('PUT', `/api/v1/pacientes/${creado.id}/foto`, datos)
    creado = { ...creado, tieneFoto: true }
  }
  return dePaciente(creado)
}

/** CURP repetida: el formulario espera el paciente existente en `datos.paciente`; los campos, con sus nombres. */
function adaptarError(e: unknown, curp: string): unknown {
  if (!(e instanceof ApiError)) return e
  const existente = e.datos.pacienteExistente as ExistenteV1 | undefined
  const datos = existente
    ? { ...e.datos, paciente: base(existente.id, existente.numeroExpediente, existente.nombreCompleto, curp, existente.fechaNacimiento) }
    : e.datos
  const errores = e.errores.map((c) => ({ ...c, campo: campoDelFormulario(c.campo) }))
  return new ApiError(e.status, e.codigo, e.message, errores, datos)
}
