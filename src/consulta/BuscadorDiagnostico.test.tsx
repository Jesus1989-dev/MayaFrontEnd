import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { simularApi } from '../test/utilidades'
import { claveDiagnostico, type Diagnostico } from './api'
import { BuscadorDiagnostico } from './BuscadorDiagnostico'

const E119 = {
  sistema: 'CIE10',
  codigo: 'E11.9',
  descripcion: 'Diabetes mellitus tipo 2 sin complicaciones',
  equivalencia: { sistema: 'CIE11', codigo: '5A11', descripcion: 'Diabetes mellitus tipo 2', exactitud: 'APROXIMADA' },
}
const T1 = { sistema: 'CIE11', codigo: '5A10', descripcion: 'Diabetes mellitus tipo 1', equivalencia: null }

const espia = vi.fn<(d: Diagnostico | null) => void>()
const ultimo = () => espia.mock.lastCall![0]!

function Envoltura() {
  const [valor, setValor] = useState<Diagnostico | null>(null)
  return (
    <BuscadorDiagnostico
      etiqueta="A · Diagnóstico (catálogo)"
      nombreBusqueda="Buscar diagnóstico presuntivo"
      valor={valor}
      alCambiar={(d) => {
        setValor(d)
        espia(d)
      }}
    />
  )
}

function mostrar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <Envoltura />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  espia.mockReset()
})

describe('BuscadorDiagnostico: un campo CIE-10 y otro CIE-11 (pedido del 05/12)', () => {
  it('al elegir el CIE-10 llena el CIE-11 sugerido, y el médico puede cambiar el CIE-11', async () => {
    simularApi({
      'GET /api/catalogos/cie?sistema=CIE10&q=e11': { status: 200, cuerpo: [E119] },
      'GET /api/catalogos/cie?sistema=CIE11&q=5a10': { status: 200, cuerpo: [T1] },
    })
    mostrar()
    const u = userEvent.setup()

    await u.type(screen.getByLabelText('Buscar diagnóstico presuntivo'), 'e11')
    await u.click(await screen.findByRole('option', { name: /^E11\.9/ }))

    expect(screen.getByText('E11.9 · Diabetes mellitus tipo 2 sin complicaciones')).toBeInTheDocument()
    expect(screen.getByText('5A11 · Diabetes mellitus tipo 2')).toBeInTheDocument()
    expect(screen.getByText('Equivalente sugerido (aproximado): revísalo')).toBeInTheDocument()
    expect(claveDiagnostico(ultimo())).toEqual({ sistema: 'CIE10', codigo: 'E11.9', codigoEquivalente: '5A11' })

    await u.click(screen.getByRole('button', { name: 'Cambiar CIE-11 de A · Diagnóstico (catálogo)' }))
    await u.type(screen.getByLabelText('Buscar CIE-11 de diagnóstico presuntivo'), '5a10')
    await u.click(await screen.findByRole('option', { name: /^5A10/ }))

    expect(screen.getByText('5A10 · Diabetes mellitus tipo 1')).toBeInTheDocument()
    expect(screen.getByText('Elegido por el médico')).toBeInTheDocument()
    expect(screen.getByText('E11.9 · Diabetes mellitus tipo 2 sin complicaciones')).toBeInTheDocument()
    expect(claveDiagnostico(ultimo())).toEqual({ sistema: 'CIE10', codigo: 'E11.9', codigoEquivalente: '5A10' })
  })

  it('también se puede empezar por el CIE-11', async () => {
    simularApi({ 'GET /api/catalogos/cie?sistema=CIE11&q=5a10': { status: 200, cuerpo: [T1] } })
    mostrar()
    const u = userEvent.setup()

    await u.type(screen.getByLabelText('Buscar CIE-11 de diagnóstico presuntivo'), '5a10')
    await u.click(await screen.findByRole('option', { name: /^5A10/ }))

    expect(screen.getByText('5A10 · Diabetes mellitus tipo 1')).toBeInTheDocument()
    expect(screen.getByLabelText('Buscar diagnóstico presuntivo')).toBeInTheDocument()
    expect(claveDiagnostico(ultimo())).toEqual({ sistema: 'CIE11', codigo: '5A10' })
  })
})
