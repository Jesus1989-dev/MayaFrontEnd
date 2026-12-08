import { Fragment, useState } from 'react'
import { Link } from 'react-router'
import { Insignia } from '../laboratorio/Insignia'
import { ESTADOS_ORDEN } from '../laboratorio/api'
import { esMayaMain } from '../shared/api/backend'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { normalizarBusqueda } from '../shared/texto'
import { Urgencia } from '../shared/urgencia/Urgencia'
import { estadoFila, useAccionRecepcionGabinete, useLlegadasGabinete, type AccionRecepcion, type FilaGabinete } from './api'
import '../enfermeria/enfermeria.css'
import '../laboratorio/laboratorio.css'
import './gabinete.css'

function coincide(f: FilaGabinete, texto: string) {
  const q = normalizarBusqueda(texto)
  return [f.curp, f.identificador, f.rfc ?? '', f.paciente, f.expediente].some((v) => normalizarBusqueda(v).includes(q))
}

const fechaCorta = (iso: string) => {
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a}`
}

/** Recepción de gabinete · Confirmar llegada a gabinete (mockup 07). */
export function PaginaLlegadasGabinete() {
  const llegadas = useLlegadasGabinete()
  const accion = useAccionRecepcionGabinete()
  const [texto, setTexto] = useState('')
  const [filtro, setFiltro] = useState('')
  const [revisando, setRevisando] = useState<number | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)

  if (llegadas.isError) {
    return <EstadoError codigo={llegadas.error instanceof ApiError ? llegadas.error.codigo : 'ERROR_INTERNO'} />
  }

  const filas = (llegadas.data?.filas ?? []).filter((f) => !filtro || coincide(f, filtro))
  const ejecutar = (f: FilaGabinete, tipo: AccionRecepcion, exito: string, aunqueDuplicado = false) =>
    accion.mutate(
      { orden: f.ordenId, accion: tipo, aunqueDuplicado },
      {
        onSuccess: () => {
          setMensaje(exito)
          setRevisando(null)
        },
      },
    )

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Imagenología › Recepción</p>
        <h1>Confirmar llegada a imagenología</h1>
      </header>
      <form
        className="laboratorio__busqueda"
        onSubmit={(e) => {
          e.preventDefault()
          setFiltro(texto.trim())
        }}
      >
        <label className="campo">
          <span>Buscar por identificador único o CURP o RFC o nombre</span>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} />
        </label>
        <button type="submit" className="boton boton--primario">
          Buscar
        </button>
      </form>

      {mensaje && <p className="aviso-exito" role="status">{mensaje}</p>}
      {accion.isError && <p className="aviso-error" role="alert">{accion.error.message}</p>}

      <section className="tarjeta tarjeta--tabla" aria-label="Estudios de hoy">
        <h2 className="tarjeta__titulo">Estudios de hoy · {llegadas.data?.pendientes ?? 0} pendientes de llegada</h2>
        {llegadas.isSuccess && filas.length === 0 && (
          <p className="tarjeta__vacio">{filtro ? `Sin estudios para "${filtro}".` : 'No hay estudios de imagen para hoy.'}</p>
        )}
        {filas.length > 0 && (
          <table className="tabla tabla--plana tabla--gabinete">
            <thead>
              <tr>
                <th>Hora</th>
                <th>Paciente</th>
                <th>Estudio</th>
                <th>Sala</th>
                <th>Estado</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const duplicado = f.estado === 'POR_LLEGAR' ? f.posibleDuplicado : null
                return (
                  <Fragment key={f.ordenId}>
                    <tr className={duplicado ? 'fila--duplicado' : undefined}>
                      <td>{f.hora ?? '—'}</td>
                      <td>
                        <span className="tabla__principal">{f.paciente}</span>
                        <span className="tabla__secundario">Exp. {f.expediente}</span>
                      </td>
                      <td>
                        {f.estudio}
                        {f.prioridad === 'URGENTE' && <Urgencia motivo={f.motivoUrgencia} />}
                      </td>
                      <td>{f.sala ?? 'Sin sala'}</td>
                      <td>
                        <Insignia {...estadoFila(f)} />
                        {f.estado === 'POR_LLEGAR' && f.asistenciaConfirmada && (
                          <span className="tabla__secundario">✓ Confirmó asistencia</span>
                        )}
                      </td>
                      <td className="tabla__acciones">
                        {f.estado === 'POR_LLEGAR' && (
                          <>
                            <button
                              type="button"
                              className="boton boton--primario"
                              disabled={accion.isPending || !!duplicado}
                              onClick={() => ejecutar(f, 'llegada', `${f.paciente} llegó a imagenología (sala ${f.sala ?? 'por asignar'}).`)}
                            >
                              Confirmar llegada
                            </button>
                            {duplicado ? (
                              <button
                                type="button"
                                className="enlace"
                                aria-expanded={revisando === f.ordenId}
                                onClick={() => setRevisando(revisando === f.ordenId ? null : f.ordenId)}
                              >
                                Revisar
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="boton boton--secundario"
                                disabled={accion.isPending}
                                onClick={() => ejecutar(f, 'no-show', `${f.paciente} quedó como "No se presentó".`)}
                              >
                                No se presentó
                              </button>
                            )}
                          </>
                        )}
                        {/* maya-main: la orden que no se presentó se reprograma en «Programar estudios» (fecha, hora y sala). */}
                        {f.estado === 'NO_SE_PRESENTO' && esMayaMain() && (
                          <Link className="enlace" to="/estudios/programar">
                            Reprogramar
                          </Link>
                        )}
                        {f.estado === 'NO_SE_PRESENTO' && !esMayaMain() && (
                          <button
                            type="button"
                            className="enlace"
                            disabled={accion.isPending}
                            onClick={() => ejecutar(f, 'reprogramar', `El estudio de ${f.paciente} quedó para mañana.`)}
                          >
                            Reprogramar
                          </button>
                        )}
                      </td>
                    </tr>
                    {duplicado && revisando === f.ordenId && (
                      <tr className="fila--duplicado">
                        <td colSpan={6}>
                          <div className="duplicado" role="group" aria-label={`Revisar posible duplicado de ${f.paciente}`}>
                            <p>
                              <strong>Posible duplicado.</strong>{' '}
                              {duplicado.folio && duplicado.fecha && duplicado.estado
                                ? `${f.paciente} ya tiene ${duplicado.estudio} (${duplicado.folio}) del ${fechaCorta(duplicado.fecha)} · ${ESTADOS_ORDEN[duplicado.estado].texto}.`
                                : `${f.paciente} ya tiene otra orden reciente de ${duplicado.estudio}.`}{' '}
                              Confírmalo con el médico ({f.medico}) antes de hacer el estudio otra vez.
                            </p>
                            <div className="duplicado__acciones">
                              <button
                                type="button"
                                className="boton boton--secundario"
                                disabled={accion.isPending}
                                onClick={() => ejecutar(f, 'cancelar', `Se canceló la orden ${f.folio}: era un duplicado.`)}
                              >
                                Cancelar esta orden
                              </button>
                              <button
                                type="button"
                                className="boton boton--primario"
                                disabled={accion.isPending}
                                onClick={() =>
                                  ejecutar(f, 'llegada', `${f.paciente} llegó a imagenología. El duplicado quedó revisado.`, true)
                                }
                              >
                                Confirmar llegada de todos modos
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
