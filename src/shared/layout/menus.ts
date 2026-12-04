import { esMayaMain } from '../api/backend'

export type Rol =
  | 'RECEPCION'
  | 'ENFERMERIA'
  | 'MEDICO'
  | 'RECEPCION_LABORATORIO'
  | 'LABORATORISTA'
  | 'RECEPCION_GABINETE'
  | 'ESPECIALISTA_IMAGEN'
  | 'AUDITOR'
  | 'ADMIN'

export interface Usuario {
  nombre: string
  rol: Rol
  institucion: string
}

export interface OpcionMenu {
  etiqueta: string
  ruta: string
}

export const NOMBRE_ROL: Record<Rol, string> = {
  RECEPCION: 'Recepción',
  ENFERMERIA: 'Enfermería',
  MEDICO: 'Médico',
  RECEPCION_LABORATORIO: 'Recepción de laboratorio',
  LABORATORISTA: 'Laboratorista',
  RECEPCION_GABINETE: 'Recepción de gabinete',
  ESPECIALISTA_IMAGEN: 'Especialista en imagen',
  AUDITOR: 'Auditoría · solo lectura',
  ADMIN: 'Administrador',
}

/** Menú lateral por rol, según flujo-pantallas-maya.md §1. */
export const MENUS: Record<Rol, OpcionMenu[]> = {
  RECEPCION: [
    { etiqueta: 'Registro de paciente', ruta: '/recepcion/registro' },
    { etiqueta: 'Buscar paciente', ruta: '/recepcion/buscar' },
    { etiqueta: 'Agenda de citas', ruta: '/recepcion/agenda' },
    // maya-main: la recepción ligada a un consultorio confirma llegadas y toma la somatometría de sus médicos
    // (como enfermería). Con el backend actual eso lo hace solo enfermería.
    ...(esMayaMain()
      ? [
          { etiqueta: 'Citas del consultorio', ruta: '/enfermeria/citas' },
          { etiqueta: 'Somatometría', ruta: '/enfermeria/somatometria' },
        ]
      : []),
  ],
  ENFERMERIA: [
    { etiqueta: 'Mis citas de hoy', ruta: '/enfermeria/citas' },
    { etiqueta: 'Somatometría', ruta: '/enfermeria/somatometria' },
  ],
  MEDICO: [
    { etiqueta: 'Mis citas de hoy', ruta: '/medico/citas' },
    { etiqueta: 'Somatometría', ruta: '/medico/somatometria' },
    { etiqueta: 'Consulta en curso', ruta: '/medico/consulta' },
    { etiqueta: 'Solicitud de estudios', ruta: '/medico/solicitud' },
    { etiqueta: 'Consultar expediente', ruta: '/medico/expediente' },
    { etiqueta: 'Resultados nuevos', ruta: '/medico/resultados' },
    { etiqueta: 'Visibilidad en portal', ruta: '/medico/portal' },
  ],
  RECEPCION_LABORATORIO: [
    { etiqueta: 'Programar estudios', ruta: '/estudios/programar' },
    { etiqueta: 'Confirmar llegada', ruta: '/laboratorio/llegadas' },
    { etiqueta: 'Agenda de estudios', ruta: '/estudios/agenda' },
  ],
  LABORATORISTA: [
    { etiqueta: 'Agenda de hoy', ruta: '/laboratorio/agenda' },
    { etiqueta: 'Lista de trabajo', ruta: '/laboratorio/trabajo' },
    { etiqueta: 'Muestra en proceso', ruta: '/laboratorio/muestra' },
    { etiqueta: 'Por validar', ruta: '/laboratorio/validar' },
  ],
  RECEPCION_GABINETE: [
    { etiqueta: 'Programar estudios', ruta: '/estudios/programar' },
    { etiqueta: 'Llegadas de hoy', ruta: '/gabinete/llegadas' },
    { etiqueta: 'Agenda de estudios', ruta: '/estudios/agenda' },
    { etiqueta: 'Salas y equipos', ruta: '/gabinete/salas' },
  ],
  ESPECIALISTA_IMAGEN: [
    { etiqueta: 'Agenda de hoy', ruta: '/imagen/agenda' },
  ],
  AUDITOR: [
    { etiqueta: 'Bitácora general', ruta: '/auditoria/bitacora' },
    { etiqueta: 'Historial por expediente', ruta: '/auditoria/expediente' },
    { etiqueta: 'Usuarios y accesos', ruta: '/auditoria/usuarios' },
  ],
  ADMIN: [
    { etiqueta: 'Usuarios y roles', ruta: '/admin/usuarios' },
    { etiqueta: 'Alta de personal', ruta: '/admin/alta' },
    { etiqueta: 'Bajas', ruta: '/admin/bajas' },
    { etiqueta: 'Bitácora', ruta: '/admin/bitacora' },
    { etiqueta: 'Configuración del portal', ruta: '/admin/portal' },
    { etiqueta: 'Salas y equipos', ruta: '/gabinete/salas' },
  ],
}
