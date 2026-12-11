import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CitaDelDia } from '../enfermeria/api'
import { renderConRutas, simularApi } from '../test/utilidades'
import { PaginaCitasMedico } from './PaginaCitasMedico'

const base = { medicoId: 3, medico: 'Dr. Luis Méndez', tipo: 'PRIMERA_VEZ', motivo: 'Consulta de primera vez' } as const
const CITAS: CitaDelDia[] = [
  { ...base, id: 4, hora: '09:30', pacienteId: 40, paciente: 'Pedro Castillo Mora', numeroExpediente: '000484', curp: 'CAMP780923HDFSRD01', estado: 'ATENDIDA' },
  { ...base, id: 5, hora: '10:00', pacienteId: 50, paciente: 'José Ramírez Ortiz', numeroExpediente: '000485', curp: 'RAOJ850210HDFMRS06', estado: 'PROGRAMADA' },
  { ...base, id: 6, hora: '10:30', pacienteId: 60, paciente: 'María Fernanda Ruiz Salgado', numeroExpediente: '000482', curp: 'RUSM880314MDFZLR05', estado: 'EN_CONSULTA' },
  { ...base, id: 7, hora: '11:00', pacienteId: 70, paciente: 'Lucía Herrera Gómez', numeroExpediente: '000487', curp: 'HEGL920505MDFRMC02', estado: 'LLEGO' },
]

function mostrar() {
  return renderConRutas(
    [
      { path: '/medico/citas', element: <PaginaCitasMedico /> },
      { path: '/medico/consulta', element: <p>consulta en curso</p> },
    ],
    '/medico/citas',
  )
}

const fila = (paciente: string) => screen.getByRole('row', { name: new RegExp(paciente) })

describe('PaginaCitasMedico (médico · mis citas de hoy)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('muestra cuántos pacientes esperan y la acción que corresponde a cada estado', async () => {
    simularApi({ 'GET /api/citas/hoy': { status: 200, cuerpo: CITAS } })
    mostrar()

    expect(await screen.findByText('Fichas de hoy · 2 listos para consulta')).toBeInTheDocument()
    expect(within(fila('María Fernanda')).getByRole('button', { name: 'Continuar consulta' })).toBeInTheDocument()
    expect(within(fila('Lucía Herrera')).getByRole('button', { name: 'Iniciar consulta' })).toBeInTheDocument()
    expect(fila('Lucía Herrera')).toHaveTextContent('No se ha realizado la somatometría')
    expect(within(fila('Pedro Castillo')).getByRole('button', { name: 'Ver nota' })).toBeInTheDocument()
    expect(within(fila('José Ramírez')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('iniciar la consulta abre la nota de esa cita', async () => {
    simularApi({ 'GET /api/citas/hoy': { status: 200, cuerpo: CITAS } })
    const router = mostrar()
    const u = userEvent.setup()

    await u.click(within(await screen.findByRole('row', { name: /María Fernanda/ })).getByRole('button', { name: 'Continuar consulta' }))

    expect(await screen.findByText('consulta en curso')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?cita=6')
  })
})
