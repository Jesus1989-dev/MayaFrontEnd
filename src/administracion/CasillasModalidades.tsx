import { MODALIDADES, type Modalidad } from './api'

/**
 * Modalidades que ve e interpreta el especialista de imagenología (Angie y Owen, 07/12): una ultrasonidista solo
 * ultrasonido; un radiólogo, las tres. Sin ninguna marcada, ve todas.
 */
export function CasillasModalidades({
  valor,
  alCambiar,
  compacta = false,
}: {
  valor: Modalidad[]
  alCambiar: (m: Modalidad[]) => void
  /** En la tabla de usuarios: título corto y sin el texto de ayuda. */
  compacta?: boolean
}) {
  return (
    <fieldset className={compacta ? 'modalidades modalidades--compacta' : 'modalidades'}>
      <legend>{compacta ? 'Modalidades' : 'Modalidades que interpreta'}</legend>
      {MODALIDADES.map((m) => (
        <label key={m.valor} className="casilla">
          <input
            type="checkbox"
            checked={valor.includes(m.valor)}
            onChange={(e) => alCambiar(e.target.checked ? [...valor, m.valor] : valor.filter((x) => x !== m.valor))}
          />
          {m.etiqueta}
        </label>
      ))}
      {!compacta && <p className="tabla__secundario">Solo verá en su agenda y podrá interpretar los estudios de estas modalidades. Sin ninguna, ve todas.</p>}
    </fieldset>
  )
}
