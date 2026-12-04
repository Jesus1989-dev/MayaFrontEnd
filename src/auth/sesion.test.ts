import { describe, expect, it } from 'vitest'
import { aSesion, rutaTrasIniciarSesion } from './sesion'

describe('A dónde va cada rol después de iniciar sesión', () => {
  it('sin pantalla anterior, va a la primera opción de su menú', () => {
    expect(rutaTrasIniciarSesion('ENFERMERIA', undefined)).toBe('/enfermeria/citas')
    expect(rutaTrasIniciarSesion('MEDICO', '/')).toBe('/medico/citas')
  })

  it('vuelve a la pantalla donde expiró la sesión si es de su rol, con sus parámetros', () => {
    expect(rutaTrasIniciarSesion('MEDICO', '/medico/consulta?cita=12')).toBe('/medico/consulta?cita=12')
    expect(rutaTrasIniciarSesion('LABORATORISTA', '/laboratorio/muestra?id=4')).toBe('/laboratorio/muestra?id=4')
    expect(rutaTrasIniciarSesion('RECEPCION_GABINETE', '/estudios/programar?solicitud=9')).toBe('/estudios/programar?solicitud=9')
    expect(rutaTrasIniciarSesion('ADMIN', '/gabinete/salas')).toBe('/gabinete/salas')
  })

  it('si entra otra persona con otro rol, no se queda en la pantalla del usuario anterior', () => {
    expect(rutaTrasIniciarSesion('ENFERMERIA', '/recepcion/registro')).toBe('/enfermeria/citas')
    expect(rutaTrasIniciarSesion('LABORATORISTA', '/medico/resultados')).toBe('/laboratorio/agenda')
    expect(rutaTrasIniciarSesion('ADMIN', '/gabinete/llegadas')).toBe('/admin/usuarios')
  })

  it('aunque compartan área, no se queda en una pantalla del menú de otro rol', () => {
    expect(rutaTrasIniciarSesion('LABORATORISTA', '/laboratorio/llegadas')).toBe('/laboratorio/agenda')
    expect(rutaTrasIniciarSesion('RECEPCION_LABORATORIO', '/laboratorio/trabajo')).toBe('/estudios/programar')
    // Una pantalla de su área que no está en ningún menú (abierta desde su agenda) sí es suya.
    expect(rutaTrasIniciarSesion('ESPECIALISTA_IMAGEN', '/imagen/estudio?orden=7')).toBe('/imagen/estudio?orden=7')
  })
})

describe('Sesión de maya-main (UsuarioSesion de /api/v1/auth/sesion)', () => {
  const base = {
    id: 7,
    nombreCompleto: 'Raúl Ibarra Soto',
    correo: 'raul.ibarra@hospital-ejemplo.test',
    institucion: { id: 1, nombre: 'Hospital de ejemplo', clues: 'XXEJM000001' },
  }

  it('traduce usuario, nombre, institución y los roles con otro nombre', () => {
    expect(aSesion({ ...base, roles: ['RADIOLOGO'] })).toEqual({
      usuario: 'raul.ibarra',
      nombre: 'Raúl Ibarra Soto',
      rol: 'ESPECIALISTA_IMAGEN',
      institucionId: 1,
      institucion: 'Hospital de ejemplo',
    })
    expect(aSesion({ ...base, roles: ['ADMINISTRADOR'] }).rol).toBe('ADMIN')
    expect(aSesion({ ...base, roles: ['RECEPCION_LABORATORIO'] }).rol).toBe('RECEPCION_LABORATORIO')
  })

  it('con varios roles entra con el clínico antes que el de gestión', () => {
    expect(aSesion({ ...base, roles: ['ADMINISTRADOR', 'MEDICO'] }).rol).toBe('MEDICO')
  })
})
