import { useEffect, useState } from 'react'
import { textoDiagnostico, useBuscarCie, type Diagnostico, type Equivalencia, type SistemaCie } from './api'

interface Props {
  etiqueta: string
  /** Rótulo sobre los campos, p. ej. "Diagnóstico presuntivo". */
  subetiqueta?: string
  /** Texto accesible del buscador CIE-10, p. ej. "Buscar diagnóstico presuntivo". */
  nombreBusqueda: string
  valor: Diagnostico | null
  error?: string
  alCambiar: (diagnostico: Diagnostico | null) => void
}

const OTRO: Record<SistemaCie, SistemaCie> = { CIE10: 'CIE11', CIE11: 'CIE10' }
const ROTULO: Record<SistemaCie, string> = { CIE10: 'CIE-10', CIE11: 'CIE-11' }

interface Codigo {
  codigo: string
  descripcion: string
  /** Solo en el código del otro catálogo: de dónde salió. */
  exactitud?: Equivalencia['exactitud']
}

/** El código de un catálogo dentro del diagnóstico: el principal o su equivalencia. */
function codigoDe(valor: Diagnostico | null, sistema: SistemaCie): Codigo | null {
  if (!valor) return null
  if (valor.sistema === sistema) return { codigo: valor.codigo, descripcion: valor.descripcion }
  const e = valor.equivalencia
  return e && e.sistema === sistema && e.codigo ? { codigo: e.codigo, descripcion: e.descripcion ?? '', exactitud: e.exactitud } : null
}

/**
 * Elegir un código en el campo de un catálogo. Si ese catálogo es el principal (o no hay nada), el elegido pasa a ser el
 * diagnóstico y el otro campo se llena con su equivalente, salvo que el médico ya hubiera elegido el otro a mano. Si es
 * el otro catálogo, queda como el código que eligió el médico.
 */
function conElegido(valor: Diagnostico | null, d: Diagnostico): Diagnostico {
  if (!valor || valor.sistema === d.sistema) {
    const elegidoAMano = valor?.equivalencia?.exactitud === 'ELEGIDA' && valor.equivalencia.codigo
    return elegidoAMano ? { ...d, equivalencia: valor.equivalencia } : d
  }
  return {
    ...valor,
    equivalencia: { sistema: d.sistema, codigo: d.codigo, descripcion: d.descripcion, exactitud: 'ELEGIDA' },
  }
}

/** Quitar el código de un catálogo. Si era el principal, el del otro catálogo pasa a ser el diagnóstico. */
function sinCodigo(valor: Diagnostico, sistema: SistemaCie): Diagnostico | null {
  if (valor.sistema !== sistema) return { ...valor, equivalencia: null }
  const otro = codigoDe(valor, OTRO[sistema])
  return otro ? { sistema: OTRO[sistema], codigo: otro.codigo, descripcion: otro.descripcion, equivalencia: null } : null
}

function origen(c: Codigo): string | null {
  if (c.exactitud === 'ELEGIDA') return 'Elegido por el médico'
  if (c.exactitud === 'EXACTA') return 'Equivalente sugerido (exacto)'
  if (c.exactitud === 'APROXIMADA') return 'Equivalente sugerido (aproximado): revísalo'
  return null
}

function CampoCatalogo({
  sistema,
  titulo,
  etiqueta,
  nombreBusqueda,
  elegido,
  error,
  alElegir,
  alQuitar,
}: {
  sistema: SistemaCie
  /** Título visible del campo, p. ej. «Diagnóstico presuntivo CIE-11». */
  titulo: string
  etiqueta: string
  nombreBusqueda: string
  elegido: Codigo | null
  error?: boolean
  alElegir: (d: Diagnostico) => void
  alQuitar: () => void
}) {
  const [texto, setTexto] = useState('')
  const [consulta, setConsulta] = useState('')
  const resultados = useBuscarCie(sistema, consulta)

  // Espera a que se deje de escribir para no consultar en cada tecla.
  useEffect(() => {
    const espera = setTimeout(() => setConsulta(texto.trim()), 250)
    return () => clearTimeout(espera)
  }, [texto])

  const elegir = (d: Diagnostico) => {
    alElegir(d)
    setTexto('')
  }

  return (
    <div className="diagnostico__catalogo">
      <span className="diagnostico__titulo">{titulo}</span>
      {elegido ? (
        <div className="diagnostico__elegido">
          <span>
            {elegido.codigo} · {elegido.descripcion}
            {origen(elegido) && <span className="diagnostico__equivalente">{origen(elegido)}</span>}
          </span>
          <button type="button" className="enlace" aria-label={`Cambiar ${ROTULO[sistema]} de ${etiqueta}`} onClick={alQuitar}>
            Cambiar
          </button>
        </div>
      ) : (
        <>
          <input
            aria-label={nombreBusqueda}
            className="diagnostico__entrada"
            placeholder={sistema === 'CIE10' ? 'Nombre o código, p. ej. E11' : 'Nombre o código, p. ej. 5A11'}
            aria-invalid={error}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          {consulta.length >= 2 && resultados.isSuccess && (
            <ul className="diagnostico__resultados" role="listbox" aria-label={`Resultados ${ROTULO[sistema]} para ${etiqueta}`}>
              {resultados.data.length === 0 && <li className="diagnostico__vacio">Sin coincidencias en {ROTULO[sistema]}.</li>}
              {resultados.data.map((d) => (
                <li
                  key={d.codigo}
                  role="option"
                  aria-selected={false}
                  tabIndex={0}
                  className="diagnostico__opcion"
                  onClick={() => elegir(d)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      elegir(d)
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
    </div>
  )
}

/**
 * Diagnóstico del catálogo con sus dos códigos (pantalla 07 · A; pedido del 05/12): el campo CIE-10 y, debajo, el
 * CIE-11, cada uno con su título («Diagnóstico presuntivo CIE-10», «Diagnóstico presuntivo CIE-11»…).
 * Al elegir uno, el otro se llena con su equivalente de la tabla de la OMS; el médico puede cambiar cualquiera de los
 * dos.
 */
export function BuscadorDiagnostico({ etiqueta, subetiqueta, nombreBusqueda, valor, error, alCambiar }: Props) {
  // «Diagnóstico presuntivo» o «Diagnóstico final»: de él salen los títulos «… CIE-10» y «… CIE-11».
  const base = (subetiqueta ?? etiqueta).replace(/^A · /, '').replace(/\s*\*$/, '')
  return (
    <div className="diagnostico">
      <div className="diagnostico__cabecera">
        <span className="campo__etiqueta">{etiqueta}</span>
      </div>
      <div className="diagnostico__dos">
        {(['CIE10', 'CIE11'] as const).map((sistema) => (
          <CampoCatalogo
            key={sistema}
            sistema={sistema}
            titulo={`${base} ${ROTULO[sistema]}`}
            etiqueta={etiqueta}
            // El CIE-10 conserva el nombre de siempre; el CIE-11 lleva el suyo.
            nombreBusqueda={sistema === 'CIE10' ? nombreBusqueda : `Buscar CIE-11 de ${nombreBusqueda.replace(/^Buscar /, '')}`}
            elegido={codigoDe(valor, sistema)}
            error={!!error}
            alElegir={(d) => alCambiar(conElegido(valor, d))}
            alQuitar={() => valor && alCambiar(sinCodigo(valor, sistema))}
          />
        ))}
      </div>
      {error && <p className="campo__error">{error}</p>}
    </div>
  )
}
