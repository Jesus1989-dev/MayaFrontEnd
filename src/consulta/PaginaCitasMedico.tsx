import { useNavigate } from 'react-router'
import { useCitasDeHoy } from '../enfermeria/api'
import { InsigniaCita } from '../enfermeria/InsigniaCita'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import '../enfermeria/enfermeria.css'

/** Médico · Mis citas de hoy (pantalla 06). El servidor solo devuelve las citas de este médico. */
export function PaginaCitasMedico() {
  const navigate = useNavigate()
  const citas = useCitasDeHoy()

  if (citas.isError) {
    return <EstadoError codigo={citas.error instanceof ApiError ? citas.error.codigo : 'ERROR_INTERNO'} />
  }

  const todas = citas.data ?? []

  // Un solo botón principal por vista: la primera cita lista para consulta.

  const siguiente = todas.find((c) => c.estado === 'LLEGO' || c.estado === 'EN_CONSULTA')?.id
  const listos = todas.filter((c) => c.estado === 'LLEGO' || c.estado === 'EN_CONSULTA').length
  const abrir = (id: number) => navigate(`/medico/consulta?cita=${id}`)

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Consultorio</p>
        <h1>Mis citas de hoy</h1>
      </header>

      <section className="tarjeta tarjeta--tabla">
        <h2 className="tarjeta__titulo">Fichas de hoy · {listos} listos para consulta</h2>
        {citas.isPending && <p className="cargando">Cargando…</p>}
        {citas.isSuccess && todas.length === 0 && <p className="tarjeta__vacio">No tienes citas hoy.</p>}
        {todas.length > 0 && (
          <table className="tabla tabla--plana">
            <thead>
              <tr>
                <th>Hora</th>
                <th>Paciente</th>
                <th>Motivo</th>
                <th>Estado</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {todas.map((c) => (
                <tr key={c.id}>
                  <td>{c.hora}</td>
                  <td>
                    <span className="tabla__principal">{c.paciente}</span>
                    <span className="tabla__secundario">Exp. {c.numeroExpediente}</span>
                  </td>
                  <td>{c.motivo}</td>
                  <td>
                    <InsigniaCita estado={c.estado} />
                    {c.estado === 'LLEGO' && <span className="tabla__secundario">No se ha realizado la somatometría</span>}
                  </td>
                  <td className="tabla__acciones">
                    {(c.estado === 'LLEGO' || c.estado === 'EN_CONSULTA') && (
                      <button
                        type="button"
                        className={c.id === siguiente ? 'boton boton--primario' : 'boton boton--secundario'}
                        onClick={() => abrir(c.id)}
                      >
                        {c.estado === 'EN_CONSULTA' ? 'Continuar consulta' : 'Iniciar consulta'}
                      </button>
                    )}
                    {c.estado === 'ATENDIDA' && (
                      <button type="button" className="boton boton--secundario" onClick={() => abrir(c.id)}>
                        Ver nota
                      </button>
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
