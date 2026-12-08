import { useSesion } from '../auth/sesion'
import { ApiError } from '../shared/api/cliente'
import type { MotivoFueraDeServicio } from '../shared/equipos/motivos'
import { TablaEquipos } from '../shared/equipos/TablaEquipos'
import { EstadoError } from '../shared/errores/EstadoError'
import { useCambiarSala, useSalas } from './api'
import '../enfermeria/enfermeria.css'
import './gabinete.css'

const MOTIVOS_SALA: MotivoFueraDeServicio[] = [
  'MANTENIMIENTO',
  'DESCOMPUESTO',
  'CALIBRACION',
  'LIMPIEZA',
  'FALLA_ELECTRICA',
  'SIN_INSUMOS',
  'SIN_PERSONAL',
  'ACTUALIZACION',
  'OTRO',
]

/**
 * Imagenología · Salas y equipos (reunión con el cliente del 04/12). Dos pantallas en una: **control** para el
 * especialista en imagen (y el administrador), que pone una sala fuera de servicio con su motivo; **consulta** para la
 * recepción, que ve qué salas están disponibles y, si no, por qué y desde cuándo. Las salas fijas nunca quedan fuera.
 */
export function PaginaSalas() {
  const salas = useSalas()
  const cambiar = useCambiarSala()
  const rol = useSesion().data?.rol
  const control = rol === 'ESPECIALISTA_IMAGEN' || rol === 'ADMIN'

  if (salas.isError) {
    return <EstadoError codigo={salas.error instanceof ApiError ? salas.error.codigo : 'ERROR_INTERNO'} />
  }

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Imagenología</p>
        <h1>Salas y equipos</h1>
        <p className="encabezado__subtitulo">
          {control
            ? 'Una sala fuera de servicio no recibe estudios nuevos; los ya programados se quedan en ella. Anota el motivo.'
            : 'Consulta: el especialista en imagen cambia el estado de las salas. Una sala fuera de servicio no recibe estudios nuevos.'}
        </p>
      </header>
      {cambiar.isError && <p className="aviso-error" role="alert">{cambiar.error.message}</p>}
      <section className="tarjeta tarjeta--tabla" aria-label="Salas">
        <h2 className="tarjeta__titulo">
          {salas.data ? `${salas.data.filter((s) => s.estado === 'DISPONIBLE').length} de ${salas.data.length} salas disponibles` : 'Salas'}
        </h2>
        {salas.isPending && <p className="tarjeta__vacio">Cargando…</p>}
        {salas.isSuccess && salas.data.length === 0 && <p className="tarjeta__vacio">La institución no tiene salas registradas.</p>}
        {salas.data && salas.data.length > 0 && (
          <TablaEquipos
            titulo="Sala"
            cabeceras={['Modalidad', 'Equipo', 'Estudios hoy']}
            modo={control ? 'control' : 'consulta'}
            motivos={MOTIVOS_SALA}
            enviando={cambiar.isPending}
            filas={salas.data.map((s) => ({
              id: s.id,
              clave: s.clave,
              celdas: [s.modalidadNombre, s.equipo, s.estudiosHoy],
              estado: s.estado,
              fija: s.fija ?? false,
              motivo: s.motivo ?? null,
              observaciones: s.observaciones ?? null,
              desde: s.desde ?? null,
            }))}
            alCambiar={(cambio, alTerminar) => cambiar.mutate(cambio, { onSuccess: alTerminar })}
          />
        )}
      </section>
    </div>
  )
}
