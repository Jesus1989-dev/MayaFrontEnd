import { Fragment, useState } from 'react'
import { diaSiguiente, hoyIso } from '../agenda/api'
import { formatearFecha } from '../pacientes/curp'
import { useHorarios } from '../programacion/api'
import { LUGAR_LABORATORIO } from '../programacion/apiV1'
import { esMayaMain } from '../shared/api/backend'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { medicoCorto, nombreAbreviado, normalizarBusqueda } from '../shared/texto'
import { ESTADOS_ORDEN, useAccionLlegada, useLlegadasLaboratorio, type FilaLlegada } from './api'
import { Urgencia } from '../shared/urgencia/Urgencia'
import { Insignia } from './Insignia'
import '../enfermeria/enfermeria.css'
import './laboratorio.css'

function coincide(f: FilaLlegada, texto: string) {
  const q = normalizarBusqueda(texto)
  return [f.curp, f.identificador, f.rfc ?? '', f.paciente, f.expediente].some((v) => normalizarBusqueda(v).includes(q))
}

/**
 * Reprogramar a quien no se presentó: la recepción elige el día y la hora de la toma (06/12; antes quedaba siempre para
 * mañana a las 07:00). Los horarios son los de la toma de muestra, sin los que ya pasaron.
 */
function FormularioReprogramar({
  fila,
  alTerminar,
  alCancelar,
}: {
  fila: FilaLlegada
  alTerminar: (mensaje: string) => void
  alCancelar: () => void
}) {
  const hoy = hoyIso()
  const [fecha, setFecha] = useState(diaSiguiente(hoy))
  const [hora, setHora] = useState('')
  const horarios = useHorarios('LABORATORIO', fecha, { lugar: esMayaMain() ? LUGAR_LABORATORIO : 'Módulo 1' })
  const libres = (horarios.data?.horarios ?? []).filter((h) => !h.ocupado && !h.pasado)
  const accion = useAccionLlegada()
  const confirmar = () =>
    accion.mutate(
      { accion: 'reprogramar', ordenes: fila.ordenes, fecha, hora },
      {
        onSuccess: () => {
          const dia = fecha === diaSiguiente(hoy) ? 'mañana' : fecha === hoy ? 'hoy' : `el ${formatearFecha(fecha)}`
          alTerminar(`Los estudios de ${fila.paciente} quedaron para ${dia} a las ${hora}.`)
        },
      },
    )
  return (
    <fieldset className="reprogramar" aria-label={`Reprogramar a ${fila.paciente}`}>
      <div className="campo">
        <label htmlFor={`dia-${fila.clave}`}>Nuevo día</label>
        <input
          id={`dia-${fila.clave}`}
          type="date"
          min={hoy}
          value={fecha}
          onChange={(e) => {
            setFecha(e.target.value)
            setHora('')
          }}
        />
      </div>
      <div className="campo">
        <label htmlFor={`hora-${fila.clave}`}>Nuevo horario</label>
        <select id={`hora-${fila.clave}`} value={hora} onChange={(e) => setHora(e.target.value)}>
          <option value="">{horarios.isSuccess && libres.length === 0 ? 'Sin horarios libres' : 'Elige'}</option>
          {libres.map((h) => (
            <option key={h.hora} value={h.hora}>
              {h.hora}
            </option>
          ))}
        </select>
      </div>
      <button type="button" className="boton boton--primario" disabled={!hora || accion.isPending} onClick={confirmar}>
        Confirmar
      </button>
      <button type="button" className="boton boton--secundario" onClick={alCancelar}>
        Cancelar
      </button>
      {accion.error && <p className="campo__error">{accion.error.message}</p>}
    </fieldset>
  )
}

/** Recepción de laboratorio · Confirmar llegada del paciente (pantalla 10 de Figma). */
export function PaginaLlegadasLab() {
  const llegadas = useLlegadasLaboratorio()
  const accion = useAccionLlegada()
  const [texto, setTexto] = useState('')
  const [filtro, setFiltro] = useState('')
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [reprogramando, setReprogramando] = useState<string | null>(null)

  if (llegadas.isError) {
    return <EstadoError codigo={llegadas.error instanceof ApiError ? llegadas.error.codigo : 'ERROR_INTERNO'} />
  }

  const filas = (llegadas.data?.filas ?? []).filter((f) => !filtro || coincide(f, filtro))
  // Como en el mockup: la primera fila por llegar va resaltada y con el botón principal.
  const siguiente = filas.find((f) => f.estado === 'POR_LLEGAR')?.clave
  const ejecutar = (f: FilaLlegada, tipo: 'confirmar' | 'no-show', texto: string) =>
    accion.mutate({ accion: tipo, ordenes: f.ordenes }, { onSuccess: () => setMensaje(texto) })

  return (
    <div className="enfermeria">
      <header className="encabezado laboratorio__encabezado">
        <div>
          <p className="encabezado__ruta">Laboratorio › Recepción</p>
          <h1>Confirmar llegada del paciente</h1>
        </div>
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
      </header>

      {mensaje && <p className="aviso-exito" role="status">{mensaje}</p>}
      {accion.isError && <p className="aviso-error" role="alert">{accion.error.message}</p>}

      <section className="tarjeta tarjeta--tabla" aria-label="Órdenes de hoy">
        <h2 className="tarjeta__titulo">
          Órdenes de hoy · {llegadas.data?.pendientes ?? 0} pendientes de llegada
        </h2>
        {llegadas.isSuccess && filas.length === 0 && (
          <p className="tarjeta__vacio">{filtro ? `Sin órdenes para "${filtro}".` : 'No hay órdenes de laboratorio para hoy.'}</p>
        )}
        {filas.length > 0 && (
          <table className="tabla tabla--plana">
            <thead>
              <tr>
                <th>Hora</th>
                <th>Paciente</th>
                <th>Estudios</th>
                <th>Médico</th>
                <th>Estado</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <Fragment key={f.clave}>
                <tr className={f.clave === siguiente ? 'fila--destacada' : undefined}>
                  <td>{f.hora}</td>
                  <td>
                    <span className="tabla__principal">{nombreAbreviado(f.paciente)}</span>
                    <span className="tabla__secundario">Exp. {f.expediente}</span>
                  </td>
                  <td>
                    {f.estudios.join(', ')}
                    {f.prioridad === 'URGENTE' && <Urgencia motivo={f.motivoUrgencia} />}
                  </td>
                  <td>{medicoCorto(f.medico)}</td>
                  <td>
                    <Insignia {...ESTADOS_ORDEN[f.estado]} />
                    {f.estado === 'POR_LLEGAR' && f.asistenciaConfirmada && (
                      <span className="tabla__secundario">✓ Confirmó asistencia</span>
                    )}
                  </td>
                  <td className="tabla__acciones">
                    {f.estado === 'POR_LLEGAR' && (
                      <>
                        <button
                          type="button"
                          className={f.clave === siguiente ? 'boton boton--primario' : 'boton boton--secundario'}
                          disabled={accion.isPending}
                          onClick={() => ejecutar(f, 'confirmar', `${f.paciente} pasó a toma de muestra.`)}
                        >
                          Confirmar llegada
                        </button>
                        <button
                          type="button"
                          className="enlace"
                          disabled={accion.isPending}
                          onClick={() => ejecutar(f, 'no-show', `${f.paciente} quedó como "No se presentó".`)}
                        >
                          No se presentó
                        </button>
                      </>
                    )}
                    {f.estado === 'NO_SE_PRESENTO' && reprogramando !== f.clave && (
                      <button
                        type="button"
                        className="enlace"
                        onClick={() => {
                          setMensaje(null)
                          setReprogramando(f.clave)
                        }}
                      >
                        Reprogramar
                      </button>
                    )}
                  </td>
                </tr>
                {reprogramando === f.clave && (
                  <tr>
                    <td colSpan={6}>
                      <FormularioReprogramar
                        fila={f}
                        alTerminar={(texto) => {
                          setReprogramando(null)
                          setMensaje(texto)
                        }}
                        alCancelar={() => setReprogramando(null)}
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
    </div>
  )
}
