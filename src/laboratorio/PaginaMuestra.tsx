import { useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { textoDiagnostico } from '../consulta/api'
import { FotoPaciente } from '../shared/paciente/FotoPaciente'
import { BandaUrgencia } from '../shared/urgencia/Urgencia'
import { estudioCorto, nombreAbreviado } from '../shared/texto'
import {
  fechaHora,
  horaDe,
  useAccionMuestra,
  useMuestra,
  useReintentarOtra,
  useNoProcede,
  type EstadoMuestra,
  type VistaMuestra,
} from './api'
import { EtiquetaMuestra } from './EtiquetaMuestra'
import { Insignia } from './Insignia'
import { PaginaTrabajo } from './PaginaTrabajo'
import { TablaResultados } from './TablaResultados'
import { MOTIVOS } from '../shared/noProcede/noProcede'
import { SeccionesNoProcede } from '../shared/noProcede/SeccionesNoProcede'
import '../enfermeria/enfermeria.css'
import './laboratorio.css'

/** Flujo del laboratorio (revisión del 03/12): confirmar llegada, tomar muestra, procesar en analizador y por validar. */
const PASOS: { estado: EstadoMuestra; texto: string }[] = [
  { estado: 'PENDIENTE', texto: 'Llegada confirmada' },
  { estado: 'TOMADA', texto: 'Muestra tomada' },
  { estado: 'EN_PROCESO', texto: 'En analizador · por validar' },
  { estado: 'VALIDADA', texto: 'Validada' },
]

const AL_FIRMAR = 'Al firmar, el informe pasa al expediente y ya no se edita. El médico recibe un aviso.'

function Avance({ m }: { m: VistaMuestra }) {
  const actual = PASOS.findIndex((p) => p.estado === m.estado)
  const horas: (string | null)[] = [null, m.tomadaEn, m.enProcesoEn, m.validadaEn]
  return (
    <ol className="avance" aria-label="Avance de la muestra">
      {PASOS.map((p, i) => {
        const hecho = i < actual || m.estado === 'VALIDADA'
        const clase = hecho ? 'avance__paso avance__paso--hecho' : i === actual ? 'avance__paso avance__paso--actual' : 'avance__paso'
        const hora = horas[i]
        return (
          <li key={p.estado} className={clase} aria-current={i === actual ? 'step' : undefined}>
            {i + 1} · {p.texto}
            {hora && ` ${horaDe(hora)}`}
            {hecho && ' ✓'}
          </li>
        )
      })}
    </ol>
  )
}

function EventoManual({ m, abierto }: { m: VistaMuestra; abierto: boolean }) {
  const accion = useAccionMuestra(m.id)
  const [mostrar, setMostrar] = useState(abierto)
  const [observaciones, setObservaciones] = useState('')
  const id = useId()
  const error = accion.error instanceof ApiError ? (accion.error.errores[0]?.mensaje ?? accion.error.message) : null

  if (!mostrar) {
    return (
      <button type="button" className="enlace" onClick={() => setMostrar(true)}>
        Registrar un evento manual (sin resultados del analizador)
      </button>
    )
  }
  return (
    <section className="tarjeta muestra__seccion" aria-label="Evento manual">
      <div className="campo">
        <label htmlFor={id}>Observaciones</label>
        <textarea id={id} rows={2} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
        {error && <p className="campo__error">{error}</p>}
      </div>
      <div className="muestra__pie">
        <p className="nota__pie">{AL_FIRMAR}</p>
        <button
          type="button"
          className="boton boton--primario"
          disabled={accion.isPending}
          onClick={() => accion.mutate({ accion: 'evento', cuerpo: { observaciones } })}
        >
          Validar y firmar evento
        </button>
      </div>
    </section>
  )
}

/** "Química sanguínea (6 elementos)" → "química sanguínea" */
const nombreCorto = (estudio: string) => estudio.replace(/\s*\(.*\)$/, '').toLowerCase()

/** Avisos de las otras muestras del paciente con problema (pantalla 06: "Biometría hemática: el analizador no responde"). */
function OtrasMuestras({ m }: { m: VistaMuestra }) {
  const reintentar = useReintentarOtra(m.id)
  return (
    <>
      {m.otras.map((o) => (
        <div key={o.id} className="banda banda--aviso" role="alert">
          {o.analizadorSinRespuesta ? (
            <>
              <div>
                <p className="banda__titulo">{o.estudio}: el analizador no responde</p>
                <p>
                  {m.resultados.length > 0 ? `Los resultados de ${nombreCorto(m.estudio)} ya llegaron. ` : ''}
                  Los de {nombreCorto(o.estudio)} se recibirán cuando el equipo se reconecte.
                </p>
              </div>
              <button
                type="button"
                className="boton boton--secundario"
                disabled={reintentar.isPending}
                onClick={() => reintentar.mutate(o.id)}
              >
                Reintentar conexión
              </button>
            </>
          ) : (
            <>
              <div>
                <p className="banda__titulo">{o.estudio}: no hay reactivos en existencia</p>
                <p>Esa muestra se debe reprogramar.</p>
              </div>
              <Link className="boton boton--secundario" to={`/laboratorio/muestra?id=${o.id}`}>
                Abrir muestra
              </Link>
            </>
          )}
        </div>
      ))}
    </>
  )
}

/**
 * Muestra pendiente (mockup 09 · "Recepción del paciente"): procede el estudio y se continúa con la toma, o no procede
 * por el equipo médico o por el paciente. En los dos casos el laboratorista solo registra y firma el evento; el médico
 * decide (audio del 01/12).
 */
function DecisionEstudio({ m, alNoProceder }: { m: VistaMuestra; alNoProceder: () => void }) {
  const accion = useAccionMuestra(m.id)
  const noProcede = useNoProcede(m.id)

  return (
    <>
      <div className="decision">
        <p>Procede estudio</p>
        <button
          type="button"
          className="boton boton--primario"
          disabled={accion.isPending || m.sinReactivos}
          title={m.sinReactivos ? 'No hay reactivos: registra que no procede.' : undefined}
          onClick={() => accion.mutate({ accion: 'toma' })}
        >
          Continuar estudio
        </button>
      </div>
      <p className="decision">No procede estudio</p>
      {accion.isError && <p className="aviso-error" role="alert">{accion.error.message}</p>}
      <SeccionesNoProcede
        area="laboratorio"
        motivoEquipoInicial={m.sinReactivos ? MOTIVOS.laboratorio.equipo[0] : ''}
        avisoEquipo={m.sinReactivos ? 'NO HAY REACTIVOS EN EXISTENCIA' : undefined}
        enviando={noProcede.isPending}
        error={noProcede.error}
        alEnviar={(datos) => noProcede.mutate(datos, { onSuccess: alNoProceder })}
      />
    </>
  )
}

function Captura({ m }: { m: VistaMuestra }) {
  const accion = useAccionMuestra(m.id)
  const [noProcedio, setNoProcedio] = useState(false)
  const [interpretacion, setInterpretacion] = useState('')
  const idInterpretacion = useId()

  if (noProcedio) {
    return (
      <p className="aviso-exito" role="status">
        Evento firmado: el estudio no procede. El médico recibió el aviso para decidir y la orden quedó "Por programar" en recepción de
        laboratorio. <Link to="/laboratorio/trabajo">Volver a la lista de trabajo</Link>
      </p>
    )
  }

  return (
    <>
      {accion.isError && m.estado !== 'PENDIENTE' && <p className="aviso-error" role="alert">{accion.error.message}</p>}

      {m.analizadorSinRespuesta && (
        <div className="banda banda--aviso" role="alert">
          <div>
            <p className="banda__titulo">{m.estudio}: el analizador no responde</p>
            <p>Los resultados se recibirán cuando el equipo se reconecte.</p>
          </div>
          <button type="button" className="boton boton--secundario" disabled={accion.isPending} onClick={() => accion.mutate({ accion: 'reintentar' })}>
            Reintentar conexión
          </button>
        </div>
      )}

      <OtrasMuestras m={m} />

      {m.estado === 'PENDIENTE' && <DecisionEstudio m={m} alNoProceder={() => setNoProcedio(true)} />}

      {m.estado === 'TOMADA' && (
        <div className="muestra__acciones">
          <button type="button" className="boton boton--primario" disabled={accion.isPending} onClick={() => accion.mutate({ accion: 'proceso' })}>
            Procesar en el analizador
          </button>
        </div>
      )}

      {m.estado === 'EN_PROCESO' && m.resultados.length > 0 && (
        <>
          <section className="tarjeta tarjeta--tabla" aria-label="Resultados recibidos del analizador">
            <h2 className="tarjeta__titulo">Resultados recibidos del analizador · datos de ejemplo</h2>
            <TablaResultados resultados={m.resultados} />
          </section>
          <section className="tarjeta muestra__seccion">
            <div className="campo">
              <label htmlFor={idInterpretacion}>Interpretación del laboratorio</label>
              <textarea id={idInterpretacion} rows={2} value={interpretacion} onChange={(e) => setInterpretacion(e.target.value)} />
            </div>
            <div className="muestra__pie">
              <p className="nota__pie">{AL_FIRMAR}</p>
              <button
                type="button"
                className="boton boton--primario"
                disabled={accion.isPending}
                onClick={() => accion.mutate({ accion: 'validar', cuerpo: { interpretacion } })}
              >
                Validar y firmar {nombreCorto(m.estudio)}
              </button>
            </div>
          </section>
        </>
      )}

      {m.estado !== 'PENDIENTE' && <EventoManual key={String(m.analizadorSinRespuesta)} m={m} abierto={false} />}
    </>
  )
}

function Validada({ m }: { m: VistaMuestra }) {
  return (
    <>
      <p className="aviso-exito" role="status">
        Validada y firmada por {m.validadaPor} · {m.validadaEn && fechaHora(m.validadaEn)}. El resultado ya está en el
        expediente y el médico recibió un aviso.
      </p>
      {m.resultados.length > 0 && (
        <section className="tarjeta tarjeta--tabla" aria-label="Resultados">
          <h2 className="tarjeta__titulo">Resultados</h2>
          <TablaResultados resultados={m.resultados} />
        </section>
      )}
      {m.interpretacion && (
        <section className="tarjeta muestra__seccion">
          <h2 className="seccion__titulo">Interpretación del laboratorio</h2>
          <p>{m.interpretacion}</p>
        </section>
      )}
      {m.observaciones && (
        <section className="tarjeta muestra__seccion">
          <h2 className="seccion__titulo">Evento · observaciones</h2>
          <p>{m.observaciones}</p>
        </section>
      )}
    </>
  )
}

/** Laboratorista · Muestra en proceso: avance, resultados del analizador y firma (pantallas 11 y 12 de Figma). */
export function PaginaMuestra() {
  const [parametros] = useSearchParams()
  const id = Number(parametros.get('id')) || null
  const muestra = useMuestra(id)

  if (id === null) return <PaginaTrabajo vista="proceso" />
  if (muestra.isError) {
    return <EstadoError codigo={muestra.error instanceof ApiError ? muestra.error.codigo : 'ERROR_INTERNO'} />
  }
  if (!muestra.data) return <p className="cargando">Cargando…</p>

  const m = muestra.data
  return (
    <div className="muestra">
      <header className="encabezado">
        <p className="encabezado__ruta">
          <Link to="/laboratorio/trabajo">Laboratorio</Link> › Muestra {m.folio}
        </p>
        <h1>
          {nombreAbreviado(m.paciente)} · {estudioCorto(m.estudio)}
          {m.prioridad === 'URGENTE' && <Insignia texto="Urgente" tono="peligro" />}
        </h1>
        <div className="muestra__foto">
          <FotoPaciente archivoId={m.fotoArchivoId} nombre={m.paciente} />
        </div>
      </header>
      {m.prioridad === 'URGENTE' && <BandaUrgencia motivo={m.motivoUrgencia} />}
      <Avance m={m} />
      {m.estado !== 'VALIDADA' && <EtiquetaMuestra m={m} />}
      {m.estado === 'VALIDADA' ? <Validada m={m} /> : <Captura m={m} />}
      {/* El mockup no los muestra en la cabecera; quedan al pie como contexto de la solicitud. */}
      <p className="nota__pie muestra__contexto">
        {m.paciente} · Exp. {m.expediente}
        {m.diagnosticoPresuntivo && ` · Presuntivo: ${textoDiagnostico(m.diagnosticoPresuntivo)}`}
        {m.preguntaClinica && ` · Pregunta clínica: ${m.preguntaClinica}`}
      </p>
    </div>
  )
}
