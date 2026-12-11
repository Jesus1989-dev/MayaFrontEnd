import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useBuscarCie } from '../consulta/api'
import { useSearchParams } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { Campo } from '../shared/formulario/Campo'
import { BuscadorPacientes } from '../pacientes/BuscadorPacientes'
import type { PacienteResumen } from '../pacientes/api'
import { formatearFecha } from '../pacientes/curp'
import {
  diaSiguiente,
  DURACION_TIPO,
  hoyIso,
  TIPOS_CITA,
  useAgenda,
  useAgendarCita,
  useAgendas,
  useCambiarAFicha,
  useMedicos,
  useProximasCitas,
  quienConfirmaLlegada,
  usePaciente,
  useTipoAutomatico,
  type EstadoCita,
  type Espacio,
  type Medico,
  type VistaCita,
  type TipoCita,
} from './api'
import './PaginaAgenda.css'

const TODAS = ''
/** Opción «Todos» del filtro de médicos: para pacientes sin médico familiar asignado (revisión del 03/12). */
const TODOS_MEDICOS = -1

/** Un horario libre de algún médico, en la vista «Todos». */
interface HorarioDeMedico {
  hora: string
  medico: Medico
}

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

const ATENDIDOS: EstadoCita[] = ['LLEGO', 'EN_CONSULTA', 'ATENDIDA']

/**
 * Cómo quedó un horario que ya pasó (reunión con el cliente del 04/12: «pasado» se llama «atendido»): el paciente
 * llegó, no se presentó o el horario quedó sin cita. Null si sigue programada.
 */
function estadoPasado(estado: EstadoCita | null | undefined): string | null {
  if (!estado) return 'Sin cita'
  if (ATENDIDOS.includes(estado)) return 'Atendido'
  if (estado === 'NO_SE_PRESENTO') return 'No se presentó'
  return null
}

function ListaHorarios({
  horarios,
  horaActual,
  diaPasado,
  alElegir,
}: {
  horarios: Espacio[]
  horaActual: string | null
  /** La agenda es de un día anterior a hoy: todos sus horarios ya pasaron. */
  diaPasado: boolean
  alElegir: (hora: string) => void
}) {
  return (
    <ul className="horarios" aria-label="Horarios del día">
      {horarios.map((e) => {
        const pasado = diaPasado || (horaActual !== null && e.hora <= horaActual)
        const ocupado = !!e.cita || e.estado === 'OCUPADO'
        const comoQuedo = pasado ? estadoPasado(ocupado ? (e.cita?.estado ?? e.estadoCita ?? 'PROGRAMADA') : null) : null
        return (
          <li key={e.hora} className="horarios__fila">
            <span className="horarios__hora">{e.hora}</span>
            {e.cita ? (
              <div className="horarios__ocupado">
                {e.cita.paciente} · {TIPOS_CITA[e.cita.tipo]}
                {e.cita.asistenciaConfirmada && <span className="insignia insignia--exito"> Confirmó asistencia</span>}
                {comoQuedo && <span className="horarios__estado"> · {comoQuedo}</span>}
              </div>
            ) : ocupado ? (
              // maya-main no dice de quién es un espacio ocupado (regla de la agenda): solo cómo está.
              <div className="horarios__ocupado">{comoQuedo ?? 'Ocupado'}</div>
            ) : (
              <button
                type="button"
                className="horarios__libre"
                aria-label={`${e.hora} ${comoQuedo ?? 'Disponible'}`}
                disabled={pasado}
                onClick={() => alElegir(e.hora)}
              >
                {comoQuedo ?? 'Disponible'}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Próximas citas del paciente (maya-main). Lo de hoy es una ficha y lo futuro una cita: una cita futura se puede
 * cambiar a ficha, al primer horario libre de hoy con el mismo médico (reunión con el cliente del 04/12).
 */
function ProximasCitas({ pacienteId, hoy, medicos }: { pacienteId: number; hoy: string; medicos: Medico[] }) {
  const proximas = useProximasCitas(pacienteId)
  const cambiar = useCambiarAFicha()
  const [aviso, setAviso] = useState<string | null>(null)
  if (!proximas.data || proximas.data.length === 0) return null
  const nombreMedico = (id: number) => medicos.find((m) => m.id === id)?.nombre ?? ''
  const cambiarAFicha = (cita: VistaCita) => {
    setAviso(null)
    cambiar.mutate(cita, {
      onSuccess: (ficha) => setAviso(`Listo: ${ficha.paciente || 'el paciente'} tiene ficha hoy a las ${ficha.hora}.`),
      onError: (error) => setAviso(error.message),
    })
  }
  return (
    <div className="agenda__proximas" aria-label="Próximas citas del paciente">
      <span className="campo__etiqueta">Próximas citas del paciente</span>
      <ul>
        {proximas.data.map((c) => (
          <li key={c.id}>
            <span>
              {c.fecha === hoy ? 'Ficha de hoy' : formatearFecha(c.fecha)} · {c.hora} · {TIPOS_CITA[c.tipo]}
              {nombreMedico(c.medicoId) && ` · ${nombreMedico(c.medicoId)}`}
            </span>
            {c.fecha > hoy && (
              <button
                type="button"
                className="boton boton--secundario"
                disabled={cambiar.isPending}
                onClick={() => cambiarAFicha(c)}
              >
                Cambiar a ficha
              </button>
            )}
          </li>
        ))}
      </ul>
      {aviso && (
        <p className="agenda__aviso" role="status">
          {aviso}
        </p>
      )}
    </div>
  )
}

/** Horarios libres de todos los médicos, agrupados por hora: elegir uno fija el médico y la hora de la cita. */
function ListaTodos({
  libres,
  elegido,
  alElegir,
}: {
  libres: HorarioDeMedico[]
  elegido: HorarioDeMedico | null
  alElegir: (h: HorarioDeMedico) => void
}) {
  const porHora = new Map<string, Medico[]>()
  for (const l of libres) porHora.set(l.hora, [...(porHora.get(l.hora) ?? []), l.medico])
  if (porHora.size === 0) return <p>No quedan horarios libres este día con ningún médico.</p>
  return (
    <ul className="horarios" aria-label="Horarios libres de todos los médicos">
      {[...porHora].map(([hora, medicos]) => (
        <li key={hora} className="horarios__fila">
          <span className="horarios__hora">{hora}</span>
          <div className="horarios__medicos">
            {medicos.map((m) => {
              const activo = elegido?.hora === hora && elegido.medico.id === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`horarios__libre${activo ? ' horarios__libre--elegido' : ''}`}
                  aria-pressed={activo}
                  aria-label={`${hora} con ${m.nombre}`}
                  onClick={() => alElegir({ hora, medico: m })}
                >
                  {m.nombre}
                </button>
              )
            })}
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Pantalla 03 · Recepción · Agenda de citas (primera vez y subsecuente). */
export function PaginaAgenda() {
  const hoy = hoyIso()
  const [parametros, setParametros] = useSearchParams()
  const medicos = useMedicos()
  const agendar = useAgendarCita()

  /** Especialidad elegida a mano; null = se toma la del médico que se está mostrando. */
  const [especialidadManual, setEspecialidadManual] = useState<string | null>(null)
  const [medicoElegido, setMedicoElegido] = useState<number | null>(null)
  /** Paciente para el que la recepción ya eligió médico o especialidad a mano (deja de proponerse el seguimiento). */
  const [eleccionPacienteId, setEleccionPacienteId] = useState<number | null>(null)
  const [fecha, setFecha] = useState(hoy)
  /** Mientras la recepción no elija el día a mano, la agenda puede saltar sola al día siguiente. */
  const [fechaAutomatica, setFechaAutomatica] = useState(true)

  const idDesdeUrl = Number(parametros.get('paciente')) || null
  const [pacienteElegido, setPacienteElegido] = useState<PacienteResumen | null>(null)
  const desdeUrl = usePaciente(pacienteElegido ? null : idDesdeUrl)
  const paciente = pacienteElegido ?? desdeUrl.data ?? null
  const proximasDelPaciente = useProximasCitas(paciente?.id ?? null)

  const [hora, setHora] = useState('')
  const [tipo, setTipo] = useState<TipoCita | ''>('')
  const [motivo, setMotivo] = useState('')
  // El motivo de consulta se autocompleta con el catálogo CIE-10 (revisión del 03/12); sigue siendo texto libre.
  const [motivoBuscado, setMotivoBuscado] = useState('')
  useEffect(() => {
    const espera = setTimeout(() => setMotivoBuscado(motivo.trim().length >= 3 ? motivo.trim() : ''), 300)
    return () => clearTimeout(espera)
  }, [motivo])
  const sugerenciasMotivo = useBuscarCie('CIE10', motivoBuscado)
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [conflicto, setConflicto] = useState<Conflicto | null>(null)
  const [confirmacion, setConfirmacion] = useState<string | null>(null)
  /** Candado de doble envío: aunque el botón se deshabilita al estar pendiente, Enter puede reenviar el formulario. */
  const enviando = useRef(false)

  const lista = medicos.data ?? []
  // Las subsecuentes son normalmente con el médico de seguimiento: se propone, pero el menú superior lo puede cambiar.
  const medicoDeSeguimiento = paciente?.medicoSeguimientoId
    ? lista.find((m) => m.id === paciente.medicoSeguimientoId)
    : undefined
  const proponeSeguimiento = !!paciente && !!medicoDeSeguimiento && eleccionPacienteId !== paciente.id
  const medicoElegidoEfectivo = proponeSeguimiento ? (medicoDeSeguimiento?.id ?? null) : medicoElegido
  const medicoBase =
    lista.find((m) => m.id === medicoElegidoEfectivo) ??
    (medicoElegidoEfectivo === null ? lista[0] : undefined)
  const especialidadEfectiva = proponeSeguimiento
    ? (medicoDeSeguimiento?.especialidad ?? TODAS)
    : (especialidadManual ?? medicoBase?.especialidad ?? TODAS)
  const especialidades = [...new Set(lista.map((m) => m.especialidad).filter((e): e is string => !!e))]
  const filtrados = especialidadEfectiva === TODAS ? lista : lista.filter((m) => m.especialidad === especialidadEfectiva)
  const todos = medicoElegidoEfectivo === TODOS_MEDICOS
  const [deTodos, setDeTodos] = useState<HorarioDeMedico | null>(null)
  const medico = todos
    ? (deTodos?.medico ?? null)
    : (filtrados.find((m) => m.id === medicoElegidoEfectivo) ?? filtrados[0] ?? null)

  // La duración de los horarios sale del tipo de cita (reunión del 04/12): el elegido o, en «Automático», el que le
  // toca al paciente (subsecuente si ya tiene médico de seguimiento); sin paciente, primera vez.
  // Se pide siempre con el médico elegido: además de «Automático», dice si «Primera vez» todavía aplica (la primera vez
  // cuenta por especialidad; revisión de Angie del 10/12).
  const automatico = useTipoAutomatico(paciente ? paciente.id : null, medico && !todos ? medico.id : null)
  /** Ya fue atendido en la especialidad del médico: solo subsecuente. */
  const soloSubsecuente = automatico.data === 'SUBSECUENTE' && !!medico && !todos
  const tipoElegido: TipoCita | '' = soloSubsecuente && tipo === 'PRIMERA_VEZ' ? '' : tipo
  const tipoEfectivo: TipoCita = tipoElegido || automatico.data || 'PRIMERA_VEZ'
  const agenda = useAgenda(todos ? null : (medico?.id ?? null), fecha, tipoEfectivo)
  const agendas = useAgendas(todos ? filtrados.map((m) => m.id) : [], fecha, tipoEfectivo)
  const horarios = agenda.data?.horarios ?? []
  const horaActual = horaActualSiEsHoy(fecha, hoy)
  /** Cita programada que aún no ocurre: impide agendar otra del mismo paciente (revisión de Angie del 10/12). */
  const horaAhora = horaActualSiEsHoy(hoy, hoy) ?? '23:59'
  const citaProxima = (proximasDelPaciente.data ?? []).find(
    (c) => c.fecha > hoy || (c.fecha === hoy && c.hora > horaAhora),
  )
  const textoCitaProxima = citaProxima
    ? `Este paciente ya tiene una cita programada ${citaProxima.fecha === hoy ? 'hoy' : `el ${formatearFecha(citaProxima.fecha)}`} a las ${citaProxima.hora}. Cancélala o reprograma antes de agendar otra.`
    : null
  const diaPasado = fecha < hoy
  /** Lo de hoy es una ficha; lo futuro, una cita (reunión con el cliente del 04/12). */
  const esFicha = fecha === hoy
  const palabra = esFicha ? 'ficha' : 'cita'
  const elegibles = diaPasado ? [] : horarios.filter((e) => horaActual === null || e.hora > horaActual)
  // Para el selector de hora: solo los libres (maya-main marca los ocupados con su estado y sin la cita).
  const libresDelDia = elegibles.filter((e) => !e.cita && e.estado !== 'OCUPADO')
  const hoyTerminado = agenda.isSuccess && horaActual !== null && elegibles.length === 0
  const libresTodos: HorarioDeMedico[] = todos
    ? filtrados
        .flatMap((m, i) =>
          (agendas[i]?.data?.horarios ?? [])
            .filter((e) => !diaPasado && !e.cita && e.estado !== 'OCUPADO' && (horaActual === null || e.hora > horaActual))
            .map((e) => ({ hora: e.hora, medico: m })),
        )
        .sort((a, b) => a.hora.localeCompare(b.hora) || a.medico.nombre.localeCompare(b.medico.nombre))
    : []

  // Si al abrir la agenda la de hoy ya terminó, se muestra el día siguiente (ajuste durante el render, sin efecto).
  if (fechaAutomatica && hoyTerminado) {
    setFecha(diaSiguiente(hoy))
  }

  const cambiarFecha = (nueva: string) => {
    setFecha(nueva)
    setFechaAutomatica(false)
    setConflicto(null)
    setDeTodos(null)
    if (todos) setHora('')
  }

  const elegirDeTodos = (h: HorarioDeMedico) => {
    setDeTodos(h)
    setHora(h.hora)
    setConflicto(null)
    setErrores((e) => sinCampo(e, 'hora'))
  }

  const elegirHora = (h: string) => {
    setHora(h)
    if (deTodos) setDeTodos({ ...deTodos, hora: h })
    setConflicto(null)
    setErrores((e) => sinCampo(e, 'hora'))
  }

  const cambiarPaciente = () => {
    setPacienteElegido(null)
    setMedicoElegido(null)
    setEspecialidadManual(null)
    setEleccionPacienteId(null)
    setParametros({}, { replace: true })
  }

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    setConfirmacion(null)
    setConflicto(null)
    const faltantes: Record<string, string> = {}
    if (!paciente) faltantes.pacienteId = 'Elige un paciente'
    if (!hora) faltantes.hora = todos ? 'Elige un horario libre de algún médico' : 'Elige el horario'
    if (!motivo.trim()) faltantes.motivo = 'Escribe el motivo'
    setErrores(faltantes)
    if (!paciente || !medico || Object.keys(faltantes).length > 0) return

    // Ya hay una cita programada: primero se cancela o se reprograma.
    if (citaProxima) {
      setErrores({ general: textoCitaProxima ?? 'El paciente ya tiene una cita programada.' })
      return
    }

    // Evita dos altas de la misma cita por un doble clic/Enter rápido.
    if (enviando.current) return
    enviando.current = true
    agendar.mutate(
      { pacienteId: paciente.id, medicoId: medico.id, fecha, hora, motivo: motivo.trim(), tipo: tipoElegido || null },
      {
        onSuccess: (cita) => {
          const dia = cita.fecha === hoy ? '' : ` del ${formatearFecha(cita.fecha)}`
          const nombre = cita.fecha === hoy ? 'Ficha agendada para hoy' : 'Cita agendada'
          const confirma = quienConfirmaLlegada(medico)
          setConfirmacion(`${nombre}: ${cita.paciente} a las ${cita.hora}${dia} con ${medico.nombre}.${confirma ? ` ${confirma}` : ''}`)
          setHora('')
          setMotivo('')
          setTipo('')
          setDeTodos(null)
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
        onSettled: () => {
          enviando.current = false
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
              value={todos ? TODOS_MEDICOS : (medico?.id ?? '')}
              onChange={(e) => {
                const id = Number(e.target.value)
                setMedicoElegido(id)
                setEleccionPacienteId(paciente?.id ?? null)
                setConflicto(null)
                setDeTodos(null)
                setHora('')
                const elegido = lista.find((m) => m.id === id)
                setEspecialidadManual(id === TODOS_MEDICOS ? TODAS : (elegido?.especialidad ?? null))
              }}
            >
              <option value={TODOS_MEDICOS}>Todos (sin médico familiar asignado)</option>
              {filtrados.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="especialidad" etiqueta="Especialidad / Área">
            <select
              id="especialidad"
              value={especialidadEfectiva}
              onChange={(e) => {
                setEspecialidadManual(e.target.value)
                setEleccionPacienteId(paciente?.id ?? null)
              }}
            >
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
          <p className="agenda__duracion">
            Horarios para {palabra} de <strong>{TIPOS_CITA[tipoEfectivo].toLowerCase()}</strong>:{' '}
            {agenda.data?.duracionMinutos ? `${agenda.data.duracionMinutos} min` : DURACION_TIPO[tipoEfectivo]} cada una
            {tipoElegido === '' && ' (automático según el paciente)'}.
          </p>
          {agenda.isPending && medico && !todos && <p className="cargando">Cargando agenda…</p>}
          {filtrados.length === 0 && medicos.isSuccess && <p>No hay médicos con esa especialidad.</p>}
          {todos && agendas.some((a) => a.isPending) && <p className="cargando">Cargando agendas…</p>}
          {todos && filtrados.length > 0 && agendas.every((a) => a.isSuccess) && (
            <ListaTodos libres={libresTodos} elegido={deTodos} alElegir={elegirDeTodos} />
          )}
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
          {agenda.isSuccess && (
            <ListaHorarios horarios={horarios} horaActual={horaActual} diaPasado={diaPasado} alElegir={elegirHora} />
          )}
        </section>

        <form className="tarjeta agenda__nueva" onSubmit={enviar} noValidate>
          <h2>{esFicha ? 'Nueva ficha (hoy)' : 'Nueva cita'}</h2>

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
                  setMedicoElegido(null)
                  setEspecialidadManual(null)
                  setEleccionPacienteId(null)
                  setErrores((e) => sinCampo(e, 'pacienteId'))
                }}
              />
            )}
            {errores.pacienteId && <p className="campo__error">{errores.pacienteId}</p>}
          </div>

          {paciente && <ProximasCitas pacienteId={paciente.id} hoy={hoy} medicos={lista} />}

          <Campo id="hora" etiqueta="Horario" error={errores.hora ?? errores.fecha}>
            {todos ? (
              <select
                id="hora"
                value={deTodos ? `${deTodos.medico.id}|${deTodos.hora}` : ''}
                aria-invalid={!!errores.hora || !!conflicto}
                onChange={(e) => {
                  const elegido = libresTodos.find((l) => `${l.medico.id}|${l.hora}` === e.target.value)
                  if (elegido) elegirDeTodos(elegido)
                }}
              >
                <option value="">{libresTodos.length === 0 ? 'No quedan horarios este día' : 'Elige'}</option>
                {libresTodos.map((l) => (
                  <option key={`${l.medico.id}|${l.hora}`} value={`${l.medico.id}|${l.hora}`}>
                    {l.hora} · {l.medico.nombre}
                  </option>
                ))}
              </select>
            ) : (
            <select
              id="hora"
              value={hora}
              aria-invalid={!!errores.hora || !!conflicto}
              onChange={(e) => elegirHora(e.target.value)}
            >
              <option value="">{agenda.isSuccess && libresDelDia.length === 0 ? 'No quedan horarios este día' : 'Elige'}</option>
              {libresDelDia.map((e) => (
                <option key={e.hora} value={e.hora}>
                  {e.hora}
                </option>
              ))}
            </select>
            )}
          </Campo>

          {medico && quienConfirmaLlegada(medico) && (
            <p className="agenda__quien">{quienConfirmaLlegada(medico)}</p>
          )}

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
            <select
              id="tipo"
              value={tipoElegido}
              aria-describedby={soloSubsecuente ? 'tipo-ayuda' : undefined}
              onChange={(e) => {
                // Otro tipo cambia la duración y los horarios: se vuelve a elegir la hora.
                setTipo(e.target.value as TipoCita | '')
                setHora('')
                setDeTodos(null)
                setConflicto(null)
              }}
            >
              <option value="">Automático (según su historial)</option>
              {Object.entries(TIPOS_CITA).map(([valor, texto]) => (
                <option key={valor} value={valor} disabled={valor === 'PRIMERA_VEZ' && soloSubsecuente}>
                  {texto} ({DURACION_TIPO[valor as TipoCita]})
                </option>
              ))}
            </select>
            {soloSubsecuente && (
              <p id="tipo-ayuda" className="agenda__ayuda">
                Ya fue atendido en {medico?.especialidad ?? 'esta especialidad'}: la cita es subsecuente. La primera vez
                solo aplica con otra especialidad.
              </p>
            )}
          </Campo>

          <Campo id="motivo" etiqueta="Motivo" error={errores.motivo}>
            <input
              id="motivo"
              value={motivo}
              placeholder="Escribe o elige del catálogo CIE-10"
              aria-invalid={!!errores.motivo}
              list="motivos-cie"
              autoComplete="off"
              onChange={(e) => setMotivo(e.target.value)}
            />
            <datalist id="motivos-cie">
              {(sugerenciasMotivo.data ?? []).map((d) => (
                <option key={d.codigo} value={`${d.codigo} · ${d.descripcion}`} />
              ))}
            </datalist>
          </Campo>

          {errores.general && <p className="campo__error">{errores.general}</p>}
          {citaProxima && (
            <p className="campo__error" role="status">
              {textoCitaProxima}
            </p>
          )}
          {confirmacion && (
            <p className="agenda__confirmacion" role="status">
              {confirmacion}
            </p>
          )}

          <button
            type="submit"
            className="boton boton--primario agenda__agendar"
            disabled={agendar.isPending || !!citaProxima}
          >
            {agendar.isPending ? 'Agendando…' : `Agendar ${palabra}`}
          </button>
        </form>
      </div>
    </div>
  )
}
