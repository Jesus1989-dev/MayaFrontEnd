import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useSesion } from '../auth/sesion'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { estudioCorto, medicoCorto } from '../shared/texto'
import { Urgencia } from '../shared/urgencia/Urgencia'
import {
  useAvisarSinHorario,
  useHorarios,
  usePendientes,
  useProgramar,
  useSolicitudProgramar,
  type BloqueImagen,
  type BloqueLaboratorio,
  type Horario,
  type Programa,
  type ResultadoProgramacion,
  type VistaEstudio,
  type VistaSolicitudProgramar,
} from './api'
import { areas } from './areas'
import '../enfermeria/enfermeria.css'
import './programacion.css'

const RUTA = '/estudios/programar'

function fechaCorta(iso: string) {
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

function fechaHora(instante: string) {
  const f = new Date(instante)
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${f.getFullYear()} ${dos(f.getHours())}:${dos(f.getMinutes())}`
}

function InsigniaPrioridad({ urgente }: { urgente: boolean }) {
  return <span className={`insignia ${urgente ? 'insignia--peligro' : 'insignia--neutro'}`}>{urgente ? 'Urgente' : 'Normal'}</span>
}

/**
 * Encabezado según quién programa (pedidos del 06/12): «Laboratorio › Recepción» con «Laboratorio.» para la recepción de
 * laboratorio, y «Imagenología › Recepción» sin el área en el texto para la de imagenología (el cliente
 * prefiere ese nombre a «gabinete»).
 */
function useEncabezado() {
  const rol = useSesion().data?.rol
  if (rol === 'RECEPCION_LABORATORIO') return { ruta: 'Laboratorio › Recepción', area: 'Laboratorio. ' }
  if (rol === 'RECEPCION_GABINETE') return { ruta: 'Imagenología › Recepción', area: '' }
  return { ruta: 'Recepción', area: 'Laboratorio e imagenología. ' }
}

/** Recepción de laboratorio e imagen · Programar cita de estudios (mockup 05b). */
export function PaginaProgramarEstudios() {
  const [params] = useSearchParams()
  const id = Number(params.get('solicitud')) || null
  return id == null ? <ListaPendientes /> : <DetalleSolicitud id={id} />
}

function ListaPendientes() {
  const pendientes = usePendientes()
  const encabezado = useEncabezado()
  if (pendientes.isError) {
    return <EstadoError codigo={pendientes.error instanceof ApiError ? pendientes.error.codigo : 'ERROR_INTERNO'} />
  }
  const filas = pendientes.data ?? []
  return (
    <div className="enfermeria programacion">
      <header className="encabezado">
        <p className="encabezado__ruta">{encabezado.ruta} › Solicitudes pendientes</p>
        <h1>Programar cita de estudios</h1>
        <p className="encabezado__subtitulo">
          {encabezado.area}La solicitud la generó el médico; recepción asigna fecha, hora y sala.
        </p>
      </header>
      <section className="tarjeta tarjeta--tabla" aria-label="Solicitudes pendientes">
        <h2 className="tarjeta__titulo">Solicitudes pendientes · {filas.length} por programar</h2>
        {pendientes.isPending && <p className="tarjeta__vacio">Cargando…</p>}
        {pendientes.isSuccess && filas.length === 0 && (
          <p className="tarjeta__vacio">No hay solicitudes por programar.</p>
        )}
        {filas.length > 0 && (
          <table className="tabla tabla--plana">
            <thead>
              <tr>
                <th>Solicitud</th>
                <th>Paciente</th>
                <th>Estudios por programar</th>
                <th>Solicitó</th>
                <th>Prioridad</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {filas.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className="tabla__principal tabla__mono">{s.folio}</span>
                    <span className="tabla__secundario">{fechaHora(s.creadaEn)}</span>
                  </td>
                  <td>
                    <span className="tabla__principal">{s.paciente}</span>
                    <span className="tabla__secundario">Exp. {s.expediente}</span>
                  </td>
                  <td>{s.estudios.map(estudioCorto).join(', ')}</td>
                  <td>{medicoCorto(s.medico)}</td>
                  <td>
                    {s.prioridad === 'URGENTE' ? <Urgencia motivo={s.motivoUrgencia} /> : <InsigniaPrioridad urgente={false} />}
                    {s.noProcedio && <span className="tabla__secundario programacion__no-procedio">No procedió · reprogramar</span>}
                  </td>
                  <td className="tabla__acciones">
                    {/* Todos los botones iguales (revisión del 03/12: el primero morado confundía). */}
                    <Link to={`${RUTA}?solicitud=${s.id}`} className="boton boton--secundario">
                      Programar
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}

function DetalleSolicitud({ id }: { id: number }) {
  const solicitud = useSolicitudProgramar(id)
  if (solicitud.isError) {
    return <EstadoError codigo={solicitud.error instanceof ApiError ? solicitud.error.codigo : 'ERROR_INTERNO'} rutaBusqueda={RUTA} />
  }
  if (!solicitud.data) return <p className="cargando">Cargando…</p>
  // Al cambiar de solicitud se reinicia el formulario con sus propuestas. Al programar, la solicitud se vuelve a leer
  // (la tabla muestra "Programada") sin reiniciar el formulario, para que no se pierda la confirmación.
  return <FormularioProgramacion key={solicitud.data.id} s={solicitud.data} />
}

/** Título unificado del error en laboratorio e imagen (audio del 02/12; mockups 01 y 06 del módulo 3). */
const SIN_HORARIO = 'Estudio urgente sin horario disponible para el día solicitado'

interface EleccionLaboratorio {
  fecha: string
  lugar: string
  hora: string | null
  urgencias: boolean
}

interface EleccionImagen {
  fecha: string
  salaId: number | null
  hora: string | null
  urgencias: boolean
}

function FormularioProgramacion({ s }: { s: VistaSolicitudProgramar }) {
  const programar = useProgramar(s.id)
  const avisar = useAvisarSinHorario()
  const [lab, setLab] = useState<EleccionLaboratorio>(() => ({
    fecha: s.laboratorio?.sinHorarioHoy ? s.hoy : (s.laboratorio?.propuesta.fecha ?? s.hoy),
    lugar: s.laboratorio?.propuesta.lugar ?? s.laboratorio?.modulos[0] ?? '',
    hora: s.laboratorio?.sinHorarioHoy ? null : (s.laboratorio?.propuesta.hora ?? null),
    urgencias: false,
  }))
  const [labAvisado, setLabAvisado] = useState(false)
  const [imagen, setImagen] = useState<Record<number, EleccionImagen>>(() =>
    Object.fromEntries(
      s.imagen.map((b) => [
        b.ordenId,
        {
          fecha: b.sinHorarioHoy ? s.hoy : (b.propuesta?.fecha ?? s.hoy),
          salaId: b.propuesta?.salaId ?? b.salas.find((x) => x.disponible)?.id ?? null,
          hora: b.sinHorarioHoy ? null : (b.propuesta?.hora ?? null),
          urgencias: false,
        },
      ]),
    ),
  )
  const encabezado = useEncabezado()
  const [avisados, setAvisados] = useState<number[]>([])
  const [error, setError] = useState<string | null>(null)
  const [resultado, setResultado] = useState<ResultadoProgramacion | null>(null)

  const urgente = s.prioridad === 'URGENTE'
  const pendientes = s.laboratorio != null || s.imagen.length > 0

  const enviar = () => {
    setError(null)
    const programa: Programa = { laboratorio: null, imagen: [] }
    if (s.laboratorio && !labAvisado) {
      if (!lab.fecha || !lab.lugar || (!lab.hora && !lab.urgencias)) {
        setError('Elige fecha, módulo y horario para la toma de muestra de laboratorio, o avisa al médico que no hay horario.')
        return
      }
      programa.laboratorio = lab.urgencias
        ? { fecha: lab.fecha, lugar: lab.lugar, hora: null, urgencias: true }
        : { fecha: lab.fecha, lugar: lab.lugar, hora: lab.hora }
    }
    for (const b of s.imagen) {
      if (avisados.includes(b.ordenId)) continue
      const e = imagen[b.ordenId]
      if (!e.fecha || e.salaId == null || (!e.hora && !e.urgencias)) {
        setError(`Elige fecha, sala y horario para ${b.estudio}, o avisa al médico que no hay horario.`)
        return
      }
      programa.imagen.push({ ordenId: b.ordenId, fecha: e.fecha, salaId: e.salaId, hora: e.urgencias ? null : e.hora, urgencias: e.urgencias })
    }
    if (!programa.laboratorio && programa.imagen.length === 0) {
      setError('No hay estudios para programar: los que faltan esperan la indicación del médico.')
      return
    }
    programar.mutate(programa, {
      onSuccess: (r) => setResultado(r),
      onError: (e) => setError(e.message),
    })
  }

  return (
    <div className="enfermeria programacion">
      <header className="encabezado">
        <p className="encabezado__ruta">
          {encabezado.ruta} › <Link to={RUTA}>Solicitudes pendientes</Link> › {s.folio}
        </p>
        <h1>Programar cita de estudios</h1>
        <p className="encabezado__subtitulo">
          {encabezado.area}La solicitud la generó el médico; recepción asigna fecha, hora y sala.
        </p>
      </header>

      <section className="tarjeta programacion__paciente" aria-label="Paciente">
        <div>
          <p className="programacion__nombre">
            {s.paciente.nombre}
            {s.paciente.edad !== null && ` · ${s.paciente.edad} años`}
          </p>
          <p className="programacion__datos">
            Exp. {s.paciente.expediente} ·{' '}
            {s.paciente.curp && (
              <>
                <span className="dato">{s.paciente.curp}</span> ·{' '}
              </>
            )}
            Solicitó: {s.medico}
            {s.especialidad ? ` (${s.especialidad})` : ''} · {fechaHora(s.creadaEn)}
          </p>
          {s.motivoUrgencia && <p className="programacion__datos">Motivo de la urgencia: {s.motivoUrgencia}</p>}
        </div>
        {urgente && <span className="insignia insignia--peligro">Urgente</span>}
      </section>

      <section className="tarjeta tarjeta--tabla" aria-label="Estudios solicitados">
        <h2 className="tarjeta__titulo">Estudios solicitados</h2>
        <table className="tabla tabla--plana">
          <thead>
            <tr>
              <th>Estudio</th>
              <th>Área</th>
              <th>Prioridad</th>
              <th>Preparación</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {s.estudios.map((e) => (
              <FilaEstudio key={e.ordenId} e={e} />
            ))}
          </tbody>
        </table>
      </section>

      {s.laboratorio && (
        <BloqueLab
          b={s.laboratorio}
          hoy={s.hoy}
          valor={lab}
          alCambiar={(v) => {
            setError(null)
            setLab((x) => ({ ...x, ...v }))
          }}
          avisado={labAvisado}
          alAvisar={() => {
            const orden = s.laboratorio!.ordenes[0]
            avisar.mutate(
              { ordenId: orden, area: 'LABORATORIO' },
              { onSuccess: () => setLabAvisado(true), onError: (e) => setError(e.message) },
            )
          }}
          avisando={avisar.isPending}
          bloqueado={resultado != null}
        />
      )}

      {s.imagen.map((b) => (
        <BloqueImg
          key={b.ordenId}
          b={b}
          hoy={s.hoy}
          valor={imagen[b.ordenId]}
          alCambiar={(v) => {
            setError(null)
            setImagen((x) => ({ ...x, [b.ordenId]: { ...x[b.ordenId], ...v } }))
          }}
          avisado={avisados.includes(b.ordenId)}
          alAvisar={() =>
            avisar.mutate({ ordenId: b.ordenId, area: 'IMAGEN' }, {
              onSuccess: () => setAvisados((x) => [...x, b.ordenId]),
              onError: (e) => setError(e.message),
            })
          }
          avisando={avisar.isPending}
          bloqueado={resultado != null}
        />
      ))}

      {!pendientes && !resultado && (
        <p className="aviso-exito" role="status">
          Todos los estudios de esta solicitud ya están programados.
        </p>
      )}

      {(error || resultado) && (
        <div className="programacion__estados">
          {error && (
            <div className="programacion__estado programacion__estado--error" role="alert">
              <p className="programacion__estado-titulo">No se pudo programar</p>
              <p>{error}</p>
            </div>
          )}
          {resultado && (
            <div className="programacion__estado programacion__estado--exito" role="status">
              <p className="programacion__estado-titulo">Citas programadas</p>
              <p>
                Se envió confirmación y recordatorio al paciente
                {resultado.pacienteConCorreo ? ' (correo y portal)' : ' (portal; el expediente no tiene correo)'}; aparecen en
                la agenda de {areas(resultado)}.
              </p>
              <ul>
                {resultado.programados.map((p) => (
                  <li key={p.ordenId}>
                    {estudioCorto(p.estudio)}: {fechaCorta(p.fecha)} · {p.hora ?? 'turno de urgencias'}
                    {p.lugar ? ` · ${p.lugar}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <footer className="tarjeta programacion__pie">
        <p>Al programar, el estado de la solicitud pasa a "Programada" y queda en la bitácora.</p>
        <div className="programacion__acciones">
          <Link to={RUTA} className="boton boton--secundario">
            {resultado ? 'Volver a pendientes' : 'Cancelar'}
          </Link>
          {pendientes && !resultado && (
            <button type="button" className="boton boton--primario" disabled={programar.isPending} onClick={enviar}>
              {programar.isPending ? 'Programando…' : 'Programar y enviar recordatorio'}
            </button>
          )}
        </div>
      </footer>
    </div>
  )
}

function FilaEstudio({ e }: { e: VistaEstudio }) {
  const tono =
    e.estado === 'POR_PROGRAMAR' ? 'programacion__estado-texto--aviso' : e.estadoEtiqueta === 'Programada' ? 'programacion__estado-texto--exito' : ''
  return (
    <tr>
      <td>
        <span className="tabla__principal">{e.estudio}</span>
        <span className="tabla__secundario tabla__mono">{e.folio}</span>
      </td>
      <td>{e.area}</td>
      <td>
        <InsigniaPrioridad urgente={e.prioridad === 'URGENTE'} />
      </td>
      <td>{e.preparacion}</td>
      <td>
        <span className={`programacion__estado-texto ${tono}`}>{e.estadoEtiqueta}</span>
        {e.noProcede && (
          <span className="tabla__secundario programacion__no-procedio">
            No procedió el {fechaHora(e.noProcede.registradoEn).split(' ')[0]} · {e.noProcede.causa}: {e.noProcede.motivo}
            {e.noProcede.fechaEstimada ? ` · Tiempo estimado: ${fechaCorta(e.noProcede.fechaEstimada)}` : ''}
          </span>
        )}
        {e.fecha && e.estado !== 'POR_PROGRAMAR' && e.hora && (
          <span className="tabla__secundario">
            {fechaCorta(e.fecha)} · {e.hora}
            {e.lugar ? ` · ${e.lugar}` : ''}
          </span>
        )}
      </td>
    </tr>
  )
}

function CampoFecha({ id, valor, hoy, alCambiar, deshabilitado }: { id: string; valor: string; hoy: string; alCambiar: (v: string) => void; deshabilitado: boolean }) {
  return (
    <label className="campo" htmlFor={id}>
      <span>Fecha *{valor === hoy ? ' · Hoy' : ''}</span>
      <input id={id} type="date" min={hoy} value={valor} disabled={deshabilitado} onChange={(e) => alCambiar(e.target.value)} />
    </label>
  )
}

function Horarios({
  horarios,
  cargando,
  elegido,
  alElegir,
  deshabilitado,
}: {
  horarios: Horario[] | undefined
  cargando: boolean
  elegido: string | null
  alElegir: (h: string) => void
  deshabilitado: boolean
}) {
  // Los horarios que ya pasaron hoy no se muestran; los ocupados sí, deshabilitados, como en el mockup.
  const visibles = (horarios ?? []).filter((h) => !h.pasado)
  return (
    <fieldset className="programacion__horarios">
      <legend>Horarios disponibles</legend>
      {cargando && <p className="tarjeta__vacio">Cargando horarios…</p>}
      {!cargando && visibles.length === 0 && <p className="tarjeta__vacio">No quedan horarios este día.</p>}
      <div className="programacion__chips">
        {visibles.map((h) => (
          <button
            key={h.hora}
            type="button"
            className={`horario${elegido === h.hora ? ' horario--elegido' : ''}`}
            aria-pressed={elegido === h.hora}
            disabled={h.ocupado || deshabilitado}
            onClick={() => alElegir(h.hora)}
          >
            {h.hora}
            {h.ocupado ? ' · ocupado' : ''}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Indicaciones({ texto }: { texto: string }) {
  return (
    <div className="programacion__indicaciones">
      <p className="programacion__indicaciones-titulo">Indicaciones al paciente</p>
      <p>{texto} Se envían por correo y al portal.</p>
    </div>
  )
}

function BloqueLab({
  b,
  hoy,
  valor,
  alCambiar,
  avisado,
  alAvisar,
  avisando,
  bloqueado,
}: {
  b: BloqueLaboratorio
  hoy: string
  valor: EleccionLaboratorio
  alCambiar: (v: Partial<EleccionLaboratorio>) => void
  avisado: boolean
  alAvisar: () => void
  avisando: boolean
  bloqueado: boolean
}) {
  const horarios = useHorarios('LABORATORIO', valor.fecha, { lugar: valor.lugar })
  const libresHoy = (horarios.data?.horarios ?? []).some((h) => !h.ocupado && !h.pasado)
  const sinHorario = b.urgente && valor.fecha === hoy && horarios.isSuccess && !libresHoy
  const notas = [
    b.hayUrgenteSinCita ? 'La biometría es urgente: si el paciente llega hoy, se toma sin cita.' : null,
    b.ayunoHoras ? `Requiere ayuno de ${b.ayunoHoras} h.` : null,
  ].filter(Boolean)
  return (
    <section className="tarjeta programacion__bloque" aria-label="Laboratorio">
      <div className="programacion__bloque-titulo">
        <h2>Laboratorio · {b.estudios.map(estudioCorto).join(', ')}</h2>
        {b.urgente && <span className="insignia insignia--peligro">Urgente</span>}
      </div>
      <div className="programacion__campos">
        <CampoFecha
          id="lab-fecha"
          valor={valor.fecha}
          hoy={hoy}
          deshabilitado={bloqueado || avisado}
          alCambiar={(fecha) => alCambiar({ fecha, hora: null, urgencias: false })}
        />
        <label className="campo">
          <span>Toma de muestra *</span>
          <select value={valor.lugar} disabled={bloqueado || avisado} onChange={(e) => alCambiar({ lugar: e.target.value, hora: null })}>
            {b.modulos.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
      </div>
      {valor.urgencias ? (
        <p className="programacion__nota">
          Turno de urgencias de laboratorio hoy en {valor.lugar}: el paciente pasa en cuanto llegue, sin horario.{' '}
          <button type="button" className="enlace" disabled={bloqueado} onClick={() => alCambiar({ urgencias: false })}>
            Elegir un horario
          </button>
        </p>
      ) : (
        <Horarios
          horarios={horarios.data?.horarios}
          cargando={horarios.isPending}
          elegido={valor.hora}
          alElegir={(hora) => alCambiar({ hora })}
          deshabilitado={bloqueado || avisado}
        />
      )}
      <div className="programacion__agrupa" role="note">
        <p className="programacion__agrupa-titulo">Se agrupan en una sola toma</p>
        {notas.length > 0 && <p>{notas.join(' ')}</p>}
      </div>
      <Indicaciones texto={b.indicaciones} />
      {sinHorario && !valor.urgencias && !bloqueado && (
        <div className="programacion__estado programacion__estado--error" role="alert">
          <p className="programacion__estado-titulo">{SIN_HORARIO}</p>
          {avisado ? (
            <p>Se avisó al médico que lo pidió; el laboratorio queda por programar hasta su indicación.</p>
          ) : (
            <>
              <p>No hay horarios de laboratorio hoy. Avisa al médico o asigna el turno de urgencias.</p>
              <div className="programacion__estado-acciones">
                <button type="button" className="boton boton--secundario" disabled={avisando} onClick={alAvisar}>
                  Avisar al médico
                </button>
                <button type="button" className="boton boton--secundario" onClick={() => alCambiar({ urgencias: true, hora: null })}>
                  Turno de urgencias
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}

function BloqueImg({
  b,
  hoy,
  valor,
  alCambiar,
  avisado,
  alAvisar,
  avisando,
  bloqueado,
}: {
  b: BloqueImagen
  hoy: string
  valor: EleccionImagen
  alCambiar: (v: Partial<EleccionImagen>) => void
  avisado: boolean
  alAvisar: () => void
  avisando: boolean
  bloqueado: boolean
}) {
  const horarios = useHorarios('IMAGEN', valor.fecha, { sala: valor.salaId, orden: b.ordenId })
  const urgente = b.prioridad === 'URGENTE'
  const libresHoy = (horarios.data?.horarios ?? []).some((h) => !h.ocupado && !h.pasado)
  const sinHorario = urgente && valor.fecha === hoy && horarios.isSuccess && !libresHoy
  const modalidad = (b.modalidad ?? 'imagen').toLowerCase()
  return (
    <section className="tarjeta programacion__bloque" aria-label={`Imagenología · ${b.estudio}`}>
      <div className="programacion__bloque-titulo">
        <h2>Imagenología · {b.estudio}</h2>
        {urgente && <span className="insignia insignia--peligro">Urgente</span>}
      </div>
      <div className="programacion__campos">
        <CampoFecha
          id={`img-fecha-${b.ordenId}`}
          valor={valor.fecha}
          hoy={hoy}
          deshabilitado={bloqueado || avisado}
          alCambiar={(fecha) => alCambiar({ fecha, hora: null, urgencias: false })}
        />
        <label className="campo">
          <span>Sala / equipo *</span>
          <select
            value={valor.salaId ?? ''}
            disabled={bloqueado || avisado}
            onChange={(e) => alCambiar({ salaId: Number(e.target.value), hora: null })}
          >
            {b.salas.map((x) => (
              <option key={x.id} value={x.id} disabled={!x.disponible}>
                {x.clave} · {x.equipo}
                {x.disponible ? '' : ' (fuera de servicio)'}
              </option>
            ))}
          </select>
        </label>
      </div>
      {valor.urgencias ? (
        <p className="programacion__nota">
          Turno de urgencias de imagen hoy en la sala elegida: el paciente pasa en cuanto se libere el equipo.{' '}
          <button type="button" className="enlace" disabled={bloqueado} onClick={() => alCambiar({ urgencias: false })}>
            Elegir un horario
          </button>
        </p>
      ) : (
        <Horarios
          horarios={horarios.data?.horarios}
          cargando={horarios.isPending && valor.salaId != null}
          elegido={valor.hora}
          alElegir={(hora) => alCambiar({ hora })}
          deshabilitado={bloqueado || avisado}
        />
      )}
      {b.indicaciones && <Indicaciones texto={b.indicaciones} />}
      {sinHorario && !valor.urgencias && !bloqueado && (
        <div className="programacion__estado programacion__estado--error" role="alert">
          <p className="programacion__estado-titulo">{SIN_HORARIO}</p>
          {avisado ? (
            <p>Se avisó al médico que lo pidió; el estudio queda por programar hasta su indicación.</p>
          ) : (
            <>
              <p>No hay horarios de {modalidad} hoy. Avisa al médico o asigna el turno de urgencias de imagen.</p>
              <div className="programacion__estado-acciones">
                <button type="button" className="boton boton--secundario" disabled={avisando} onClick={alAvisar}>
                  Avisar al médico
                </button>
                <button type="button" className="boton boton--secundario" onClick={() => alCambiar({ urgencias: true, hora: null })}>
                  Turno de urgencias
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}
