import { describe, expect, it } from 'vitest'
import { salasParaEstudio } from './apiV1'

/** Elegir entre varias salas de la misma modalidad al programar un estudio de imagen (pedido del 06/12). */
const sala = (id: number, codigo: string, modalidad: string, estado: 'DISPONIBLE' | 'FUERA_DE_SERVICIO' = 'DISPONIBLE') => ({
  id, codigo, nombre: `Sala ${codigo}`, modalidad, estado, estudiosHoy: 0, fija: false, motivo: null, observaciones: null, desde: null,
})

describe('salas para un estudio', () => {
  it('ofrece las salas de su modalidad, con la actual primero y las fuera de servicio como no disponibles', () => {
    const salas = [sala(1, 'US-1', 'US'), sala(2, 'RX-2', 'DX'), sala(3, 'US-2', 'US', 'FUERA_DE_SERVICIO'), sala(4, 'US-3', 'US')]
    expect(salasParaEstudio(salas, 'US', 'US-3', 'Ultrasonido 3')).toEqual([
      { id: 4, clave: 'US-3', equipo: 'Sala US-3', disponible: true },
      { id: 1, clave: 'US-1', equipo: 'Sala US-1', disponible: true },
      { id: 3, clave: 'US-2', equipo: 'Sala US-2', disponible: false },
    ])
  })

  it('sin catálogo de salas, solo la sala actual', () => {
    expect(salasParaEstudio([], 'US', 'US-1', 'Ultrasonido 1')).toEqual([{ id: 1, clave: 'US-1', equipo: 'Ultrasonido 1', disponible: true }])
  })
})
