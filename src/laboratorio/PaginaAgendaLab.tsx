import { useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { estudioCorto, nombreAbreviado } from '../shared/texto'
import { useAgendaLaboratorio, useLlegadaCubiculo, type EstadoAgendaLab, type FilaAgendaLab } from './api'
import { Urgencia } from '../shared/urgencia/Urgencia'
import { Insignia } from './Insignia'
import '../enfermeria/enfermeria.css'
import './laboratorio.css'

function estado(f: FilaAgendaLab): { texto: string; tono: string } {
  const textos: Record<EstadoAgendaLab, { texto: string; tono: string }> = {
    POR_LLEGAR: { texto: 'Por llegar', tono: 'aviso' },
    EN_TOMA: { texto: 'En toma', tono: 'acento' },
    REALIZADO: { texto: 'Realizado', tono: 'exito' },
  }
  return textos[f.estado]
}

/**
 * Laboratorista · Agenda de hoy ("Confirmar llegada a laboratorio", mockup Laboratorísta.png). Los pacientes que
 * recepción ya recibió: el laboratorista confirma que entraron al cubículo de toma y, una vez tomadas sus
 * muestras, quedan como "Realizado".
 */
export function PaginaAgendaLab() {
  const agenda = useAgendaLaboratorio()
  const llegada = useLlegadaCubiculo()
  const [mensaje, setMensaje] = useState<string | null>(null)

  if (agenda.isError) {
    return <EstadoError codigo={agenda.error instanceof ApiError ? agenda.error.codigo : 'ERROR_INTERNO'} />
  }
  const filas = agenda.data?.filas ?? []
  const siguiente = filas.find((f) => f.estado === 'POR_LLEGAR')?.clave

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Especialista</p>
        <h1>Confirmar llegada a laboratorio</h1>
      </header>
      {mensaje && <p className="aviso-exito" role="status">{mensaje}</p>}
      {llegada.isError && <p className="aviso-error" role="alert">{llegada.error.message}</p>}

      <section className="tarjeta tarjeta--tabla" aria-label="Estudios de hoy">
        <h2 className="tarjeta__titulo">Estudios de hoy · {agenda.data?.pendientes ?? 0} pendientes de llegada</h2>
        {agenda.isSuccess && filas.length === 0 && (
          <p className="tarjeta__vacio">Nadie ha llegado al laboratorio hoy. Recepción confirma las llegadas.</p>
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
                    {f.estado === 'POR_LLEGAR' && (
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
                    {f.estado === 'EN_TOMA' && (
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
