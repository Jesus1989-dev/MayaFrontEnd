import { useId, useState } from 'react'
import { ApiError } from '../api/cliente'
import { esMayaMain } from '../api/backend'
import { AL_NO_PROCEDER, AL_NO_PROCEDER_IMAGEN, enDias, MOTIVOS, type CausaNoProcede, type DatosNoProcede } from './noProcede'
import '../../laboratorio/laboratorio.css'

interface Props {
  area: keyof typeof MOTIVOS
  /** Motivo de equipo ya elegido (p. ej. el analizador no tiene reactivos). */
  motivoEquipoInicial?: string
  /** Aviso destacado en la sección de equipo médico ("NO HAY REACTIVOS EN EXISTENCIA"). */
  avisoEquipo?: string
  enviando: boolean
  error: unknown
  alEnviar: (datos: DatosNoProcede) => void
}

/**
 * "No procede estudio" (audio del 01/12): dos grupos con el mismo formato en laboratorio e imagen. El técnico no
 * reprograma: registra el motivo (y, si es por el equipo, el tiempo estimado en un campo aparte) y firma el evento.
 */
export function SeccionesNoProcede({ area, motivoEquipoInicial = '', avisoEquipo, enviando, error, alEnviar }: Props) {
  const motivos = MOTIVOS[area]
  const alNoProceder = area === 'imagen' && esMayaMain() ? AL_NO_PROCEDER_IMAGEN : AL_NO_PROCEDER
  const [motivoEquipo, setMotivoEquipo] = useState(motivoEquipoInicial)
  const [fecha, setFecha] = useState(enDias(1))
  const [motivoPaciente, setMotivoPaciente] = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [faltaEquipo, setFaltaEquipo] = useState(false)
  const [faltaPaciente, setFaltaPaciente] = useState(false)
  const [faltanObservaciones, setFaltanObservaciones] = useState(false)
  const [causa, setCausa] = useState<CausaNoProcede | null>(null)
  const ids = { motivoEquipo: useId(), fecha: useId(), motivoPaciente: useId(), observaciones: useId() }
  const api = error instanceof ApiError ? error : null
  const errorFecha = api?.errores.find((e) => e.campo === 'fecha')?.mensaje
  const errorGeneral = error && !errorFecha ? (api?.errores[0]?.mensaje ?? (error as Error).message) : null

  return (
    <>
      <section
        className={avisoEquipo ? 'tarjeta muestra__seccion muestra__seccion--aviso' : 'tarjeta muestra__seccion'}
        aria-label="Equipo médico"
      >
        <h2 className="seccion__titulo">Equipo médico</h2>
        {avisoEquipo && <p className="banda__titulo">{avisoEquipo}</p>}
        <div className="campo">
          <label htmlFor={ids.motivoEquipo}>Motivo</label>
          <select id={ids.motivoEquipo} value={motivoEquipo} aria-invalid={faltaEquipo} onChange={(e) => setMotivoEquipo(e.target.value)}>
            <option value="">Elige el motivo…</option>
            {motivos.equipo.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          {faltaEquipo && <p className="campo__error">Elige el motivo.</p>}
        </div>
        <div className="campo">
          <label htmlFor={ids.fecha}>Tiempo estimado para reprogramar</label>
          <input id={ids.fecha} type="date" min={enDias(1)} value={fecha} aria-invalid={!!errorFecha} onChange={(e) => setFecha(e.target.value)} />
          {errorFecha && <p className="campo__error">{errorFecha}</p>}
        </div>
        {causa === 'EQUIPO' && errorGeneral && (
          <p className="aviso-error" role="alert">
            {errorGeneral}
          </p>
        )}
        <div className="muestra__pie">
          <p className="nota__pie">{alNoProceder}</p>
          <button
            type="button"
            className="boton boton--primario"
            disabled={enviando}
            onClick={() => {
              setFaltaEquipo(!motivoEquipo)
              if (!motivoEquipo) return
              setCausa('EQUIPO')
              alEnviar({ causa: 'EQUIPO', motivo: motivoEquipo, fecha })
            }}
          >
            Validar y firmar evento
          </button>
        </div>
      </section>

      <section className="tarjeta muestra__seccion" aria-label="Paciente">
        <h2 className="seccion__titulo">Paciente</h2>
        <div className="campo">
          <label htmlFor={ids.motivoPaciente}>Motivo</label>
          <select id={ids.motivoPaciente} value={motivoPaciente} aria-invalid={faltaPaciente} onChange={(e) => setMotivoPaciente(e.target.value)}>
            <option value="">Elige el motivo…</option>
            {motivos.paciente.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          {faltaPaciente && <p className="campo__error">Elige el motivo.</p>}
        </div>
        <div className="campo">
          <label htmlFor={ids.observaciones}>Observaciones</label>
          <textarea
            id={ids.observaciones}
            rows={2}
            maxLength={250}
            value={observaciones}
            placeholder="Llegó con gripa"
            aria-invalid={faltanObservaciones}
            onChange={(e) => setObservaciones(e.target.value)}
          />
          {faltanObservaciones && <p className="campo__error">Con "Otro", describe lo que pasó.</p>}
        </div>
        {causa === 'PACIENTE' && errorGeneral && (
          <p className="aviso-error" role="alert">
            {errorGeneral}
          </p>
        )}
        <div className="muestra__pie">
          <p className="nota__pie">{alNoProceder}</p>
          <button
            type="button"
            className="boton boton--primario"
            disabled={enviando}
            onClick={() => {
              const sinObservaciones = motivoPaciente === 'Otro' && !observaciones.trim()
              setFaltaPaciente(!motivoPaciente)
              setFaltanObservaciones(sinObservaciones)
              if (!motivoPaciente || sinObservaciones) return
              setCausa('PACIENTE')
              alEnviar({ causa: 'PACIENTE', motivo: motivoPaciente, observaciones: observaciones.trim() || undefined })
            }}
          >
            Validar y firmar evento
          </button>
        </div>
      </section>
    </>
  )
}
