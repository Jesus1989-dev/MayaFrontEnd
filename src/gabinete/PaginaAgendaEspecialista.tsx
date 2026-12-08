import { Fragment, useCallback, useRef, useState } from 'react'
import { Link } from 'react-router'
import { hoyIso } from '../agenda/api'
import { Insignia } from '../laboratorio/Insignia'
import { esMayaMain } from '../shared/api/backend'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { fechaLarga, sumarDias } from '../shared/fechas'
import { BarraBusqueda } from '../shared/formulario/BarraBusqueda'
import { nombreAbreviado, normalizarBusqueda } from '../shared/texto'
import { SeccionesNoProcede } from '../shared/noProcede/SeccionesNoProcede'
import { Urgencia } from '../shared/urgencia/Urgencia'
import { useAgendaEspecialista, useConfirmarEnSala, useMarcarRealizado, useNoProcedeImagen, type FilaGabinete } from './api'
import { AdquisicionSimulada } from './AdquisicionSimulada'
import '../enfermeria/enfermeria.css'
import '../laboratorio/laboratorio.css'
import '../programacion/programacion.css'
import './gabinete.css'

/**
 * Estado de la fila desde el punto de vista del especialista. Revisión del 07/12: un estudio que aún no llega a
 * recepción salía como «Realizado · informado»; y el que recepción ya recibió decía «Por llegar», como el que no ha
 * llegado. Ahora se llaman como en recepción.
 */
function estado(f: FilaGabinete): { texto: string; tono: string } {
  if (f.estado === 'POR_LLEGAR') return { texto: 'Programado · no ha llegado', tono: 'neutro' }
  if (f.estado === 'EN_GABINETE') return f.enSala ? { texto: 'En sala', tono: 'acento' } : { texto: 'Llegó · en espera', tono: 'aviso' }
  if (f.estado === 'REALIZADO') return { texto: 'Realizado · por interpretar', tono: 'exito' }
  return { texto: 'Realizado · informado', tono: 'exito' }
}

/**
 * Especialista (radiólogo, ultrasonidista) · Agenda de hoy: "Confirmar llegada a gabinete". Los estudios de sus
 * modalidades que recepción ya recibió. El especialista confirma que el paciente entró a la sala, marca el estudio
 * como realizado y lo interpreta en el visor (mockup 08).
 */
export function PaginaAgendaEspecialista() {
  // Día de la agenda: vacío es hoy. Otros días se consultan sin acciones (revisión del 07/12).
  const [fecha, setFecha] = useState('')
  const [filtro, setFiltro] = useState('')
  const agenda = useAgendaEspecialista(fecha)
  const enSala = useConfirmarEnSala()
  const realizado = useMarcarRealizado()
  const noProcede = useNoProcedeImagen()
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [sinProceder, setSinProceder] = useState<FilaGabinete | null>(null)
  /**
   * El panel «No procede» se abre debajo de la tabla: con la agenda larga quedaba fuera de la vista y parecía que el
   * botón no hacía nada (revisión del 06/12). Al abrirse, la pantalla baja hasta él y el cursor queda en el motivo.
   */
  const alAbrirNoProcede = useCallback((panel: HTMLElement | null) => {
    if (!panel) return
    panel.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
    panel.querySelector<HTMLElement>('select, textarea, input')?.focus({ preventScroll: true })
  }, [])
  const pagina = useRef<HTMLDivElement>(null)
  /** Orden cuya adquisición simulada está abierta (maya-main: sin PACS real todavía). */
  const [adquiriendo, setAdquiriendo] = useState<number | null>(null)

  if (agenda.isError) {
    return <EstadoError codigo={agenda.error instanceof ApiError ? agenda.error.codigo : 'ERROR_INTERNO'} />
  }
  const dia = agenda.data?.fecha ?? (fecha || hoyIso())
  const esHoy = !fecha || fecha === hoyIso()
  const filas = agenda.data?.filas ?? []
  const buscado = normalizarBusqueda(filtro)
  const visibles = filas.filter(
    (f) => buscado === '' || normalizarBusqueda(`${f.paciente} ${f.expediente} ${f.folio} ${f.estudio}`).includes(buscado),
  )
  const siguiente = esHoy ? filas.find((f) => f.estado === 'EN_GABINETE' && !f.enSala)?.ordenId : undefined
  const error = enSala.error ?? realizado.error

  return (
    <div className="enfermeria" ref={pagina}>
      <header className="enfermeria__cabecera">
        <div className="encabezado">
          <p className="encabezado__ruta">Imagenología · Especialista</p>
          <h1>{esHoy ? 'Confirmar llegada a imagenología' : 'Agenda de imagenología'}</h1>
        </div>
        <div className="enfermeria__buscar">
          <BarraBusqueda etiqueta="Buscar por nombre, expediente o folio" placeholder="Ej. Martínez o 000622" alBuscar={setFiltro} />
        </div>
      </header>

      <div className="agenda-estudios__dia">
        <button type="button" className="boton boton--secundario" onClick={() => setFecha(sumarDias(dia, -1))}>
          ← Día anterior
        </button>
        <label className="campo agenda-estudios__fecha">
          <span>Fecha</span>
          <input type="date" value={dia} onChange={(e) => setFecha(e.target.value)} />
        </label>
        <button type="button" className="boton boton--secundario" onClick={() => setFecha(sumarDias(dia, 1))}>
          Día siguiente →
        </button>
        {!esHoy && (
          <button type="button" className="enlace laboratorio__volver" onClick={() => setFecha('')}>
            Volver a hoy
          </button>
        )}
      </div>
      {!esHoy && (
        <p className="enfermeria__consultorio">
          Consulta de otro día: los estudios se reciben en sala y se adquieren el día de su cita.
        </p>
      )}
      {mensaje && <p className="aviso-exito" role="status">{mensaje}</p>}
      {error && <p className="aviso-error" role="alert">{error.message}</p>}
      <section className="tarjeta tarjeta--tabla" aria-label={esHoy ? 'Estudios de hoy' : 'Estudios del día'}>
        <h2 className="tarjeta__titulo">
          {esHoy
            ? `Estudios de hoy · ${agenda.data?.pendientes ?? 0} pendientes de llegada`
            : `Estudios del ${fechaLarga(dia).replace(/^./, (l) => l.toLowerCase())} · ${filas.length} programados`}
        </h2>
        {agenda.isPending && <p className="tarjeta__vacio">Cargando…</p>}
        {agenda.isSuccess && filas.length === 0 && (
          <p className="tarjeta__vacio">
            {esHoy
              ? 'Nadie ha llegado a imagenología para tus estudios. Recepción confirma las llegadas.'
              : 'No hay estudios programados ese día.'}
          </p>
        )}
        {filas.length > 0 && visibles.length === 0 && (
          <p className="tarjeta__vacio">Ningún estudio de ese día coincide con «{filtro}».</p>
        )}
        {visibles.length > 0 && (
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
              {visibles.map((f) => (
                <Fragment key={f.ordenId}>
                <tr className={f.ordenId === siguiente ? 'fila--destacada' : undefined}>
                  <td>{f.hora ?? '—'}</td>
                  <td>
                    <span className="tabla__principal">{nombreAbreviado(f.paciente)}</span>
                    <span className="tabla__secundario">Exp. {f.expediente}</span>
                  </td>
                  <td>
                    {f.estudio}
                    {f.prioridad === 'URGENTE' && <Urgencia motivo={f.motivoUrgencia} />}
                  </td>
                  <td>{f.sala ?? 'Sin sala'}</td>
                  <td>
                    <Insignia {...estado(f)} />
                  </td>
                  <td className="tabla__acciones">
                    {esHoy && f.estado === 'EN_GABINETE' && !f.enSala && (
                      <button
                        type="button"
                        className={f.ordenId === siguiente ? 'boton boton--primario' : 'boton boton--secundario'}
                        disabled={enSala.isPending}
                        onClick={() =>
                          enSala.mutate(f.ordenId, { onSuccess: () => setMensaje(`${f.paciente} entró a la sala ${f.sala ?? ''}.`.replace(' .', '.')) })
                        }
                      >
                        Confirmar llegada
                      </button>
                    )}
                    {esHoy && f.estado === 'EN_GABINETE' && f.enSala && (
                      <>
                        {esMayaMain() ? (
                          adquiriendo !== f.ordenId && (
                            <button
                              type="button"
                              className="boton boton--primario"
                              onClick={() => {
                                setMensaje(null)
                                setAdquiriendo(f.ordenId)
                              }}
                            >
                              Adquirir imágenes
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            className="boton boton--primario"
                            disabled={realizado.isPending}
                            onClick={() => realizado.mutate(f.ordenId)}
                          >
                            Estudio realizado
                          </button>
                        )}
                        <Link className="enlace" to={`/imagen/estudio?orden=${f.ordenId}`}>
                          Abrir
                        </Link>
                      </>
                    )}
                    {esHoy && f.estado === 'EN_GABINETE' && (
                      <button
                        type="button"
                        className="boton boton--alerta"
                        aria-label={`No procede estudio · ${f.paciente}`}
                        onClick={() => {
                          noProcede.reset()
                          setMensaje(null)
                          setSinProceder(f)
                        }}
                      >
                        No procede
                      </button>
                    )}
                    {f.estado === 'REALIZADO' && (
                      <Link className="boton boton--primario" to={`/imagen/estudio?orden=${f.ordenId}`}>
                        Interpretar
                      </Link>
                    )}
                    {f.estado === 'VALIDADA' && (
                      <Link className="boton boton--secundario" to={`/imagen/estudio?orden=${f.ordenId}`}>
                        Ver informe
                      </Link>
                    )}
                  </td>
                </tr>
                {adquiriendo === f.ordenId && f.estado === 'EN_GABINETE' && (
                  <tr>
                    <td colSpan={6}>
                      <AdquisicionSimulada
                        estudio={f.estudio}
                        modalidad={f.modalidad ?? 'US'}
                        sala={f.sala}
                        enviando={realizado.isPending}
                        alCancelar={() => setAdquiriendo(null)}
                        alTerminar={() =>
                          realizado.mutate(f.ordenId, {
                            onSuccess: () => {
                              setAdquiriendo(null)
                              setMensaje(`Estudio realizado: las imágenes de ${f.paciente} están listas para interpretar.`)
                            },
                          })
                        }
                      />
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {sinProceder && (
        <section key={sinProceder.ordenId} ref={alAbrirNoProcede} className="no-procede" aria-label="No procede estudio">
          <div className="no-procede__cabecera">
            <h2 className="decision">
              No procede estudio · {nombreAbreviado(sinProceder.paciente)} · {sinProceder.estudio}
            </h2>
            <button type="button" className="boton boton--secundario" onClick={() => setSinProceder(null)}>
              Cancelar
            </button>
          </div>
          <SeccionesNoProcede
            key={sinProceder.ordenId}
            area="imagen"
            enviando={noProcede.isPending}
            error={noProcede.error}
            alEnviar={(datos) =>
              noProcede.mutate(
                { orden: sinProceder.ordenId, datos },
                {
                  onSuccess: () => {
                    setMensaje(
                      `Evento firmado: ${sinProceder.estudio} de ${sinProceder.paciente} no procede. El motivo queda en el expediente y el estudio regresó al médico para una nueva solicitud.`,
                    )
                    setSinProceder(null)
                    // El aviso de «Evento firmado» está arriba de la tabla.
                    pagina.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
                  },
                },
              )
            }
          />
        </section>
      )}
    </div>
  )
}
