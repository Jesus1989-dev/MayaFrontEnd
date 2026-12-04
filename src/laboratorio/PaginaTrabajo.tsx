import { Link } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { ESTADOS_MUESTRA, horaDe, useTrabajo, type ResumenMuestra } from './api'
import { Urgencia } from '../shared/urgencia/Urgencia'
import { Insignia } from './Insignia'
import '../enfermeria/enfermeria.css'
import './laboratorio.css'

type Vista = 'trabajo' | 'proceso' | 'validar'

const VISTAS: Record<Vista, { titulo: string; vacio: string; incluye: (m: ResumenMuestra) => boolean }> = {
  trabajo: {
    titulo: 'Lista de trabajo',
    vacio: 'No hay muestras pendientes de tomar.',
    incluye: (m) => m.estado === 'PENDIENTE',
  },
  proceso: {
    titulo: 'Muestra en proceso',
    vacio: 'No hay muestras tomadas ni en el analizador.',
    incluye: (m) => m.estado === 'TOMADA' || (m.estado === 'EN_PROCESO' && !m.conResultados),
  },
  validar: {
    titulo: 'Por validar',
    vacio: 'No hay resultados esperando validación.',
    incluye: (m) => m.estado === 'EN_PROCESO' && m.conResultados,
  },
}

/** Laboratorista: lista de trabajo, muestras en proceso y por validar. */
export function PaginaTrabajo({ vista }: { vista: Vista }) {
  const trabajo = useTrabajo()
  const { titulo, vacio, incluye } = VISTAS[vista]

  if (trabajo.isError) {
    return <EstadoError codigo={trabajo.error instanceof ApiError ? trabajo.error.codigo : 'ERROR_INTERNO'} />
  }
  const muestras = (trabajo.data ?? []).filter(incluye)

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Laboratorio</p>
        <h1>{titulo}</h1>
      </header>
      <section className="tarjeta tarjeta--tabla" aria-label={titulo}>
        <h2 className="tarjeta__titulo">
          {muestras.length} {muestras.length === 1 ? 'muestra' : 'muestras'}
        </h2>
        {trabajo.isSuccess && muestras.length === 0 && <p className="tarjeta__vacio">{vacio}</p>}
        {muestras.length > 0 && (
          <table className="tabla tabla--plana">
            <thead>
              <tr>
                <th>Muestra</th>
                <th>Paciente</th>
                <th>Estudio</th>
                <th>Estado</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {muestras.map((m, i) => (
                <tr key={m.id}>
                  <td>
                    <span className="tabla__principal tabla__mono">{m.folio}</span>
                    <span className="tabla__secundario">Llegó {horaDe(m.creadaEn)}</span>
                  </td>
                  <td>
                    <span className="tabla__principal">{m.paciente}</span>
                    <span className="tabla__secundario">Exp. {m.expediente}</span>
                  </td>
                  <td>
                    {m.estudio}
                    {m.prioridad === 'URGENTE' && <Urgencia motivo={m.motivoUrgencia} />}
                  </td>
                  <td>
                    <Insignia {...ESTADOS_MUESTRA[m.estado]} />
                  </td>
                  <td className="tabla__acciones">
                    <Link className={i === 0 ? 'boton boton--primario' : 'boton boton--secundario'} to={`/laboratorio/muestra?id=${m.id}`}>
                      Abrir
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
