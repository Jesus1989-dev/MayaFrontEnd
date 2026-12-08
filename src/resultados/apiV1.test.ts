import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Adaptador de resultados y avisos contra maya-main (fases 6 y 7): agrupa por cita con la evidencia, completa los
 * validados con su informe y recupera los estudios de citas sin nota por el folio de la solicitud.
 */
const { respuestas, publicados } = vi.hoisted(() => ({
  respuestas: new Map<string, unknown>(),
  publicados: [] as string[],
}))

vi.mock('../shared/api/cliente', () => ({
  api: {
    get: (url: string) => Promise.resolve(respuestas.get(url)),
    post: (url: string) => {
      publicados.push(url)
      return Promise.resolve(undefined)
    },
  },
}))

import { avisos, marcarLeidos, motivoEventoLab, resultados } from './apiV1'

const pacienteV1 = {
  id: 1,
  numeroExpediente: '000001',
  nombreCompleto: 'Lucía Hernández Mendoza',
  curp: 'HEML850612MDFRNCB1',
  fechaNacimiento: '1985-06-12',
  edad: 41,
  sexo: 'MUJER',
  entidadNacimiento: '09',
  correo: 'lucia@correo.test',
  telefono: '5500000000',
  alergias: 'Penicilina',
  tieneFoto: true,
}

const firmaLab = { firmadoPor: { id: 6, nombre: 'Valeria Domínguez Luna' }, firmadoEn: '2026-11-27T17:20:00Z' }
const firmaImg = { firmadoPor: { id: 7, nombre: 'Raúl Ibarra' }, firmadoEn: '2026-12-03T16:08:38Z' }
const estudioLab = { id: 4, nombre: 'Perfil de lípidos', codigoLoinc: '24331-1' }
const estudioImg = { id: 1, nombre: 'Ultrasonido abdominal', modalidad: 'US' }
const sala = { codigo: 'US-1', nombre: 'Ultrasonido 1' }

beforeEach(() => {
  respuestas.clear()
  publicados.length = 0
})

describe('Resultados del paciente en maya-main', () => {
  it('agrupa por cita, completa el validado con su informe y recupera el estudio de una cita sin nota', async () => {
    respuestas.set('/api/v1/pacientes/1', pacienteV1)
    respuestas.set('/api/v1/pacientes/1/notas-soap?tamano=100', {
      contenido: [
        {
          id: 1,
          citaId: 6,
          creadaEn: '2026-11-26T15:00:00Z',
          medicoNombre: 'Elena Campos',
          diagnosticoPresuntivo: { sistema: 'CIE10', codigo: 'I10.X', descripcion: 'HIPERTENSIÓN ESENCIAL' },
          estado: 'FIRMADA',
          reemplazadaPorNotaId: null,
        },
      ],
    })
    respuestas.set('/api/v1/pacientes/1/resultados-laboratorio?tamano=100', {
      contenido: [
        { ordenId: 4, estudio: estudioLab, folioSolicitud: 'LAB-2026-11-0003', muestraFolio: 'M-1', validadoEn: '2026-11-27T17:20:00Z', fueraDeRango: true },
      ],
    })
    respuestas.set('/api/v1/pacientes/1/informes-imagen?tamano=100', {
      contenido: [
        {
          ordenId: 1,
          estudio: estudioImg,
          sala,
          folioSolicitud: 'IMG-2026-12-0001',
          numeroAcceso: 'IMG202612000101',
          conclusion: 'Esteatosis hepática leve.',
          enlaceVisor: '/visor/1',
          firma: firmaImg,
        },
      ],
    })
    respuestas.set('/api/v1/citas/6/evidencia-laboratorio', {
      citaId: 6,
      estudios: [
        {
          ordenId: 4,
          estudio: estudioLab,
          estado: 'VALIDADO',
          estadoOrden: 'REALIZADA',
          validadoEn: '2026-11-27T17:20:00Z',
          firma: firmaLab,
          resultados: [
            {
              analitoId: 5,
              nombre: 'Colesterol total',
              codigoLoinc: '2093-3',
              valor: 218,
              unidad: 'mg/dL',
              rangoVigente: { minimo: null, maximo: 200, texto: '< 200' },
              estado: 'FUERA_DE_RANGO',
              direccion: 'ALTO',
            },
          ],
        },
      ],
    })
    respuestas.set('/api/v1/citas/6/evidencia-imagen', { citaId: 6, estudios: [] })
    respuestas.set('/api/v1/ordenes-laboratorio/4/resultado', {
      ordenId: 4,
      estudio: estudioLab,
      folioSolicitud: 'LAB-2026-11-0003',
      muestraFolio: 'M-1',
      interpretacion: 'Perfil de lípidos con colesterol alto.',
      firma: firmaLab,
      resultados: [],
    })
    respuestas.set('/api/v1/ordenes-imagen/1/informe', {
      ordenId: 1,
      estudio: estudioImg,
      sala,
      folioSolicitud: 'IMG-2026-12-0001',
      numeroAcceso: 'IMG202612000101',
      hallazgos: 'Hígado con aumento difuso de la ecogenicidad.',
      conclusion: 'Esteatosis hepática leve.',
      enlaceVisor: '/visor/1',
      firma: firmaImg,
    })

    const r = await resultados(1)

    expect(r.paciente).toMatchObject({ numeroExpediente: '000001', nombreCompleto: 'Lucía Hernández Mendoza', sexo: 'MUJER' })
    expect(r.solicitudes).toHaveLength(2)

    // La de la cita con nota: trae el diagnóstico y el estudio validado con su folio e interpretación.
    const conNota = r.solicitudes.find((s) => s.citaId === 6)
    expect(conNota?.diagnosticoPresuntivo).toEqual({ sistema: 'CIE10', codigo: 'I10.X', descripcion: 'HIPERTENSIÓN ESENCIAL' })
    expect(conNota?.estudios[0]).toMatchObject({
      ordenId: 4,
      folio: 'LAB-2026-11-0003',
      tipo: 'LABORATORIO',
      estado: 'VALIDADA',
      validado: true,
      validadoPor: 'Valeria Domínguez Luna',
      interpretacion: 'Perfil de lípidos con colesterol alto.',
    })
    expect(conNota?.estudios[0].resultados[0]).toMatchObject({ nombre: 'Colesterol total', valor: 218, estado: 'ALTO' })

    // La del estudio sin nota: sale del expediente y se agrupa por folio, sin cita para el diagnóstico final.
    const sinNota = r.solicitudes.find((s) => s.citaId === 0)
    expect(sinNota?.solicitudId).toBeLessThan(0)
    expect(sinNota?.estudios[0]).toMatchObject({
      ordenId: 1,
      folio: 'IMG-2026-12-0001',
      tipo: 'IMAGEN',
      estado: 'REALIZADO',
      validado: true,
      hallazgos: 'Hígado con aumento difuso de la ecogenicidad.',
      conclusion: 'Esteatosis hepática leve.',
    })

    // Ordenadas de la más reciente a la más antigua.
    expect(r.solicitudes[0].citaId).toBe(0)
  })

  it('no repite un estudio validado que ya viene en la evidencia de su cita', async () => {
    respuestas.set('/api/v1/pacientes/1', pacienteV1)
    respuestas.set('/api/v1/pacientes/1/notas-soap?tamano=100', {
      contenido: [{ id: 1, citaId: 6, creadaEn: '2026-11-26T15:00:00Z', estado: 'FIRMADA', reemplazadaPorNotaId: null, diagnosticoPresuntivo: null }],
    })
    respuestas.set('/api/v1/citas/6/evidencia-laboratorio', {
      citaId: 6,
      estudios: [{ ordenId: 4, estudio: estudioLab, estado: 'VALIDADO', estadoOrden: 'REALIZADA', firma: firmaLab, resultados: [] }],
    })
    respuestas.set('/api/v1/citas/6/evidencia-imagen', { citaId: 6, estudios: [] })
    respuestas.set('/api/v1/ordenes-laboratorio/4/resultado', {
      ordenId: 4,
      estudio: estudioLab,
      folioSolicitud: 'LAB-2026-11-0003',
      muestraFolio: 'M-1',
      interpretacion: '',
      firma: firmaLab,
      resultados: [],
    })
    respuestas.set('/api/v1/pacientes/1/resultados-laboratorio?tamano=100', {
      contenido: [{ ordenId: 4, estudio: estudioLab, folioSolicitud: 'LAB-2026-11-0003', muestraFolio: 'M-1', validadoEn: '2026-11-27T17:20:00Z', fueraDeRango: false }],
    })
    respuestas.set('/api/v1/pacientes/1/informes-imagen?tamano=100', { contenido: [] })

    const r = await resultados(1)
    expect(r.solicitudes).toHaveLength(1)
    expect(r.solicitudes[0].estudios).toHaveLength(1)
  })
})

describe('Avisos en maya-main', () => {
  it('junta laboratorio e imagen con su texto y marca vistos solo los del paciente', async () => {
    respuestas.set('/api/v1/avisos-laboratorio?tamano=100', {
      contenido: [
        {
          id: 1,
          ordenId: 4,
          tipo: 'RESULTADO',
          estudio: estudioLab,
          paciente: { id: 1, numeroExpediente: '000001', nombre: 'Lucía Hernández Mendoza' },
          folioSolicitud: 'LAB-2026-11-0003',
          fecha: '2026-11-27T17:20:00Z',
          visto: false,
          evento: null,
        },
      ],
    })
    respuestas.set('/api/v1/avisos-imagen?tamano=100', {
      contenido: [
        {
          id: 9,
          ordenId: 1,
          estudio: estudioImg,
          sala,
          paciente: { id: 2, numeroExpediente: '000002', nombre: 'Jorge Luis Paredes' },
          folioSolicitud: 'IMG-2026-12-0002',
          numeroAcceso: 'IMG202612000201',
          fecha: '2026-12-03T16:08:38Z',
          visto: false,
        },
      ],
    })

    const lista = await avisos()
    expect(lista.map((a) => a.texto)).toEqual(['Resultado listo: Perfil de lípidos', 'Informe listo: Ultrasonido abdominal'])
    expect(lista[0].pacienteId).toBe(1)

    await marcarLeidos(1)
    expect(publicados).toEqual(['/api/v1/avisos-laboratorio/1/visto'])
  })
})

describe('Avisos al médico · texto según el tipo', () => {
  it('distingue resultado, informe, no procede (con su motivo) y sin horario', async () => {
    const { textoAviso } = await import('./apiV1')
    expect(textoAviso('RESULTADO', 'Química sanguínea', 'Resultado listo')).toBe('Resultado listo: Química sanguínea')
    expect(textoAviso('INFORME', 'Ultrasonido abdominal', 'Informe listo', null)).toBe('Informe listo: Ultrasonido abdominal')
    expect(textoAviso('NO_PROCEDE', 'Ultrasonido abdominal', 'Informe listo', 'Paciente: No llegó en ayuno')).toBe(
      'No procede: Ultrasonido abdominal (Paciente: No llegó en ayuno)',
    )
    expect(textoAviso('NO_PROCEDE', 'Química sanguínea', 'Resultado listo')).toBe('No procede: Química sanguínea')
    expect(textoAviso('SIN_HORARIO', 'Tomografía de cráneo', 'Informe listo')).toBe('Sin horario disponible: Tomografía de cráneo')
  })

  it('el «no procede» de laboratorio dice quién y por qué (revisión del 06/12)', () => {
    expect(motivoEventoLab({ tipo: 'PACIENTE', motivo: 'NO_CUMPLIO_INDICACIONES' })).toBe(
      'Paciente: No cumplió indicaciones (ayuno o preparación)',
    )
    expect(motivoEventoLab({ tipo: 'EQUIPO_MEDICO', motivo: 'EQUIPO_DESCOMPUESTO' })).toBe(
      'Equipo médico: Equipo descompuesto o en mantenimiento',
    )
    expect(motivoEventoLab({ tipo: 'EQUIPO_MEDICO', motivo: 'OTRO_EQUIPO', observaciones: 'Se fue la luz' })).toBe(
      'Equipo médico: Se fue la luz',
    )
    expect(motivoEventoLab(null)).toBeNull()
  })
})
