import { useState } from 'react'
import { Insignia } from '../laboratorio/Insignia'
import { ESTADOS_ORDEN } from '../laboratorio/api'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { estudioCorto } from '../shared/texto'
import { Urgencia } from '../shared/urgencia/Urgencia'
import { useAgendaEstudios } from './api'
import '../enfermeria/enfermeria.css'
import './programacion.css'

/** Fecha local aaaa-mm-dd, n días después de {@code base}. */
function sumarDias(base: string, n: number) {
  const [a, m, d] = base.split('-').map(Number)
  const f = new Date(a, m - 1, d + n)
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
}

function fechaLarga(iso: string) {
  const [a, m, d] = iso.split('-').map(Number)
  const texto = new Date(a, m - 1, d).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/**
 * Recepción de laboratorio o de gabinete · Agenda de estudios (mockups 01 y 06 del módulo 3; audio del 02/12: lo
 * programado "aparece en la agenda de laboratorio y una sola agenda de gabinete"). Lo programado de su área por día.
 */
export function PaginaAgendaEstudios() {
  const [fecha, setFecha] = useState('')
  const agenda = useAgendaEstudios(fecha)

  if (agenda.isError) {
    return <EstadoError codigo={agenda.error instanceof ApiError ? agenda.error.codigo : 'ERROR_INTERNO'} />
  }
  const dia = agenda.data?.fecha ?? fecha
  const laboratorio = agenda.data?.area === 'LABORATORIO'
  const filas = agenda.data?.filas ?? []

  return (
    <div className="enfermeria programacion">
      <header className="encabezado">
        <p className="encabezado__ruta">Recepción</p>
        <h1>Agenda de estudios</h1>
        <p className="encabezado__subtitulo">
          {agenda.data ? (laboratorio ? 'Agenda de laboratorio' : 'Agenda de imagen') : 'Agenda'}: lo programado por día, con su
          horario y {laboratorio ? 'módulo de toma' : 'sala'}.
        </p>
      </header>

      <div className="agenda-estudios__dia">
        <button type="button" className="boton boton--secundario" disabled={!dia} onClick={() => setFecha(sumarDias(dia, -1))}>
          ← Día anterior
        </button>
        <label className="campo agenda-estudios__fecha">
          <span>Fecha</span>
          <input type="date" value={dia} onChange={(e) => setFecha(e.target.value)} />
        </label>
        <button type="button" className="boton boton--secundario" disabled={!dia} onClick={() => setFecha(sumarDias(dia, 1))}>
          Día siguiente →
        </button>
      </div>

      <section className="tarjeta tarjeta--tabla" aria-label="Estudios programados">
        <h2 className="tarjeta__titulo">
          {dia ? fechaLarga(dia) : 'Hoy'} · {filas.length} {filas.length === 1 ? 'cita' : 'citas'}
        </h2>
        {agenda.isPending && <p className="tarjeta__vacio">Cargando…</p>}
        {agenda.isSuccess && filas.length === 0 && <p className="tarjeta__vacio">No hay estudios programados este día.</p>}
        {filas.length > 0 && (
          <table className="tabla tabla--plana">
            <thead>
              <tr>
                <th>Hora</th>
                <th>Paciente</th>
                <th>Estudios</th>
                <th>{laboratorio ? 'Toma de muestra' : 'Sala'}</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.clave}>
                  <td>{f.hora}</td>
                  <td>
                    <span className="tabla__principal">{f.paciente}</span>
                    <span className="tabla__secundario">Exp. {f.expediente}</span>
                  </td>
                  <td>
                    {f.estudios.map(estudioCorto).join(', ')}
                    {f.prioridad === 'URGENTE' && <Urgencia motivo={f.motivoUrgencia} />}
                  </td>
                  <td>{f.lugar ?? '—'}</td>
                  <td>
                    <Insignia texto={f.estadoEtiqueta} tono={ESTADOS_ORDEN[f.estado]?.tono ?? 'neutro'} />
                    {f.estado === 'POR_LLEGAR' && f.asistenciaConfirmada && (
                      <span className="tabla__secundario">✓ Confirmó asistencia</span>
                    )}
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
