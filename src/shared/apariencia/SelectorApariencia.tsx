import { useId } from 'react'
import { TEMAS, elegirTema, useTema, type Tema } from './apariencia'

/** Configuración › Apariencia: modo oscuro, claro o alto contraste. */
export function SelectorApariencia({ className }: { className?: string }) {
  const id = useId()
  const tema = useTema()
  return (
    <div className={['apariencia', className].filter(Boolean).join(' ')}>
      <label htmlFor={id}>Apariencia</label>
      <select id={id} value={tema} onChange={(e) => elegirTema(e.target.value as Tema)}>
        {TEMAS.map((t) => (
          <option key={t.valor} value={t.valor}>
            {t.etiqueta}
          </option>
        ))}
      </select>
    </div>
  )
}
