import { useState } from 'react'
import { Link } from 'react-router'
import { Insignia } from '../laboratorio/Insignia'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { nombreAbreviado } from '../shared/texto'
import { SeccionesNoProcede } from '../shared/noProcede/SeccionesNoProcede'
import { Urgencia } from '../shared/urgencia/Urgencia'
import { useAgendaEspecialista, useConfirmarEnSala, useMarcarRealizado, useNoProcedeImagen, type FilaGabinete } from './api'
import '../enfermeria/enfermeria.css'
import '../laboratorio/laboratorio.css'
import './gabinete.css'

/** Estado de la fila desde el punto de vista del especialista (mockup "Radiólogo, Ultrasonidista"). */
function estado(f: FilaGabinete): { texto: string; tono: string } {
  if (f.estado === 'EN_GABINETE') return f.enSala ? { texto: 'En sala', tono: 'acento' } : { texto: 'Por llegar', tono: 'aviso' }
  if (f.estado === 'REALIZADO') return { texto: 'Realizado · por interpretar', tono: 'exito' }
  return { texto: 'Realizado · informado', tono: 'exito' }
}

/**
 * Especialista (radiólogo, ultrasonidista) · Agenda de hoy: "Confirmar llegada a gabinete". Los estudios de sus
 * modalidades que recepción ya recibió. El especialista confirma que el paciente entró a la sala, marca el estudio
 * como realizado y lo interpreta en el visor (mockup 08).
 */
export function PaginaAgendaEspecialista() {
  const agenda = useAgendaEspecialista()
  const enSala = useConfirmarEnSala()
  const realizado = useMarcarRealizado()
  const noProcede = useNoProcedeImagen()
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [sinProceder, setSinProceder] = useState<FilaGabinete | null>(null)

  if (agenda.isError) {
    return <EstadoError codigo={agenda.error instanceof ApiError ? agenda.error.codigo : 'ERROR_INTERNO'} />
  }
  const filas = agenda.data?.filas ?? []
  const siguiente = filas.find((f) => f.estado === 'EN_GABINETE' && !f.enSala)?.ordenId
  const error = enSala.error ?? realizado.error

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Especialista</p>
        <h1>Confirmar llegada a gabinete</h1>
      </header>
      {mensaje && <p className="aviso-exito" role="status">{mensaje}</p>}
      {error && <p className="aviso-error" role="alert">{error.message}</p>}
      <section className="tarjeta tarjeta--tabla" aria-label="Estudios de hoy">
        <h2 className="tarjeta__titulo">Estudios de hoy · {agenda.data?.pendientes ?? 0} pendientes de llegada</h2>
        {agenda.isSuccess && filas.length === 0 && (
          <p className="tarjeta__vacio">Nadie ha llegado al gabinete para tus estudios. Recepción confirma las llegadas.</p>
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
              {filas.map((f) => (
                <tr key={f.ordenId} className={f.ordenId === siguiente ? 'fila--destacada' : undefined}>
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
                    {f.estado === 'EN_GABINETE' && !f.enSala && (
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
                    {f.estado === 'EN_GABINETE' && f.enSala && (
                      <>
                        <button
                          type="button"
                          className="boton boton--primario"
                          disabled={realizado.isPending}
                          onClick={() => realizado.mutate(f.ordenId)}
                        >
                          Estudio realizado
                        </button>
                        <Link className="enlace" to={`/imagen/estudio?orden=${f.ordenId}`}>
                          Abrir
                        </Link>
                      </>
                    )}
                    {f.estado === 'EN_GABINETE' && (
                      <button
                        type="button"
                        className="enlace"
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
              ))}
            </tbody>
          </table>
        )}
      </section>
      {sinProceder && (
        <section className="no-procede" aria-label="No procede estudio">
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
                      `Evento firmado: ${sinProceder.estudio} de ${sinProceder.paciente} no procede. El médico recibió el aviso para decidir y la orden quedó "Por programar".`,
                    )
                    setSinProceder(null)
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
