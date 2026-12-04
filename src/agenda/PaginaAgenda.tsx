import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { Campo } from '../shared/formulario/Campo'
import { BuscadorPacientes } from '../pacientes/BuscadorPacientes'
import type { PacienteResumen } from '../pacientes/api'
import { formatearFecha } from '../pacientes/curp'
import {
  diaSiguiente,
  hoyIso,
  TIPOS_CITA,
  useAgenda,
  useAgendarCita,
  useMedicos,
  usePaciente,
  type Espacio,
  type TipoCita,
} from './api'
import './PaginaAgenda.css'

const TODAS = ''

function sinCampo(errores: Record<string, string>, campo: string): Record<string, string> {
  const copia = { ...errores }
  delete copia[campo]
  return copia
}

interface Conflicto {
  mensaje: string
  disponibles: string[]
}

/** "HH:mm" de ahora, o null si la agenda no es de hoy (entonces ninguna hora ha pasado). */
function horaActualSiEsHoy(fecha: string, hoy: string): string | null {
  if (fecha !== hoy) return null
  const ahora = new Date()
  return `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`
}

function ListaHorarios({
  horarios,
  horaActual,
  alElegir,
}: {
  horarios: Espacio[]
  horaActual: string | null
  alElegir: (hora: string) => void
}) {
  return (
    <ul className="horarios" aria-label="Horarios del día">
      {horarios.map((e) => {
        const pasado = horaActual !== null && e.hora <= horaActual
        return (
          <li key={e.hora} className="horarios__fila">
            <span className="horarios__hora">{e.hora}</span>
            {e.cita ? (
              <div className="horarios__ocupado">
                {e.cita.paciente} · {TIPOS_CITA[e.cita.tipo]}
                {e.cita.asistenciaConfirmada && <span className="insignia insignia--exito"> Confirmó asistencia</span>}
              </div>
            ) : e.estado === 'OCUPADO' ? (
              // maya-main no dice de quién es un espacio ocupado (regla de la agenda): solo que está ocupado.
              <div className="horarios__ocupado">Ocupado</div>
            ) : (
              <button
                type="button"
                className="horarios__libre"
                aria-label={`${e.hora} ${pasado ? 'Pasado' : 'Disponible'}`}
                disabled={pasado}
                onClick={() => alElegir(e.hora)}
              >
                {pasado ? 'Pasado' : 'Disponible'}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Pantalla 03 · Recepción · Agenda de citas (primera vez y subsecuente). */
export function PaginaAgenda() {
  const hoy = hoyIso()
  const [parametros, setParametros] = useSearchParams()
  const medicos = useMedicos()
  const agendar = useAgendarCita()

  const [especialidad, setEspecialidad] = useState(TODAS)
  const [medicoElegido, setMedicoElegido] = useState<number | null>(null)
  const [fecha, setFecha] = useState(hoy)
  /** Mientras la recepción no elija el día a mano, la agenda puede saltar sola al día siguiente. */
  const [fechaAutomatica, setFechaAutomatica] = useState(true)

  const idDesdeUrl = Number(parametros.get('paciente')) || null
  const [pacienteElegido, setPacienteElegido] = useState<PacienteResumen | null>(null)
  const desdeUrl = usePaciente(pacienteElegido ? null : idDesdeUrl)
  const paciente = pacienteElegido ?? desdeUrl.data ?? null

  const [hora, setHora] = useState('')
  const [tipo, setTipo] = useState<TipoCita | ''>('')
  const [motivo, setMotivo] = useState('')
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [conflicto, setConflicto] = useState<Conflicto | null>(null)
  const [confirmacion, setConfirmacion] = useState<string | null>(null)

  const lista = medicos.data ?? []
  const especialidades = [...new Set(lista.map((m) => m.especialidad).filter((e): e is string => !!e))]
  const filtrados = especialidad === TODAS ? lista : lista.filter((m) => m.especialidad === especialidad)
  const medico = filtrados.find((m) => m.id === medicoElegido) ?? filtrados[0] ?? null

  const agenda = useAgenda(medico?.id ?? null, fecha)
  const horarios = agenda.data?.horarios ?? []
  const horaActual = horaActualSiEsHoy(fecha, hoy)
  const elegibles = horarios.filter((e) => horaActual === null || e.hora > horaActual)
  const hoyTerminado = agenda.isSuccess && horaActual !== null && elegibles.length === 0

  // Si al abrir la agenda la de hoy ya terminó, se muestra el día siguiente (ajuste durante el render, sin efecto).
  if (fechaAutomatica && hoyTerminado) {
    setFecha(diaSiguiente(hoy))
  }

  const cambiarFecha = (nueva: string) => {
    setFecha(nueva)
    setFechaAutomatica(false)
    setConflicto(null)
  }

  const elegirHora = (h: string) => {
    setHora(h)
    setConflicto(null)
    setErrores((e) => sinCampo(e, 'hora'))
  }

  const cambiarPaciente = () => {
    setPacienteElegido(null)
    setParametros({}, { replace: true })
  }

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    setConfirmacion(null)
    setConflicto(null)
    const faltantes: Record<string, string> = {}
    if (!paciente) faltantes.pacienteId = 'Elige un paciente'
    if (!hora) faltantes.hora = 'Elige el horario'
    if (!motivo.trim()) faltantes.motivo = 'Escribe el motivo'
    setErrores(faltantes)
    if (!paciente || !medico || Object.keys(faltantes).length > 0) return

    agendar.mutate(
      { pacienteId: paciente.id, medicoId: medico.id, fecha, hora, motivo: motivo.trim(), tipo: tipo || null },
      {
        onSuccess: (cita) => {
          const dia = cita.fecha === hoy ? '' : ` del ${formatearFecha(cita.fecha)}`
          setConfirmacion(`Cita agendada: ${cita.paciente} a las ${cita.hora}${dia} con ${medico.nombre}.`)
          setHora('')
          setMotivo('')
          setTipo('')
        },
        onError: (error) => {
          if (error instanceof ApiError && error.codigo === 'HORARIO_OCUPADO') {
            setConflicto({ mensaje: error.message, disponibles: (error.datos.disponibles as string[]) ?? [] })
          } else if (error instanceof ApiError && error.errores.length > 0) {
            setErrores(Object.fromEntries(error.errores.map((x) => [x.campo, x.mensaje])))
          } else {
            setErrores({ general: error.message })
          }
        },
      },
    )
  }

  if (medicos.isError) {
    return <EstadoError codigo={medicos.error instanceof ApiError ? medicos.error.codigo : 'ERROR_INTERNO'} />
  }

  return (
    <div className="agenda">
      <header className="agenda__cabecera">
        <div className="encabezado">
          <p className="encabezado__ruta">Recepción › Agenda</p>
          <h1>Agenda de citas</h1>
        </div>
        <div className="agenda__filtros">
          <Campo id="medico" etiqueta="Médico">
            <select
              id="medico"
              value={medico?.id ?? ''}
              onChange={(e) => {
                setMedicoElegido(Number(e.target.value))
                setConflicto(null)
              }}
            >
              {filtrados.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="especialidad" etiqueta="Especialidad / Área">
            <select id="especialidad" value={especialidad} onChange={(e) => setEspecialidad(e.target.value)}>
              <option value={TODAS}>Todas</option>
              {especialidades.map((esp) => (
                <option key={esp} value={esp}>
                  {esp}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="dia" etiqueta="Día">
            <input
              id="dia"
              type="date"
              value={fecha}
              onChange={(e) => cambiarFecha(e.target.value)}
            />
          </Campo>
        </div>
      </header>

      <div className="agenda__cuerpo">
        <section className="tarjeta agenda__dia">
          {agenda.isPending && medico && <p className="cargando">Cargando agenda…</p>}
          {!medico && medicos.isSuccess && <p>No hay médicos con esa especialidad.</p>}
          {agenda.isError && <EstadoError codigo={agenda.error instanceof ApiError ? agenda.error.codigo : 'ERROR_INTERNO'} />}
          {fechaAutomatica && fecha !== hoy && (
            <p className="agenda__nota">La agenda de hoy ya terminó. Te mostramos el día siguiente.</p>
          )}
          {hoyTerminado && (
            <div className="agenda__terminada">
              <p>La agenda de hoy ya terminó.</p>
              <button type="button" className="boton boton--secundario" onClick={() => cambiarFecha(diaSiguiente(fecha))}>
                Ver el día siguiente
              </button>
            </div>
          )}
          {agenda.isSuccess && <ListaHorarios horarios={horarios} horaActual={horaActual} alElegir={elegirHora} />}
        </section>

        <form className="tarjeta agenda__nueva" onSubmit={enviar} noValidate>
          <h2>Nueva cita</h2>

          <div className="campo">
            <span className="campo__etiqueta">Paciente</span>
            {paciente ? (
              <div className="agenda__paciente">
                <span>
                  {paciente.nombreCompleto} · Exp. {paciente.numeroExpediente}
                </span>
                <button type="button" className="enlace" onClick={cambiarPaciente}>
                  Cambiar
                </button>
              </div>
            ) : (
              <BuscadorPacientes
                alSeleccionar={(p) => {
                  setPacienteElegido(p)
                  setErrores((e) => sinCampo(e, 'pacienteId'))
                }}
              />
            )}
            {errores.pacienteId && <p className="campo__error">{errores.pacienteId}</p>}
          </div>

          <Campo id="hora" etiqueta="Horario" error={errores.hora ?? errores.fecha}>
            <select
              id="hora"
              value={hora}
              aria-invalid={!!errores.hora || !!conflicto}
              onChange={(e) => elegirHora(e.target.value)}
            >
              <option value="">{agenda.isSuccess && elegibles.length === 0 ? 'No quedan horarios este día' : 'Elige'}</option>
              {elegibles.map((e) => (
                <option key={e.hora} value={e.hora}>
                  {e.hora}
                  {e.cita ? ' (ocupado)' : ''}
                </option>
              ))}
            </select>
          </Campo>

          {conflicto && (
            <div className="agenda__conflicto" role="alert">
              <p className="agenda__conflicto-titulo">{conflicto.mensaje}</p>
              <p>
                {conflicto.disponibles.length === 0
                  ? 'No quedan horarios libres ese día.'
                  : `Elige otro horario. Disponibles ${fecha === hoy ? 'hoy' : 'ese día'}:`}
              </p>
              <div className="agenda__sugerencias">
                {conflicto.disponibles.map((h) => (
                  <button key={h} type="button" className="agenda__sugerencia" onClick={() => elegirHora(h)}>
                    {h}
                  </button>
                ))}
              </div>
            </div>
          )}

          <Campo id="tipo" etiqueta="Tipo de cita">
            <select id="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoCita | '')}>
              <option value="">Automático (según su historial)</option>
              {Object.entries(TIPOS_CITA).map(([valor, texto]) => (
                <option key={valor} value={valor}>
                  {texto}
                </option>
              ))}
            </select>
          </Campo>

          <Campo id="motivo" etiqueta="Motivo" error={errores.motivo}>
            <input
              id="motivo"
              value={motivo}
              placeholder="Consulta de primera vez"
              aria-invalid={!!errores.motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </Campo>

          {errores.general && <p className="campo__error">{errores.general}</p>}
          {confirmacion && (
            <p className="agenda__confirmacion" role="status">
              {confirmacion}
            </p>
          )}

          <button type="submit" className="boton boton--primario agenda__agendar" disabled={agendar.isPending}>
            {agendar.isPending ? 'Agendando…' : 'Agendar cita'}
          </button>
        </form>
      </div>
    </div>
  )
}
