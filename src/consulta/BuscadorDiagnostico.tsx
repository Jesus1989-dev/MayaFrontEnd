import { useEffect, useState } from 'react'
import { NOMBRE_SISTEMA, textoDiagnostico, useBuscarCie, type Diagnostico, type SistemaCie } from './api'

interface Props {
  etiqueta: string
  /** Rótulo sobre el campo de búsqueda, p. ej. "Diagnóstico presuntivo". */
  subetiqueta?: string
  /** Texto accesible del buscador, p. ej. "Buscar diagnóstico presuntivo". */
  nombreBusqueda: string
  valor: Diagnostico | null
  error?: string
  alCambiar: (diagnostico: Diagnostico | null) => void
}

/** Selector de diagnóstico del catálogo CIE-10 / CIE-11 (pantalla 07 · A). */
export function BuscadorDiagnostico({ etiqueta, subetiqueta, nombreBusqueda, valor, error, alCambiar }: Props) {
  const [sistema, setSistema] = useState<SistemaCie>('CIE10')
  const [texto, setTexto] = useState('')
  const [consulta, setConsulta] = useState('')
  const resultados = useBuscarCie(sistema, consulta)

  // Espera a que se deje de escribir para no consultar en cada tecla.
  useEffect(() => {
    const espera = setTimeout(() => setConsulta(texto.trim()), 250)
    return () => clearTimeout(espera)
  }, [texto])

  return (
    <div className="diagnostico">
      <div className="diagnostico__cabecera">
        <span className="campo__etiqueta">{etiqueta}</span>
        {!valor && (
          <div className="segmentado" role="group" aria-label={`Catálogo para ${etiqueta}`}>
            {(Object.keys(NOMBRE_SISTEMA) as SistemaCie[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={sistema === s}
                className={sistema === s ? 'segmentado__opcion segmentado__opcion--activa' : 'segmentado__opcion'}
                onClick={() => setSistema(s)}
              >
                {NOMBRE_SISTEMA[s]}
              </button>
            ))}
          </div>
        )}
      </div>

      {subetiqueta && <span className="diagnostico__subetiqueta">{subetiqueta}</span>}
      {valor ? (
        <div className="diagnostico__elegido">
          <span>
            <span className="diagnostico__sistema">{NOMBRE_SISTEMA[valor.sistema]}</span> {textoDiagnostico(valor)}
          </span>
          <button type="button" className="enlace" onClick={() => alCambiar(null)}>
            Cambiar
          </button>
        </div>
      ) : (
        <>
          <input
            aria-label={nombreBusqueda}
            className="diagnostico__entrada"
            placeholder="Buscar por nombre o código, p. ej. E11"
            aria-invalid={!!error}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          {consulta.length >= 2 && resultados.isSuccess && (
            <ul className="diagnostico__resultados" role="listbox" aria-label={`Resultados para ${etiqueta}`}>
              {resultados.data.length === 0 && <li className="diagnostico__vacio">Sin coincidencias en {NOMBRE_SISTEMA[sistema]}.</li>}
              {resultados.data.map((d) => (
                <li
                  key={d.codigo}
                  role="option"
                  aria-selected={false}
                  tabIndex={0}
                  className="diagnostico__opcion"
                  onClick={() => {
                    alCambiar(d)
                    setTexto('')
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      alCambiar(d)
                      setTexto('')
                    }
                  }}
                >
                  {textoDiagnostico(d)}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {error && <p className="campo__error">{error}</p>}
    </div>
  )
}
