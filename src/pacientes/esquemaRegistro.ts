import { z } from 'zod'
import type { SolicitudRegistro } from './api'
import { calcularEdad, esCurpValida, normalizarCurp } from './curp'

// Mismas reglas que SolicitudRegistro.java; el servidor vuelve a validar todo.
const TELEFONO = /^[\d\s()+-]{10,20}$/
const CORREO = /.+@.+\..+/
const RFC = /^[A-ZÑ&]{4}\d{6}[A-Z\d]{3}$/

export const MENSAJE_CURP = 'CURP no válida. Revisa las 18 posiciones.'
const MENSAJE_CORREO = 'Escribe un correo válido, por ejemplo nombre@dominio.com'
const MENSAJE_TELEFONO = 'Escribe un teléfono de 10 dígitos'

const obligatorio = (mensaje: string) => z.string().trim().min(1, mensaje)
const opcional = (regla: RegExp, mensaje: string) =>
  z.string().refine((v) => v.trim() === '' || regla.test(v.trim()), mensaje)

const tutor = z.object({
  curp: obligatorio('Escribe la CURP del tutor').refine(esCurpValida, MENSAJE_CURP),
  nombreCompleto: obligatorio('Escribe el nombre del tutor'),
  parentesco: obligatorio('Escribe el parentesco'),
  telefono: obligatorio('Escribe el teléfono del tutor').refine((v) => TELEFONO.test(v), MENSAJE_TELEFONO),
  correo: obligatorio('Escribe el correo del tutor').refine((v) => CORREO.test(v), MENSAJE_CORREO),
  documentoAcredita: obligatorio('Indica el documento que acredita la tutela'),
  documentoArchivoId: z.string().nullable(),
  documentoNombre: z.string(),
  aceptaAvisoPrivacidad: z.boolean().refine((v) => v, 'El tutor debe aceptar el aviso de privacidad'),
})

export const esquemaRegistro = z
  .object({
    tipoIdentificador: z.enum(['NSS', 'ISSSTE', 'OTRO']),
    identificador: obligatorio('Escribe el número de identificador'),
    curp: obligatorio('Escribe la CURP').refine(esCurpValida, MENSAJE_CURP),
    rfc: z.string().refine((v) => v.trim() === '' || RFC.test(v.trim().toUpperCase()), 'RFC no válido. Debe tener 13 posiciones.'),
    nombres: obligatorio('Escribe el nombre'),
    primerApellido: obligatorio('Escribe el primer apellido'),
    segundoApellido: z.string(),
    fechaNacimiento: obligatorio('Escribe la fecha de nacimiento'),
    sexo: obligatorio('Elige el sexo'),
    estadoCivil: obligatorio('Elige el estado civil'),
    ocupacion: z.string(),
    entidadNacimiento: obligatorio('Elige la entidad de nacimiento'),
    telefono: opcional(TELEFONO, MENSAJE_TELEFONO),
    correo: opcional(CORREO, MENSAJE_CORREO),
    domicilio: z.object({
      calle: obligatorio('Escribe la calle'),
      numeroExterior: obligatorio('Escribe el número exterior'),
      numeroInterior: z.string(),
      codigoPostal: obligatorio('Escribe el código postal').refine((v) => /^\d{5}$/.test(v), 'El código postal tiene 5 dígitos'),
      colonia: obligatorio('Escribe la colonia'),
      municipio: obligatorio('Escribe el municipio o alcaldía'),
      entidad: obligatorio('Elige la entidad de residencia'),
      localidad: z.string(),
    }),
    contactoEmergencia: z.object({
      nombre: z.string(),
      parentesco: z.string(),
      telefono: opcional(TELEFONO, MENSAJE_TELEFONO),
    }),
    tutores: z.array(tutor),
    fotoArchivoId: z.string().nullable(),
    fotoNombre: z.string(),
  })
  .superRefine((datos, ctx) => {
    if (esMenor(datos.fechaNacimiento) && datos.tutores.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['tutores'],
        message: 'Registra al tutor o responsable legal: el paciente es menor de 18 años',
      })
    }
  })

export type FormularioRegistro = z.infer<typeof esquemaRegistro>
export type FormularioTutor = FormularioRegistro['tutores'][number]

export function esMenor(fechaNacimiento: string): boolean {
  const edad = calcularEdad(fechaNacimiento)
  return edad !== null && edad < 18
}

export const TUTOR_VACIO: FormularioTutor = {
  curp: '',
  nombreCompleto: '',
  parentesco: '',
  telefono: '',
  correo: '',
  documentoAcredita: '',
  documentoArchivoId: null,
  documentoNombre: '',
  aceptaAvisoPrivacidad: false,
}

export const VALORES_INICIALES: FormularioRegistro = {
  tipoIdentificador: 'NSS',
  identificador: '',
  curp: '',
  rfc: '',
  nombres: '',
  primerApellido: '',
  segundoApellido: '',
  fechaNacimiento: '',
  sexo: '',
  estadoCivil: '',
  ocupacion: '',
  entidadNacimiento: '',
  telefono: '',
  correo: '',
  domicilio: {
    calle: '',
    numeroExterior: '',
    numeroInterior: '',
    codigoPostal: '',
    colonia: '',
    municipio: '',
    entidad: '',
    localidad: '',
  },
  contactoEmergencia: { nombre: '', parentesco: '', telefono: '' },
  tutores: [],
  fotoArchivoId: null,
  fotoNombre: '',
}

export function aSolicitud(f: FormularioRegistro): SolicitudRegistro {
  return {
    tipoIdentificador: f.tipoIdentificador,
    identificador: f.identificador.trim(),
    curp: normalizarCurp(f.curp),
    rfc: f.rfc.trim().toUpperCase(),
    nombres: f.nombres.trim(),
    primerApellido: f.primerApellido.trim(),
    segundoApellido: f.segundoApellido.trim(),
    fechaNacimiento: f.fechaNacimiento,
    sexo: f.sexo as SolicitudRegistro['sexo'],
    estadoCivil: f.estadoCivil as SolicitudRegistro['estadoCivil'],
    ocupacion: f.ocupacion.trim(),
    entidadNacimiento: f.entidadNacimiento,
    telefono: f.telefono.trim(),
    correo: f.correo.trim(),
    domicilio: f.domicilio,
    contactoEmergencia: f.contactoEmergencia,
    tutores: esMenor(f.fechaNacimiento)
      ? f.tutores.map((t) => ({
          curp: normalizarCurp(t.curp),
          nombreCompleto: t.nombreCompleto.trim(),
          parentesco: t.parentesco.trim(),
          telefono: t.telefono.trim(),
          correo: t.correo.trim(),
          documentoAcredita: t.documentoAcredita.trim(),
          documentoArchivoId: t.documentoArchivoId,
          aceptaAvisoPrivacidad: t.aceptaAvisoPrivacidad,
        }))
      : [],
    fotoArchivoId: f.fotoArchivoId,
  }
}

/** "tutores[0].curp" (servidor) -> "tutores.0.curp" (react-hook-form). */
export function campoDelServidor(campo: string): string {
  return campo.replace(/\[(\d+)\]/g, '.$1')
}
