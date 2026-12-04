import { useSyncExternalStore } from 'react'

/**
 * Apariencia (Manual de identidad, sección 11): oscuro es el modo principal; el claro se ofrece para
 * áreas con mucha luz y el alto contraste se activa desde aquí o solo cuando el sistema lo pide
 * (prefers-contrast: more), mientras la persona no haya elegido otro modo.
 * La elección se guarda en este navegador y se aplica como data-tema en <html>.
 */
export type Tema = 'automatico' | 'oscuro' | 'claro' | 'alto-contraste'

export const TEMAS: { valor: Tema; etiqueta: string }[] = [
  { valor: 'automatico', etiqueta: 'Oscuro (según el sistema)' },
  { valor: 'oscuro', etiqueta: 'Oscuro' },
  { valor: 'claro', etiqueta: 'Claro' },
  { valor: 'alto-contraste', etiqueta: 'Alto contraste' },
]

const CLAVE = 'maya.tema'
const oyentes = new Set<() => void>()

function leer(): Tema {
  try {
    const guardado = localStorage.getItem(CLAVE)
    return TEMAS.some((t) => t.valor === guardado) ? (guardado as Tema) : 'automatico'
  } catch {
    return 'automatico'
  }
}

/** Pone el atributo en <html>; "automático" lo quita para que decida prefers-contrast. */
export function aplicarTema(tema: Tema = leer()) {
  const raiz = document.documentElement
  if (tema === 'automatico') raiz.removeAttribute('data-tema')
  else raiz.setAttribute('data-tema', tema)
}

export function elegirTema(tema: Tema) {
  try {
    if (tema === 'automatico') localStorage.removeItem(CLAVE)
    else localStorage.setItem(CLAVE, tema)
  } catch {
    // Sin almacenamiento (modo privado): se aplica solo en esta pestaña.
  }
  aplicarTema(tema)
  oyentes.forEach((avisar) => avisar())
}

function suscribir(avisar: () => void) {
  oyentes.add(avisar)
  return () => oyentes.delete(avisar)
}

export function useTema(): Tema {
  return useSyncExternalStore(suscribir, leer, () => 'automatico')
}
