import { useState } from 'react'
import { Link } from 'react-router'
import { hoyIso } from '../agenda/api'
import { ApiError } from '../shared/api/cliente'
import { fechaLarga, sumarDias } from '../shared/fechas'
import { EstadoError } from '../shared/errores/EstadoError'
import { estudioCorto, nombreAbreviado } from '../shared/texto'
import { useAgendaLaboratorio, useLlegadaCubiculo, type EstadoAgendaLab, type FilaAgendaLab } from './api'
import { Urgencia } from '../shared/urgencia/Urgencia'
import { Insignia } from './Insignia'
import '../enfermeria/enfermeria.css'
import '../programacion/programacion.css'
import './laboratorio.css'

function estado(f: FilaAgendaLab): { texto: string; tono: string } {
  const textos: Record<EstadoAgendaLab, { texto: string; tono: string }> = {
    POR_LLEGAR: { texto: 'Por llegar', tono: 'aviso' },
    EN_TOMA: { texto: 'En toma', tono: 'acento' },
    REALIZADO: { texto: 'Realizado', tono: 'exito' },
  }
  return textos[f.estado]
}

/** Cuántos estudios de cada tipo hay en el día, de más a menos (para saber si alcanzan los reactivos). */
function cargaDelDia(filas: FilaAgendaLab[]) {
  const cuenta = new Map<string, number>()
  for (const f of filas) for (const e of f.estudios) cuenta.set(e, (cuenta.get(e) ?? 0) + 1)
  return [...cuenta].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

/**
 * Laboratorista · Agenda por día (pedido del cliente del 04/12: ver la carga de mañana y si alcanzan los reactivos;
 * hoy por omisión). Agenda de hoy ("Confirmar llegada a laboratorio", mockup Laboratorísta.png). Los pacientes que
 * recepción ya recibió: el laboratorista confirma que entraron al cubículo de toma y, una vez tomadas sus
 * muestras, quedan como "Realizado".
 */
export function PaginaAgendaLab() {
  const [fecha, setFecha] = useState('')
  const agenda = useAgendaLaboratorio(fecha)
  const llegada = useLlegadaCubiculo()
  const [mensaje, setMensaje] = useState<string | null>(null)

  if (agenda.isError) {
    return <EstadoError codigo={agenda.error instanceof ApiError ? agenda.error.codigo : 'ERROR_INTERNO'} />
  }
  const filas = agenda.data?.filas ?? []
  const dia = agenda.data?.fecha ?? fecha
  // Solo hoy se confirma la llegada y se toma la muestra; otros días son de consulta.
  const esHoy = fecha === '' || fecha === hoyIso()
  const siguiente = esHoy ? filas.find((f) => f.estado === 'POR_LLEGAR')?.clave : undefined
  const carga = cargaDelDia(filas)

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Laboratorista</p>
        <h1>{esHoy ? 'Confirmar llegada a laboratorio' : 'Agenda de laboratorio'}</h1>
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
        {!esHoy && (
          <button type="button" className="enlace laboratorio__volver" onClick={() => setFecha('')}>
            Volver a hoy
          </button>
        )}
      </div>
      {mensaje && <p className="aviso-exito" role="status">{mensaje}</p>}
      {llegada.isError && <p className="aviso-error" role="alert">{llegada.error.message}</p>}

      {carga.length > 0 && (
        <section className="tarjeta" aria-label="Carga del día">
          <h2 className="tarjeta__titulo">Carga del día · {filas.length} {filas.length === 1 ? 'paciente' : 'pacientes'}</h2>
          <p className="tabla__secundario">Estudios programados, para revisar que alcancen los reactivos.</p>
          <ul className="laboratorio__carga">
            {carga.map(([estudio, n]) => (
              <li key={estudio}>
                <span>{estudio}</span> <strong>{n}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="tarjeta tarjeta--tabla" aria-label={esHoy ? 'Estudios de hoy' : 'Estudios del día'}>
        <h2 className="tarjeta__titulo">
          {esHoy ? 'Estudios de hoy' : dia ? fechaLarga(dia) : 'Estudios'} · {agenda.data?.pendientes ?? 0} pendientes de llegada
        </h2>
        {agenda.isPending && <p className="tarjeta__vacio">Cargando…</p>}
        {agenda.isSuccess && filas.length === 0 && (
          <p className="tarjeta__vacio">
            {esHoy ? 'Nadie ha llegado al laboratorio hoy. Recepción confirma las llegadas.' : 'No hay estudios programados este día.'}
          </p>
        )}
        {filas.length > 0 && (
          <table className="tabla tabla--plana">
            <thead>
              <tr>
                <th>Hora</th>
                <th>Paciente</th>
                <th>Estudio</th>
                <th>Cubículo</th>
                <th>Estado</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.clave} className={f.clave === siguiente ? 'fila--destacada' : undefined}>
                  <td>{f.hora}</td>
                  <td>
                    <span className="tabla__principal">{nombreAbreviado(f.paciente)}</span>
                    <span className="tabla__secundario">Exp. {f.expediente}</span>
                  </td>
                  <td>
                    {f.estudios.map(estudioCorto).join(', ')}
                    {f.prioridad === 'URGENTE' && <Urgencia motivo={f.motivoUrgencia} />}
                  </td>
                  <td>{f.cubiculo ?? ''}</td>
                  <td>
                    <Insignia {...estado(f)} />
                  </td>
                  <td className="tabla__acciones">
                    {esHoy && f.estado === 'POR_LLEGAR' && (
                      <button
                        type="button"
                        className={f.clave === siguiente ? 'boton boton--primario' : 'boton boton--secundario'}
                        disabled={llegada.isPending}
                        onClick={() =>
                          llegada.mutate(f.muestras, { onSuccess: () => setMensaje(`${f.paciente} pasó al cubículo de toma.`) })
                        }
                      >
                        Confirmar llegada
                      </button>
                    )}
                    {esHoy && f.estado === 'EN_TOMA' && (
                      <Link className="enlace" to={`/laboratorio/muestra?id=${f.muestras[0]}`}>
                        Tomar muestra
                      </Link>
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
