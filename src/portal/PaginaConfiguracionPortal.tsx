import { useCambiarConfiguracion, useConfiguracionPortal } from './api'
import { Interruptor } from '../shared/formulario/Interruptor'
import '../enfermeria/enfermeria.css'
import './portal.css'

/** Administración · Portal del paciente encendido o apagado para toda la institución. */
export function PaginaConfiguracionPortal() {
  const configuracion = useConfiguracionPortal()
  const cambiar = useCambiarConfiguracion()
  const activo = configuracion.data?.activo ?? false

  return (
    <div className="portal">
      <header className="encabezado">
        <p className="encabezado__ruta">Administración</p>
        <h1>Configuración del portal</h1>
      </header>
      <section className="tarjeta portal__general">
        <div>
          <p className="tabla__principal">Portal del paciente</p>
          <p className="tabla__secundario">
            {activo
              ? 'Activo: los pacientes ven los estudios que su médico deja visibles.'
              : 'Inactivo: ningún paciente de la institución puede consultar el portal.'}
          </p>
        </div>
        <Interruptor
          etiqueta="Portal del paciente activo"
          activo={activo}
          deshabilitado={!configuracion.isSuccess || cambiar.isPending}
          alCambiar={(v) => cambiar.mutate(v)}
        />
      </section>
      {cambiar.isSuccess && <p className="aviso-exito" role="status">Configuración guardada.</p>}
      {cambiar.isError && <p className="aviso-error" role="alert">{cambiar.error.message}</p>}
    </div>
  )
}
