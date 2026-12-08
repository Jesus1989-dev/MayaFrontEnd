import { useSesion } from '../auth/sesion'
import { ApiError } from '../shared/api/cliente'
import type { MotivoFueraDeServicio } from '../shared/equipos/motivos'
import { TablaEquipos } from '../shared/equipos/TablaEquipos'
import { EstadoError } from '../shared/errores/EstadoError'
import { useCambiarEquipo, useEquiposLaboratorio } from './equipos'
import '../enfermeria/enfermeria.css'
import './laboratorio.css'

const MOTIVOS_EQUIPO: MotivoFueraDeServicio[] = [
  'SIN_REACTIVOS',
  'SIN_INSUMOS',
  'MANTENIMIENTO',
  'CALIBRACION',
  'DESCOMPUESTO',
  'LIMPIEZA',
  'FALLA_ELECTRICA',
  'SIN_PERSONAL',
  'ACTUALIZACION',
  'OTRO',
]

/**
 * Laboratorio · Equipos (reunión con el cliente del 04/12): **control** para el laboratorista (y el administrador), que
 * pone un equipo fuera de servicio con la razón (sin reactivos, mantenimiento, descompuesto…); **consulta** para la
 * recepción de laboratorio.
 */
export function PaginaEquiposLab() {
  const equipos = useEquiposLaboratorio()
  const cambiar = useCambiarEquipo()
  const rol = useSesion().data?.rol
  const control = rol === 'LABORATORISTA' || rol === 'ADMIN'

  if (equipos.isError) {
    return <EstadoError codigo={equipos.error instanceof ApiError ? equipos.error.codigo : 'ERROR_INTERNO'} />
  }

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">{control ? 'Laboratorista' : 'Laboratorio › Recepción'}</p>
        <h1>Equipos del laboratorio</h1>
        <p className="encabezado__subtitulo">
          {control
            ? 'Cuando un equipo no esté disponible, anota la razón: la recepción de laboratorio la ve.'
            : 'Consulta: el laboratorista cambia el estado de los equipos.'}
        </p>
      </header>
      {cambiar.isError && <p className="aviso-error" role="alert">{cambiar.error.message}</p>}
      <section className="tarjeta tarjeta--tabla" aria-label="Equipos">
        <h2 className="tarjeta__titulo">
          {equipos.data
            ? `${equipos.data.filter((e) => e.estado === 'DISPONIBLE').length} de ${equipos.data.length} equipos disponibles`
            : 'Equipos'}
        </h2>
        {equipos.isPending && <p className="tarjeta__vacio">Cargando…</p>}
        {equipos.data && equipos.data.length > 0 && (
          <TablaEquipos
            titulo="Clave"
            cabeceras={['Equipo']}
            modo={control ? 'control' : 'consulta'}
            motivos={MOTIVOS_EQUIPO}
            enviando={cambiar.isPending}
            filas={equipos.data.map((e) => ({
              id: e.id,
              clave: e.codigo,
              celdas: [e.nombre],
              estado: e.estado,
              fija: e.fijo,
              motivo: e.motivo,
              observaciones: e.observaciones,
              desde: e.desde,
            }))}
            alCambiar={(cambio, alTerminar) => cambiar.mutate(cambio, { onSuccess: alTerminar })}
          />
        )}
      </section>
    </div>
  )
}
