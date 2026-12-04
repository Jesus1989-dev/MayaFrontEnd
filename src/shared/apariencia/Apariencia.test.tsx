import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { Marca } from '../marca/Marca'
import { aplicarTema } from './apariencia'
import { SelectorApariencia } from './SelectorApariencia'

describe('Apariencia (Manual de identidad, sección 11)', () => {
  afterEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-tema')
  })

  it('por defecto deja decidir al sistema: modo oscuro, o alto contraste si lo pide', () => {
    aplicarTema()
    expect(document.documentElement).not.toHaveAttribute('data-tema')
  })

  it('cambia a claro o alto contraste y lo recuerda en este navegador', async () => {
    render(<SelectorApariencia />)
    const u = userEvent.setup()

    await u.selectOptions(screen.getByLabelText('Apariencia'), 'claro')
    expect(document.documentElement).toHaveAttribute('data-tema', 'claro')
    expect(localStorage.getItem('maya.tema')).toBe('claro')

    await u.selectOptions(screen.getByLabelText('Apariencia'), 'alto-contraste')
    expect(document.documentElement).toHaveAttribute('data-tema', 'alto-contraste')

    await u.selectOptions(screen.getByLabelText('Apariencia'), 'automatico')
    expect(document.documentElement).not.toHaveAttribute('data-tema')
    expect(localStorage.getItem('maya.tema')).toBeNull()
  })

  it('aplica al cargar el modo guardado', () => {
    localStorage.setItem('maya.tema', 'claro')
    aplicarTema()
    expect(document.documentElement).toHaveAttribute('data-tema', 'claro')
  })
})

describe('Firma de MAYA', () => {
  it('la horizontal lleva el descriptor, no el lema', () => {
    render(<Marca version="horizontal" />)
    expect(screen.getByRole('img', { name: 'MAYA · Expediente clínico integrado' })).toHaveTextContent('EXPEDIENTE CLÍNICO INTEGRADO')
    expect(screen.queryByText(/Evolucionando la forma de crear/)).not.toBeInTheDocument()
  })

  it('la compacta no lleva divisor ni descriptor', () => {
    render(<Marca version="compacta" />)
    expect(screen.getByRole('img', { name: 'MAYA' })).not.toHaveTextContent('EXPEDIENTE')
  })
})
