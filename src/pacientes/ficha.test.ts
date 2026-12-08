import { describe, expect, it, vi } from 'vitest'

/** Ficha de identificación heredada del registro (NOM-004, etapa 1). */
const { respuesta, enviado } = vi.hoisted(() => ({ respuesta: { valor: null as unknown }, enviado: { cuerpo: null as unknown } }))
const ENTIDADES = [
  { clave: '09', nombre: 'Ciudad de México' },
  { clave: '21', nombre: 'Puebla' },
]
vi.mock('../shared/api/cliente', () => ({
  ApiError: class extends Error {},
  api: {
    get: (url: string) => Promise.resolve(url.includes('entidades-federativas') ? ENTIDADES : respuesta.valor),
    put: (_url: string, cuerpo: unknown) => {
      enviado.cuerpo = cuerpo
      return Promise.resolve(respuesta.valor)
    },
  },
}))

import { corregirDatosGenerales, fichaIdentificacion } from './apiV1'

describe('ficha de identificación', () => {
  it('toma del registro estado civil, ocupación, origen, domicilio, contacto y tutores', async () => {
    respuesta.valor = {
      id: 7, numeroExpediente: '000007', nombreCompleto: 'Santiago Ortega Silva', curp: 'OESS170512HDFRLN04',
      fechaNacimiento: '2017-05-12', edad: 9, sexo: 'HOMBRE', entidadNacimiento: '09', correo: 's@correo.test',
      telefono: '5512345678', estadoCivil: 'SOLTERO', ocupacion: 'Estudiante',
      domicilio: { calle: 'Av. Insurgentes Sur', numeroExterior: '1605', numeroInterior: '3B', codigoPostal: '03900',
        colonia: 'San José Insurgentes', municipioAlcaldia: 'Benito Juárez', localidad: null, entidadResidencia: '09' },
      contactoEmergencia: { nombre: 'Daniela Ortega', parentesco: 'Madre', telefono: '5598765432' },
      tieneFoto: false,
      tutores: [{ id: 1, curp: 'X', nombreCompleto: 'Daniela Ortega Silva', parentesco: 'Madre', telefono: '5598765432', correo: 'd@correo.test' }],
    }

    const f = await fichaIdentificacion(7)

    expect(f.estadoCivil).toBe('Soltero(a)')
    expect(f.ocupacion).toBe('Estudiante')
    expect(f.lugarOrigen).toBe('Ciudad de México')
    expect(f.domicilio).toBe('Av. Insurgentes Sur 1605 int. 3B, col. San José Insurgentes, C.P. 03900, Benito Juárez, Ciudad de México')
    expect(f.contactoEmergencia).toBe('Daniela Ortega (Madre) · 5598765432')
    expect(f.tutores).toEqual([{ nombre: 'Daniela Ortega Silva', parentesco: 'Madre', telefono: '5598765432' }])
    expect(f.menor).toBe(true)
    expect(f.editables.estadoCivil).toBe('SOLTERO')
    expect(f.editables.domicilio.entidadResidencia).toBe('09')
    expect(f.editables.contactoEmergencia).toEqual({ nombre: 'Daniela Ortega', parentesco: 'Madre', telefono: '5598765432' })
  })

  it('el médico corrige los datos generales: envía la clave de la entidad y vacíos como null', async () => {
    const f = await fichaIdentificacion(7)
    respuesta.valor = { ...(respuesta.valor as object), estadoCivil: 'CASADO' }
    const corregida = await corregirDatosGenerales(7, {
      ...f.editables,
      estadoCivil: 'CASADO',
      telefono: '  ',
      domicilio: { ...f.editables.domicilio, entidadResidencia: '21' },
    })
    expect(enviado.cuerpo).toMatchObject({ estadoCivil: 'CASADO', telefono: null, domicilio: { entidadResidencia: '21' } })
    expect(corregida.estadoCivil).toBe('Casado(a)')
  })

  it('un expediente antiguo sin esos datos los deja vacíos', async () => {
    respuesta.valor = {
      id: 8, numeroExpediente: '000008', nombreCompleto: 'Ana Ruiz', curp: 'RUAA800101MDFZNN05', fechaNacimiento: '1980-01-01',
      sexo: 'MUJER', entidadNacimiento: '21', correo: 'a@correo.test', tieneFoto: false, tutores: [],
    }
    const f = await fichaIdentificacion(8)
    expect(f.estadoCivil).toBeNull()
    expect(f.domicilio).toBeNull()
    expect(f.contactoEmergencia).toBeNull()
    expect(f.edad).toBeGreaterThan(40)
  })
})
