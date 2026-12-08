import { describe, expect, it } from 'vitest'
import { textoModalidades } from './api'
import { aAlta, deUsuario } from './apiV1'

/** Modalidades por especialista de imagenología (Angie y Owen, 07/12). */
describe('modalidades del especialista de imagenología', () => {
  it('el alta del especialista manda sus modalidades; otros roles no', async () => {
    const especialista = await aAlta({
      rol: 'ESPECIALISTA_IMAGEN', nombreCompleto: 'Mónica Reyes', correo: 'm@hospital.mx', curp: 'X', especialidad: 'Ultrasonido', modalidades: ['US'],
    })
    expect(especialista.perfil).toMatchObject({ area: 'Ultrasonido', modalidades: ['US'] })
    const laboratorista = await aAlta({ rol: 'LABORATORISTA', nombreCompleto: 'Sofía Núñez', correo: 's@hospital.mx', curp: 'Y', modalidades: ['US'] })
    expect(laboratorista.perfil).not.toHaveProperty('modalidades')
  })

  it('lee las modalidades del perfil y las muestra con nombre', () => {
    const u = deUsuario(
      {
        id: 9, nombres: 'Mónica', primerApellido: 'Reyes', nombreCompleto: 'Mónica Reyes', curp: 'X', correoInstitucional: 'monica.reyes@hospital.mx',
        rol: 'RADIOLOGO', estado: 'ACTIVO', fechaAlta: '2026-01-01', perfil: { area: 'Ultrasonido', modalidades: ['US'] },
      } as Parameters<typeof deUsuario>[0],
      [],
    )
    expect(u.modalidades).toEqual(['US'])
    expect(textoModalidades(u.modalidades)).toBe('Ultrasonido')
    expect(textoModalidades(['CT', 'US'])).toBe('Ultrasonido · Tomografía')
    expect(textoModalidades([])).toBe('Todas las modalidades')
  })
})
