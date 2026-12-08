import { afterEach, describe, expect, it, vi } from 'vitest'
import { deCita, fechaYHora, momento } from '../../agenda/apiV1'
import { deNota } from '../../consulta/apiV1'
import { deRegistro } from '../../enfermeria/apiV1'
import { aAlta, deResumen, edad } from '../../pacientes/apiV1'
import type { SolicitudRegistro } from '../../pacientes/api'

/** Adaptadores de la migración a maya-main (fase 2): traducen entre el contrato /api/v1 y los tipos de las pantallas. */

const ENTIDADES = [{ clave: '09', nombre: 'Ciudad de México' }, { clave: '15', nombre: 'México' }]

function solicitud(cambios: Partial<SolicitudRegistro> = {}): SolicitudRegistro {
  return {
    tipoIdentificador: 'NSS',
    identificador: '12345678901',
    curp: 'ROSA900712MDFDNC05',
    rfc: '',
    nombres: ' Lucía ',
    primerApellido: 'Robles',
    segundoApellido: '',
    fechaNacimiento: '1990-07-12',
    sexo: 'NO_BINARIO',
    estadoCivil: 'SOLTERO',
    ocupacion: '',
    entidadNacimiento: 'Ciudad de México',
    telefono: '',
    correo: 'lucia@correo.test',
    domicilio: {
      calle: 'Insurgentes',
      numeroExterior: '1605',
      numeroInterior: '',
      codigoPostal: '03900',
      colonia: 'San José Insurgentes',
      municipio: 'Benito Juárez',
      entidad: 'México',
      localidad: '',
    },
    contactoEmergencia: { nombre: '', parentesco: '', telefono: '' },
    tutores: [],
    fotoArchivoId: null,
    ...cambios,
  }
}

describe('Pacientes · alta en maya-main', () => {
  it('manda las entidades por clave, el sexo con su nombre en maya-main y omite lo vacío', () => {
    const alta = aAlta(solicitud(), ENTIDADES)
    expect(alta).toMatchObject({
      nombres: 'Lucía',
      sexo: 'INDETERMINADO',
      entidadNacimiento: '09',
      domicilio: { municipioAlcaldia: 'Benito Juárez', entidadResidencia: '15', numeroInterior: null },
    })
    expect(alta.segundoApellido).toBeUndefined()
    expect(alta.contactoEmergencia).toBeUndefined()
    expect(alta.tutores).toBeUndefined()
  })

  it('traduce el documento del tutor del texto libre al catálogo', () => {
    const tutor = {
      curp: 'RUSM880314MDFZLR09',
      nombreCompleto: 'María Ruiz',
      parentesco: 'Madre',
      telefono: '5500000000',
      correo: 'maria@correo.test',
      documentoArchivoId: 'local:1',
      aceptaAvisoPrivacidad: true,
    }
    const alta = aAlta(
      solicitud({
        tutores: [
          { ...tutor, documentoAcredita: 'Acta de nacimiento del menor' },
          { ...tutor, curp: 'RUSM880314HDFZLR01', documentoAcredita: 'Resolución judicial' },
        ],
      }),
      ENTIDADES,
    )
    expect(alta.tutores?.map((t) => t.documentoAcredita)).toEqual(['ACTA_NACIMIENTO', 'RESOLUCION_JUDICIAL'])
  })

  it('el resumen de búsqueda saca el sexo de la CURP y calcula la edad', () => {
    const p = deResumen({ id: 4, numeroExpediente: '000004', nombreCompleto: 'Jorge Paredes', curp: 'PAVJ790322HJCRDRC8', fechaNacimiento: '1979-03-22' })
    expect(p.sexo).toBe('HOMBRE')
    expect(edad('1979-03-22', new Date(2026, 11, 3))).toBe(47)
    expect(edad('1979-12-04', new Date(2026, 11, 3))).toBe(46)
  })
})

describe('Citas · horas y estados de maya-main', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('convierte el momento a la fecha y hora del equipo, y de regreso', () => {
    const iso = momento('2026-12-03', '09:30')
    expect(fechaYHora(iso)).toEqual({ fecha: '2026-12-03', hora: '09:30' })
  })

  it('traduce los estados que se llaman distinto', () => {
    const base = { id: 1, pacienteId: 2, medicoId: 3, inicio: momento('2026-12-03', '08:00'), fin: momento('2026-12-03', '08:30'), tipo: 'PRIMERA_VEZ' as const }
    expect(deCita({ ...base, estado: 'NO_PRESENTADO' }).estado).toBe('NO_SE_PRESENTO')
    expect(deCita({ ...base, estado: 'REPROGRAMADA' }).estado).toBe('CANCELADA')
    expect(deCita({ ...base, estado: 'LLEGO' }).estado).toBe('LLEGO')
  })
})

describe('Somatometría · registro de maya-main', () => {
  it('arma el resumen como el backend actual y marca alto o bajo según el rango', () => {
    const vista = deRegistro({
      citaId: 1,
      pacienteId: 2,
      registradaPor: { id: 10, nombre: 'Rosa Martínez' },
      registradaEn: '2026-12-03T16:00:00Z',
      pesoKg: { valor: 74, unidad: 'kg' },
      estaturaCm: { valor: 162, unidad: 'cm' },
      presionSistolicaMmHg: { valor: 150, unidad: 'mmHg', rangoReferencia: { minimo: 90, maximo: 129 }, estado: 'FUERA_DE_RANGO' },
      presionDiastolicaMmHg: { valor: 82, unidad: 'mmHg', rangoReferencia: { minimo: 60, maximo: 84 }, estado: 'NORMAL' },
      oxigenacionPorciento: { valor: 97, unidad: '%', rangoReferencia: { minimo: 95, maximo: 100 }, estado: 'NORMAL' },
      frecuenciaCardiacaLpm: { valor: 78, unidad: 'lpm', rangoReferencia: { minimo: 60, maximo: 100 }, estado: 'NORMAL' },
    })
    expect(vista.resumen).toBe('TA 150/82 · FC 78 · SpO₂ 97 % · Peso 74 kg · Talla 1.62 m · IMC 28.2')
    expect(vista.mediciones.find((m) => m.signo === 'PRESION_SISTOLICA')?.estado).toBe('ALTO')
    expect(vista.mediciones.find((m) => m.signo === 'PESO')?.estado).toBe('SIN_REFERENCIA')
  })
})

describe('Nota SOAP · corrección en lugar de adendas', () => {
  it('lleva la corrección y el reemplazo, y nunca adendas', () => {
    const nota = deNota({
      id: 8,
      citaId: 4,
      pacienteId: 2,
      medico: { id: 3, nombre: 'Hugo Salinas Peralta', cedulaProfesional: '9000002' },
      estado: 'BORRADOR',
      creadaEn: '2026-12-03T16:00:00Z',
      actualizadaEn: '2026-12-03T16:05:00Z',
      subjetivo: 'Sed excesiva',
      diagnosticoPresuntivo: { sistema: 'CIE10', codigo: 'E11.9', descripcion: 'Diabetes mellitus tipo 2' },
      corrigeANotaId: 7,
      motivoCorreccion: 'Faltó la visión borrosa',
    })
    expect(nota).toMatchObject({
      estado: 'BORRADOR',
      medico: 'Hugo Salinas Peralta',
      corrigeANotaId: 7,
      motivoCorreccion: 'Faltó la visión borrosa',
      adendas: [],
      diagnosticoPresuntivo: { codigo: 'E11.9' },
    })
  })
})

describe('Personal · alta y estados de maya-main', () => {
  it('parte el nombre completo en nombres y apellidos', async () => {
    const { partirNombre } = await import('../../administracion/apiV1')
    expect(partirNombre('Lucía Fernanda Robles Soto')).toEqual({ nombres: 'Lucía Fernanda', primerApellido: 'Robles', segundoApellido: 'Soto' })
    expect(partirNombre('Rosa Martínez')).toEqual({ nombres: 'Rosa', primerApellido: 'Martínez' })
  })

  it('lee el horario del texto del formulario', async () => {
    const { leerHorario } = await import('../../administracion/apiV1')
    expect(leerHorario('Lun a vie · 08:00 – 14:00')).toEqual({
      dias: ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES'],
      inicio: '08:00',
      fin: '14:00',
    })
    expect(leerHorario('Lun a sáb 9:00-13:00').dias).toHaveLength(6)
    expect(leerHorario('').inicio).toBe('08:00')
  })

  it('traduce roles y estados, con la baja programada', async () => {
    const { deUsuario, rolV1 } = await import('../../administracion/apiV1')
    expect(rolV1('ESPECIALISTA_IMAGEN')).toBe('RADIOLOGO')
    expect(rolV1('ADMIN')).toBe('ADMINISTRADOR')
    const base = {
      id: 3,
      nombres: 'Hugo',
      primerApellido: 'Salinas',
      nombreCompleto: 'Hugo Salinas Peralta',
      curp: 'SAPH800709HNLLRGD3',
      correoInstitucional: 'hugo.salinas@hospital-ejemplo.test',
      rol: 'MEDICO' as const,
      estado: 'ACTIVO' as const,
      fechaAlta: '2026-01-15',
      perfil: { cedulaProfesional: '9000002', especialidadId: 7, consultorio: 'Consultorio 2', horario: { dias: ['LUNES' as const], inicio: '08:00', fin: '14:00' }, duracionCitaMinutos: 20 },
    }
    const especialidades = [{ id: 7, clave: '103', nombre: 'Cardiología' }]
    expect(deUsuario(base, especialidades)).toMatchObject({ usuario: 'hugo.salinas', especialidad: 'Cardiología', estado: 'ACTIVO', rolEtiqueta: 'Médico' })
    expect(deUsuario({ ...base, fechaBaja: '2999-01-01' }, especialidades).estado).toBe('BAJA_PROGRAMADA')
    expect(deUsuario({ ...base, estado: 'BLOQUEADO' }, especialidades).estado).toBe('BLOQUEADA')
    expect(deUsuario({ ...base, rol: 'RADIOLOGO', perfil: { area: 'Imagen' } }, especialidades).rol).toBe('ESPECIALISTA_IMAGEN')
  })
})

describe('Bitácora · eventos y filtros de maya-main', () => {
  it('el periodo va como momentos del día completo y el expediente con su nombre de maya-main', async () => {
    const { parametrosV1 } = await import('../../auditoria/apiV1')
    const p = new URLSearchParams(parametrosV1({ desde: '2026-12-01', hasta: '2026-12-03', expediente: '000001', accion: 'CONSULTA' }))
    expect(p.get('desde')).toBe('2026-12-01T00:00:00-06:00')
    expect(p.get('hasta')).toBe('2026-12-03T23:59:59-06:00')
    expect(p.get('numeroExpediente')).toBe('000001')
    expect(p.get('accion')).toBe('CONSULTA')
  })

  it('una contraseña incorrecta es un inicio de sesión fallido', async () => {
    const { deEvento } = await import('../../auditoria/apiV1')
    const e = deEvento({
      id: 1,
      fechaHora: '2026-12-03T16:00:00Z',
      usuario: null,
      accion: 'INICIO_SESION',
      recurso: 'sesion',
      equipo: 'Chrome',
      ip: '127.0.0.1',
      resultado: 'CONTRASENA_INCORRECTA',
      hash: 'a',
      hashAnterior: 'b',
    })
    expect(e).toMatchObject({ accion: 'INICIO_SESION_FALLIDO', resultado: 'FALLIDO', resultadoEtiqueta: 'Fallido', usuario: '—' })
  })
})

describe('Portal · expedientes y estudios de maya-main', () => {
  it('traduce el expediente propio y el del menor', async () => {
    const { deExpediente } = await import('../../paciente/apiV1')
    expect(deExpediente({ pacienteId: 1, nombre: 'Lucía', nombreCompleto: 'Lucía Hernández Mendoza', edad: 41, relacion: 'PROPIO' })).toEqual({
      pacienteId: 1,
      nombre: 'Lucía Hernández Mendoza',
      iniciales: 'LH',
      edad: 41,
      relacion: 'YO',
    })
    expect(deExpediente({ pacienteId: 5, nombre: 'Mateo', nombreCompleto: 'Mateo Hernández Ruiz', edad: 9, relacion: 'TUTORADO' }).relacion).toBe('TUTOR')
  })

  it('un estudio finalizado aún sin publicar se ve en proceso; las notas no son resultados', async () => {
    const { deEstudio } = await import('../../paciente/apiV1')
    const base = { id: 3, nombre: 'Química sanguínea', fecha: '2026-12-01', programadoPara: null, indicaciones: null, valoresFueraDeRango: null, asistenciaConfirmada: false }
    expect(deEstudio({ ...base, tipo: 'LABORATORIO', estado: 'FINALIZADO' })).toMatchObject({ estado: 'EN_PROCESO', resumen: 'El resultado está por publicarse.' })
    expect(deEstudio({ ...base, tipo: 'LABORATORIO', estado: 'DISPONIBLE', valoresFueraDeRango: 2 })).toMatchObject({ estado: 'DISPONIBLE', resumen: '2 valores fuera de rango' })
    expect(deEstudio({ ...base, tipo: 'NOTA', estado: 'DISPONIBLE' })).toBeNull()
  })

  it('un estudio programado no repite el punto de «a.m.» antes de las indicaciones', async () => {
    const { deEstudio } = await import('../../paciente/apiV1')
    const r = deEstudio({
      id: 47, nombre: 'Radiografía de tórax', fecha: '2026-12-08T10:00:00-06:00', programadoPara: '2026-12-08T10:00:00-06:00',
      indicaciones: 'Retirar objetos metálicos del tórax.', valoresFueraDeRango: null, asistenciaConfirmada: false,
      tipo: 'IMAGEN', estado: 'EN_PROCESO',
    })
    expect(r?.resumen).not.toContain('..')
    expect(r?.resumen).toMatch(/^Programado para .+10:00.+ Retirar objetos metálicos del tórax\.$/)
    expect(r?.programadoPara).toBe('2026-12-08T10:00:00')
  })
})

describe('Salas de imagen · estado por institución', () => {
  it('traduce la sala con su modalidad, estado, motivo y estudios de hoy', async () => {
    const { deSala } = await import('../../gabinete/apiV1')
    expect(
      deSala({
        id: 3, codigo: 'TC-1', nombre: 'Tomografía 1', modalidad: 'TC', estado: 'FUERA_DE_SERVICIO', estudiosHoy: 2,
        fija: false, motivo: 'MANTENIMIENTO', observaciones: 'Calibración', desde: '2026-12-06T15:00:00Z',
      }),
    ).toEqual({
      id: 3,
      clave: 'TC-1',
      modalidad: 'TC',
      modalidadNombre: 'Tomografía',
      equipo: 'Tomografía 1',
      estado: 'FUERA_DE_SERVICIO',
      estudiosHoy: 2,
      fija: false,
      motivo: 'MANTENIMIENTO',
      observaciones: 'Calibración',
      desde: '2026-12-06T15:00:00Z',
    })
  })
})
