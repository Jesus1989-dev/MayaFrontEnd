import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderConRutas, simularApi } from '../test/utilidades'
import { BuscadorPacientes } from './BuscadorPacientes'

const MARIA = {
  id: 482,
  numeroExpediente: '000482',
  nombreCompleto: 'María Fernanda Ruiz Salgado',
  curp: 'RUSM880314MDFZLR05',
  tipoIdentificador: 'NSS',
  identificador: '12345678903',
  rfc: null,
  fechaNacimiento: '1988-03-14',
  edad: 38,
  sexo: 'MUJER',
  telefono: '5500000000',
  correo: 'maria.ruiz@correo.com',
}

describe('BuscadorPacientes', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('busca por el texto escrito y muestra los resultados', async () => {
    simularApi({ 'GET /api/pacientes?q=maria%20ruiz': { status: 200, cuerpo: [MARIA] } })
    renderConRutas([{ path: '/', element: <BuscadorPacientes /> }])
    const u = userEvent.setup()

    await u.type(screen.getByLabelText('Buscar por identificador único o CURP o RFC o nombre'), 'maria ruiz')
    await u.click(screen.getByRole('button', { name: 'Buscar' }))

    const fila = await screen.findByRole('row', { name: /María Fernanda Ruiz Salgado/ })
    expect(fila).toHaveTextContent('000482')
    expect(fila).toHaveTextContent('RUSM880314MDFZLR05')
    expect(fila).toHaveTextContent('38 años')
  })

  it('avisa cuando no hay resultados', async () => {
    simularApi({ 'GET /api/pacientes?q=pedro': { status: 200, cuerpo: [] } })
    renderConRutas([{ path: '/', element: <BuscadorPacientes /> }])
    const u = userEvent.setup()

    await u.type(screen.getByLabelText('Buscar por identificador único o CURP o RFC o nombre'), 'pedro')
    await u.click(screen.getByRole('button', { name: 'Buscar' }))

    expect(await screen.findByText('No encontramos pacientes con "pedro".')).toBeInTheDocument()
  })

  it('permite elegir un paciente cuando se usa como selector', async () => {
    simularApi({ 'GET /api/pacientes?q=maria': { status: 200, cuerpo: [MARIA] } })
    const alSeleccionar = vi.fn()
    renderConRutas([{ path: '/', element: <BuscadorPacientes alSeleccionar={alSeleccionar} /> }])
    const u = userEvent.setup()

    await u.type(screen.getByLabelText('Buscar por identificador único o CURP o RFC o nombre'), 'maria')
    await u.click(screen.getByRole('button', { name: 'Buscar' }))
    await u.click(await screen.findByRole('button', { name: 'Elegir' }))

    expect(alSeleccionar).toHaveBeenCalledWith(MARIA)
  })
})
