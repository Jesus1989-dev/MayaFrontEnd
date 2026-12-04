import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { LayoutPrincipal } from './LayoutPrincipal'
import type { Rol, Usuario } from './menus'

function mostrarCon(rol: Rol, nombre = 'Ana Torres', ruta = '/') {
  const usuario: Usuario = { nombre, rol, institucion: '[Hospital]' }
  const router = createMemoryRouter(
    [{ path: '*', element: <LayoutPrincipal usuario={usuario} />, children: [{ path: '*', element: <p>contenido</p> }] }],
    { initialEntries: [ruta] },
  )
  render(<RouterProvider router={router} />)
}

function opcionesDelMenu() {
  const nav = screen.getByRole('navigation', { name: 'Menú principal' })
  return within(nav).getAllByRole('link').map((a) => a.textContent)
}

describe('LayoutPrincipal', () => {
  it('recepción ve registro, búsqueda y agenda', () => {
    mostrarCon('RECEPCION')
    expect(opcionesDelMenu()).toEqual(['Registro de paciente', 'Buscar paciente', 'Agenda de citas'])
  })

  it('enfermería ve sus citas y somatometría', () => {
    mostrarCon('ENFERMERIA')
    expect(opcionesDelMenu()).toEqual(['Mis citas de hoy', 'Somatometría'])
  })

  it('el médico ve las opciones de consulta', () => {
    mostrarCon('MEDICO', 'Dr. Luis Méndez')
    expect(opcionesDelMenu()).toEqual([
      'Mis citas de hoy',
      'Somatometría',
      'Consulta en curso',
      'Solicitud de estudios',
      'Consultar expediente',
      'Resultados nuevos',
      'Visibilidad en portal',
    ])
  })

  it('el gabinete: recepción programa estudios y ve llegadas, su agenda y salas', () => {
    mostrarCon('RECEPCION_GABINETE', 'Laura Medina')
    expect(opcionesDelMenu()).toEqual(['Programar estudios', 'Llegadas de hoy', 'Agenda de estudios', 'Salas y equipos'])
  })

  it('una pantalla completa no lleva barra lateral', () => {
    const usuario: Usuario = { nombre: 'Dr. Raúl Ibarra', rol: 'ESPECIALISTA_IMAGEN', institucion: '[Hospital]' }
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: <LayoutPrincipal usuario={usuario} />,
          children: [{ path: 'imagen/estudio', element: <p>visor</p>, handle: { pantallaCompleta: true } }],
        },
      ],
      { initialEntries: ['/imagen/estudio'] },
    )
    render(<RouterProvider router={router} />)
    expect(screen.getByText('visor')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Menú principal' })).not.toBeInTheDocument()
  })

  it('el laboratorista ve su flujo de trabajo', () => {
    mostrarCon('LABORATORISTA', 'QFB Sofía Núñez')
    expect(opcionesDelMenu()).toEqual(['Agenda de hoy', 'Lista de trabajo', 'Muestra en proceso', 'Por validar'])
  })

  it('muestra la tarjeta del usuario con su rol e institución', () => {
    mostrarCon('RECEPCION')
    expect(screen.getByText('Ana Torres')).toBeInTheDocument()
    expect(screen.getByText('Recepción · [Hospital]')).toBeInTheDocument()
  })

  it('marca la opción activa según la ruta', () => {
    mostrarCon('RECEPCION', 'Ana Torres', '/recepcion/agenda')
    expect(screen.getByRole('link', { name: 'Agenda de citas' })).toHaveAttribute('aria-current', 'page')
  })

  it('renderiza el contenido de la ruta hija', () => {
    mostrarCon('RECEPCION')
    expect(screen.getByText('contenido')).toBeInTheDocument()
  })
})
