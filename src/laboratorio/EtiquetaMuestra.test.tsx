import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { VistaMuestra } from './api'
import { EtiquetaMuestra } from './EtiquetaMuestra'

/** Etiqueta del tubo al tomar la muestra (demo con el cliente del 04/12). */
const muestra = {
  id: 76,
  folio: 'LAB-2026-12-0105-01',
  paciente: 'Andrea Molina Ríos',
  expediente: '000364',
  estudio: 'Biometría hemática completa',
  tomadaEn: '2026-12-08T15:30:00Z',
} as VistaMuestra

afterEach(() => localStorage.clear())

describe('etiqueta de la muestra', () => {
  it('lleva el código de barras del folio con nombre, expediente y estudio, y se imprime', async () => {
    const imprimir = vi.spyOn(window, 'print').mockImplementation(() => {})
    render(<EtiquetaMuestra m={muestra} />)
    expect(screen.getByRole('img', { name: 'Código de barras LAB-2026-12-0105-01' })).toBeInTheDocument()
    const hoja = screen.getByTestId('etiqueta')
    expect(hoja).toHaveTextContent('Andrea Molina Ríos')
    expect(hoja).toHaveTextContent('Exp. 000364 · Biometría hemática completa')
    // Angie, 08/12: la etiqueta lleva la fecha de la toma (o de la orden si aún no se toma).
    expect(hoja.querySelector('.etiqueta-muestra__fecha')?.textContent).toMatch(/\d{2}\/\d{2}\/\d{4}/)
    await userEvent.click(screen.getByRole('button', { name: 'Imprimir etiqueta' }))
    expect(imprimir).toHaveBeenCalled()
    expect(document.body).toHaveClass('imprimiendo-etiqueta')
    window.dispatchEvent(new Event('afterprint'))
    expect(document.body).not.toHaveClass('imprimiendo-etiqueta')
  })

  it('sin impresora muestra los datos para rotular a mano y lo recuerda en el equipo', async () => {
    const { unmount } = render(<EtiquetaMuestra m={muestra} />)
    await userEvent.click(screen.getByRole('checkbox', { name: 'No cuento con impresora' }))
    expect(screen.getByText('Rotula el tubo a mano con estos datos:')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Imprimir etiqueta' })).not.toBeInTheDocument()
    expect(screen.getByText('LAB-2026-12-0105-01')).toBeInTheDocument()
    unmount()
    render(<EtiquetaMuestra m={muestra} />)
    expect(screen.getByRole('checkbox', { name: 'No cuento con impresora' })).toBeChecked()
  })
})
