import { Insignia } from '../laboratorio/Insignia'
import { useSesion } from '../auth/sesion'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { Interruptor } from '../shared/formulario/Interruptor'
import { useCambiarSala, useSalas } from './api'
import '../enfermeria/enfermeria.css'
import './gabinete.css'

/**
 * Salas y equipos del gabinete. [Supuesto: no hay mockup] Lista por sala con su equipo, los estudios de hoy y si
 * está disponible. Una sala fuera de servicio no recibe estudios nuevos.
 */
export function PaginaSalas() {
  const salas = useSalas()
  const cambiar = useCambiarSala()
  const sesion = useSesion()
  const puedeCambiar = sesion.data?.rol === 'RECEPCION_GABINETE' || sesion.data?.rol === 'ADMIN'

  if (salas.isError) {
    return <EstadoError codigo={salas.error instanceof ApiError ? salas.error.codigo : 'ERROR_INTERNO'} />
  }

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Imagenología</p>
        <h1>Salas y equipos</h1>
        <p className="encabezado__subtitulo">Una sala fuera de servicio no recibe estudios nuevos; los ya programados se quedan en ella.</p>
      </header>
      {cambiar.isError && <p className="aviso-error" role="alert">{cambiar.error.message}</p>}
      <section className="tarjeta tarjeta--tabla" aria-label="Salas">
        <h2 className="tarjeta__titulo">
          {salas.data ? `${salas.data.filter((s) => s.estado === 'DISPONIBLE').length} de ${salas.data.length} salas disponibles` : 'Salas'}
        </h2>
        {salas.isSuccess && salas.data.length === 0 && <p className="tarjeta__vacio">La institución no tiene salas registradas.</p>}
        {salas.data && salas.data.length > 0 && (
          <table className="tabla tabla--plana">
            <thead>
              <tr>
                <th>Sala</th>
                <th>Modalidad</th>
                <th>Equipo</th>
                <th>Estudios hoy</th>
                <th>Estado</th>
                <th aria-label="Disponible" />
              </tr>
            </thead>
            <tbody>
              {salas.data.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className="tabla__principal">{s.clave}</span>
                  </td>
                  <td>{s.modalidadNombre}</td>
                  <td>{s.equipo}</td>
                  <td>{s.estudiosHoy}</td>
                  <td>
                    {s.estado === 'DISPONIBLE' ? (
                      <Insignia texto="Disponible" tono="exito" />
                    ) : (
                      <Insignia texto="Fuera de servicio" tono="peligro" />
                    )}
                  </td>
                  <td className="tabla__acciones">
                    {puedeCambiar && (
                      <Interruptor
                        etiqueta={`${s.clave} disponible`}
                        activo={s.estado === 'DISPONIBLE'}
                        deshabilitado={cambiar.isPending}
                        alCambiar={(activo) => cambiar.mutate({ id: s.id, estado: activo ? 'DISPONIBLE' : 'FUERA_DE_SERVICIO' })}
                      />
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
