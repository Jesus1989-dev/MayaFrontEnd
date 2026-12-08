import { useState } from 'react'
import { useNavigate } from 'react-router'
import { DURACION_TIPO, diaSiguiente, hoyIso, TIPOS_CITA, useAgenda, useMedicos, type TipoCita } from '../agenda/api'
import { formatearFecha } from '../pacientes/curp'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { BarraBusqueda } from '../shared/formulario/BarraBusqueda'
import { normalizarBusqueda } from '../shared/texto'
import { useAccionCita, useCitasDeHoy, useReprogramarCita, type CitaDelDia } from './api'
import { InsigniaCita } from './InsigniaCita'
import { useArea } from './area'
import './enfermeria.css'

function FormularioReprogramar({
  cita,
  alTerminar,
  alCancelar,
}: {
  cita: CitaDelDia
  alTerminar: (mensaje: string) => void
  alCancelar: () => void
}) {
  const hoy = hoyIso()
  const [fecha, setFecha] = useState(diaSiguiente(hoy))
  const [hora, setHora] = useState('')
  // Al reprogramar se pregunta si es primera vez o subsecuente (reunión del 04/12): define la duración y los horarios.
  const [tipo, setTipo] = useState<TipoCita>(cita.tipo)
  const agenda = useAgenda(cita.medicoId, fecha, tipo)
  const reprogramar = useReprogramarCita()
  // Por estado: con maya-main un espacio ocupado no trae la cita (no dice de quién es).
  const libres = (agenda.data?.horarios ?? []).filter((e) => e.estado === 'DISPONIBLE')

  const confirmar = () =>
    reprogramar.mutate(
      { id: cita.id, fecha, hora, tipo },
      {
        onSuccess: (nueva) => {
          const dia = nueva.fecha === diaSiguiente(hoy) ? 'mañana' : `el ${formatearFecha(nueva.fecha)}`
          alTerminar(`${cita.paciente} quedó reprogramado(a) para ${dia} a las ${nueva.hora} con ${cita.medico}.`)
        },
      },
    )

  return (
    <fieldset className="reprogramar" aria-label={`Reprogramar a ${cita.paciente}`}>
      <div className="campo">
        <label htmlFor={`tipo-${cita.id}`}>¿Primera vez o subsecuente?</label>
        <select
          id={`tipo-${cita.id}`}
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value as TipoCita)
            setHora('')
          }}
        >
          {(Object.keys(TIPOS_CITA) as TipoCita[]).map((t) => (
            <option key={t} value={t}>
              {TIPOS_CITA[t]} ({DURACION_TIPO[t]})
            </option>
          ))}
        </select>
      </div>
      <div className="campo">
        <label htmlFor={`dia-${cita.id}`}>Nuevo día</label>
        <input id={`dia-${cita.id}`} type="date" min={hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </div>
      <div className="campo">
        <label htmlFor={`hora-${cita.id}`}>Nuevo horario</label>
        <select id={`hora-${cita.id}`} value={hora} onChange={(e) => setHora(e.target.value)}>
          <option value="">{agenda.isSuccess && libres.length === 0 ? 'Sin horarios libres' : 'Elige'}</option>
          {libres.map((e) => (
            <option key={e.hora} value={e.hora}>
              {e.hora}
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        className="boton boton--primario"
        disabled={!hora || reprogramar.isPending}
        onClick={confirmar}
      >
        Confirmar
      </button>
      <button type="button" className="boton boton--secundario" onClick={alCancelar}>
        Cancelar
      </button>
      {reprogramar.error && <p className="campo__error">{reprogramar.error.message}</p>}
    </fieldset>
  )
}

/** Enfermería · Mis citas de hoy: confirmar llegada al consultorio (pantalla 04). */
export function PaginaCitasHoy() {
  const navigate = useNavigate()
  const citas = useCitasDeHoy()
  const area = useArea()
  const accion = useAccionCita()
  const [filtro, setFiltro] = useState('')
  const [reprogramando, setReprogramando] = useState<number | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  // maya-main dice qué médicos atiende la cuenta: sin ninguno, aquí nunca salen citas (revisión del 07/12).
  const medicos = useMedicos()
  const atendidos = (medicos.data ?? []).filter((m) => m.loAtiendes)
  const sabeConsultorio = medicos.data?.some((m) => m.confirmanLlegada !== undefined) ?? false

  if (citas.isError) {
    return <EstadoError codigo={citas.error instanceof ApiError ? citas.error.codigo : 'ERROR_INTERNO'} />
  }

  const todas = citas.data ?? []
  const pendientes = todas.filter((c) => c.estado === 'PROGRAMADA').length
  const buscado = normalizarBusqueda(filtro)
  const visibles = todas.filter(
    (c) =>
      buscado === '' ||
      normalizarBusqueda(`${c.paciente} ${c.curp} ${c.numeroExpediente}`).includes(buscado),
  )

  const ejecutar = (id: number, tipo: 'llegada' | 'no-show') => {
    setMensaje(null)
    accion.mutate({ id, accion: tipo })
  }

  return (
    <div className="enfermeria">
      <header className="enfermeria__cabecera">
        <div className="encabezado">
          <p className="encabezado__ruta">{area.citas}</p>
          <h1>Confirmar llegada del paciente</h1>
        </div>
        <div className="enfermeria__buscar">
          <BarraBusqueda
            etiqueta="Buscar por CURP, nombre o expediente"
            placeholder="Ej. ROMA900315 o Ana Rodríguez"
            alBuscar={setFiltro}
          />
        </div>
      </header>

      {sabeConsultorio && atendidos.length === 0 && (
        <p className="aviso-error" role="alert">
          Tu cuenta no tiene consultorio asignado: no atiende a ningún médico, por eso aquí no aparecen citas. Pide al
          administrador que te asigne los médicos que atiendes.
        </p>
      )}
      {sabeConsultorio && atendidos.length > 0 && (
        <p className="enfermeria__consultorio">
          Consultorio de: <strong>{atendidos.map((m) => m.nombre).join(', ')}</strong>. Las citas de otros médicos las
          confirma su propio consultorio.
        </p>
      )}
      {accion.error && (
        <p className="aviso-error" role="alert">
          {accion.error.message}
        </p>
      )}
      {mensaje && (
        <p className="aviso-exito" role="status">
          {mensaje}
        </p>
      )}

      <section className="tarjeta tarjeta--tabla">
        <h2 className="tarjeta__titulo">Fichas de hoy · {pendientes} pendientes de llegada</h2>
        {citas.isPending && <p className="cargando">Cargando…</p>}
        {citas.isSuccess && todas.length === 0 && (
          <p className="tarjeta__vacio">
            No hay citas para hoy de los médicos que atiendes. Aquí salen las citas del día de los médicos asignados a tu
            consultorio; si no tienes ninguno asignado, pídelo al administrador.
          </p>
        )}
        {todas.length > 0 && visibles.length === 0 && (
          <p className="tarjeta__vacio">Ninguna cita de hoy coincide con «{filtro}».</p>
        )}
        {visibles.length > 0 && (
          <table className="tabla tabla--plana">
            <thead>
              <tr>
                <th>Hora</th>
                <th>Paciente</th>
                <th>Médico</th>
                <th>Motivo</th>
                <th>Estado</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {visibles.map((c) => (
                <FilaCita
                  key={c.id}
                  cita={c}
                  ocupado={accion.isPending}
                  reprogramando={reprogramando === c.id}
                  alAccion={ejecutar}
                  alTomarSignos={() => navigate(`/enfermeria/somatometria?cita=${c.id}`)}
                  alReprogramar={() => {
                    setMensaje(null)
                    setReprogramando(c.id)
                  }}
                  alTerminarReprogramacion={(texto) => {
                    setReprogramando(null)
                    setMensaje(texto)
                  }}
                  alCancelarReprogramacion={() => setReprogramando(null)}
                />
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}

function FilaCita({
  cita: c,
  ocupado,
  reprogramando,
  alAccion,
  alTomarSignos,
  alReprogramar,
  alTerminarReprogramacion,
  alCancelarReprogramacion,
}: {
  cita: CitaDelDia
  ocupado: boolean
  reprogramando: boolean
  alAccion: (id: number, tipo: 'llegada' | 'no-show') => void
  alTomarSignos: () => void
  alReprogramar: () => void
  alTerminarReprogramacion: (mensaje: string) => void
  alCancelarReprogramacion: () => void
}) {
  return (
    <>
      <tr>
        <td>{c.hora}</td>
        <td>
          <span className="tabla__principal">{c.paciente}</span>
          <span className="tabla__secundario">Exp. {c.numeroExpediente}</span>
        </td>
        <td>{c.medico}</td>
        <td>{c.motivo}</td>
        <td>
          <InsigniaCita estado={c.estado} />
        </td>
        <td className="tabla__acciones">
          {c.estado === 'PROGRAMADA' && (
            <>
              <button type="button" className="boton boton--primario" disabled={ocupado} onClick={() => alAccion(c.id, 'llegada')}>
                Confirmar llegada
              </button>
              <button type="button" className="enlace" disabled={ocupado} onClick={() => alAccion(c.id, 'no-show')}>
                No se presentó
              </button>
            </>
          )}
          {c.estado === 'LLEGO' && (
            <button type="button" className="boton boton--secundario" onClick={alTomarSignos}>
              Tomar somatometría
            </button>
          )}
          {c.estado === 'NO_SE_PRESENTO' && !reprogramando && (
            <button type="button" className="enlace" onClick={alReprogramar}>
              Reprogramar
            </button>
          )}
        </td>
      </tr>
      {reprogramando && (
        <tr>
          <td colSpan={6}>
            <FormularioReprogramar cita={c} alTerminar={alTerminarReprogramacion} alCancelar={alCancelarReprogramacion} />
          </td>
        </tr>
      )}
    </>
  )
}
