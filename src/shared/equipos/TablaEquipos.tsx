import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Insignia } from '../../laboratorio/Insignia'
import { MOTIVOS, type CambioEquipo, type EstadoEquipo, type MotivoFueraDeServicio } from './motivos'
import './equipos.css'

export interface FilaEquipo {
  id: number
  clave: string
  /** Celdas propias de cada pantalla (modalidad, equipo, estudios de hoy…), después de la clave. */
  celdas: ReactNode[]
  estado: EstadoEquipo
  fija: boolean
  motivo: MotivoFueraDeServicio | null
  observaciones: string | null
  desde: string | null
}

const fechaHora = (iso: string) => {
  const f = new Date(iso)
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${f.getFullYear()} ${dos(f.getHours())}:${dos(f.getMinutes())}`
}

/** Motivo y observaciones al poner fuera de servicio; con «Otro», las observaciones son obligatorias. */
function FormularioFuera({
  fila,
  motivos,
  enviando,
  alConfirmar,
  alCancelar,
}: {
  fila: FilaEquipo
  motivos: MotivoFueraDeServicio[]
  enviando: boolean
  alConfirmar: (motivo: MotivoFueraDeServicio, observaciones: string) => void
  alCancelar: () => void
}) {
  const [motivo, setMotivo] = useState<MotivoFueraDeServicio | ''>('')
  const [observaciones, setObservaciones] = useState('')
  const [error, setError] = useState<string | null>(null)
  const apartado = useRef<HTMLFieldSetElement>(null)
  const detalle = useRef<HTMLInputElement>(null)
  // Angie, 08/12: al marcar una sala, la pantalla lleva al apartado de detalles para escribirlos.
  useEffect(() => {
    apartado.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
    apartado.current?.querySelector('select')?.focus()
  }, [])
  const confirmar = () => {
    if (!motivo) return setError('Elige el motivo.')
    if (motivo === 'OTRO' && !observaciones.trim()) {
      detalle.current?.focus()
      return setError('Escribe la razón en las observaciones.')
    }
    alConfirmar(motivo, observaciones.trim())
  }
  return (
    <fieldset ref={apartado} className="equipos__fuera" aria-label={`Poner ${fila.clave} fuera de servicio`}>
      <legend className="equipos__fuera-titulo">Detalles de {fila.clave}</legend>
      <div className="campo">
        <label htmlFor={`motivo-${fila.id}`}>Motivo *</label>
        <select id={`motivo-${fila.id}`} value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoFueraDeServicio)}>
          <option value="">Elige el motivo…</option>
          {motivos.map((m) => (
            <option key={m} value={m}>
              {MOTIVOS[m]}
            </option>
          ))}
        </select>
      </div>
      <div className="campo equipos__observaciones">
        <label htmlFor={`observaciones-${fila.id}`}>Observaciones{motivo === 'OTRO' ? ' *' : ''}</label>
        <input
          ref={detalle}
          id={`observaciones-${fila.id}`}
          maxLength={500}
          value={observaciones}
          placeholder="Detalle (p. ej. falta el reactivo de glucosa)"
          onChange={(e) => setObservaciones(e.target.value)}
        />
      </div>
      <button type="button" className="boton boton--primario" disabled={enviando} onClick={confirmar}>
        Confirmar
      </button>
      <button type="button" className="boton boton--secundario" onClick={alCancelar}>
        Cancelar
      </button>
      {error && <p className="campo__error">{error}</p>}
    </fieldset>
  )
}

/**
 * Salas o equipos con su estado. En «control» se ponen fuera de servicio (con motivo) o disponibles; en «consulta»
 * solo se ve el estado, el motivo y desde cuándo (reunión con el cliente del 04/12). Las fijas nunca quedan fuera.
 */
export function TablaEquipos({
  titulo,
  cabeceras,
  filas,
  modo,
  motivos,
  enviando,
  alCambiar,
}: {
  titulo: string
  /** Cabeceras de las celdas propias, después de la clave. */
  cabeceras: string[]
  filas: FilaEquipo[]
  modo: 'control' | 'consulta'
  motivos: MotivoFueraDeServicio[]
  enviando: boolean
  alCambiar: (cambio: CambioEquipo, alTerminar: () => void) => void
}) {
  const [abierta, setAbierta] = useState<number | null>(null)
  const columnas = cabeceras.length + 3 + (modo === 'control' ? 1 : 0)
  return (
    <table className="tabla tabla--plana equipos">
      <thead>
        <tr>
          <th>{titulo}</th>
          {cabeceras.map((c) => (
            <th key={c}>{c}</th>
          ))}
          <th>Estado</th>
          <th>Motivo</th>
          {modo === 'control' && <th aria-label="Acciones" />}
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <Fragment key={f.id}>
            <tr className={f.estado === 'FUERA_DE_SERVICIO' ? 'equipos__fila--fuera' : undefined}>
              <td>
                <span className="tabla__principal">{f.clave}</span>
                {f.fija && <span className="tabla__secundario">Fija: nunca queda fuera de servicio</span>}
              </td>
              {f.celdas.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
              <td>
                {f.estado === 'DISPONIBLE' ? (
                  <Insignia texto="Disponible" tono="exito" />
                ) : (
                  <Insignia texto="Fuera de servicio" tono="peligro" />
                )}
              </td>
              <td>
                {f.estado === 'FUERA_DE_SERVICIO' ? (
                  <>
                    <span className="tabla__principal">{f.motivo ? MOTIVOS[f.motivo] : 'Sin motivo registrado'}</span>
                    {f.observaciones && <span className="tabla__secundario">{f.observaciones}</span>}
                    {f.desde && <span className="tabla__secundario">Desde {fechaHora(f.desde)}</span>}
                  </>
                ) : (
                  <span className="tabla__secundario">—</span>
                )}
              </td>
              {modo === 'control' && (
                <td className="tabla__acciones">
                  {f.fija ? (
                    <Insignia texto="Fija" tono="neutro" />
                  ) : f.estado === 'DISPONIBLE' ? (
                    abierta !== f.id && (
                      <button type="button" className="boton boton--secundario" onClick={() => setAbierta(f.id)}>
                        Poner fuera de servicio
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      className="boton boton--secundario"
                      disabled={enviando}
                      onClick={() => alCambiar({ id: f.id, estado: 'DISPONIBLE' }, () => {})}
                    >
                      Poner disponible
                    </button>
                  )}
                </td>
              )}
            </tr>
            {modo === 'control' && abierta === f.id && (
              <tr>
                <td colSpan={columnas}>
                  <FormularioFuera
                    fila={f}
                    motivos={motivos}
                    enviando={enviando}
                    alCancelar={() => setAbierta(null)}
                    alConfirmar={(motivo, observaciones) =>
                      alCambiar(
                        { id: f.id, estado: 'FUERA_DE_SERVICIO', motivo, observaciones: observaciones || undefined },
                        () => setAbierta(null),
                      )
                    }
                  />
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}
