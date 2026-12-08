import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { usePaciente } from '../agenda/api'
import { useSesion } from '../auth/sesion'
import { fechaHora } from '../laboratorio/api'
import { BuscadorPacientes } from '../pacientes/BuscadorPacientes'
import { SEXOS } from '../pacientes/api'
import { FotoPaciente } from '../shared/paciente/FotoPaciente'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { Interruptor } from '../shared/formulario/Interruptor'
import { claveItem, useGuardarPortal, usePortalPaciente, type ItemPortal, type VistaPortal } from './api'
import '../enfermeria/enfermeria.css'
import '../laboratorio/laboratorio.css'
import './portal.css'

const REGLA = 'Por defecto: los resultados validados se muestran; las notas médicas quedan ocultas. [Regla por confirmar con el área usuaria]'

function Estudios({ pacienteId, vista }: { pacienteId: number; vista: VistaPortal }) {
  const guardar = useGuardarPortal(pacienteId)
  const [cambios, setCambios] = useState<Record<string, boolean>>({})
  const [bloqueado, setBloqueado] = useState<ItemPortal | null>(null)

  const visible = (i: ItemPortal) => cambios[claveItem(i)] ?? i.visible
  const pendientes = vista.items.filter((i) => claveItem(i) in cambios && cambios[claveItem(i)] !== i.visible)

  const alternar = (i: ItemPortal, v: boolean) => {
    if (v && !i.validado) return setBloqueado(i)
    setBloqueado(null)
    setCambios((c) => ({ ...c, [claveItem(i)]: v }))
  }

  return (
    <>
      <section className="tarjeta portal__tarjeta" aria-label="Estudios del expediente">
        <h2 className="seccion__titulo">Estudios del expediente</h2>
        {vista.items.length === 0 && <p className="tarjeta__vacio">El paciente aún no tiene estudios ni notas firmadas.</p>}
        <ul className="portal__items">
          {vista.items.map((i) => {
            const v = visible(i)
            const titulo = `${i.titulo} · ${fechaHora(i.fecha).slice(0, 10)}${i.validado ? '' : ' (pendiente de validar)'}`
            return (
              <li key={claveItem(i)} className="portal__item">
                <div>
                  <p className="tabla__principal">{titulo}</p>
                  <p className={v ? 'portal__estado portal__estado--visible' : 'portal__estado'}>
                    {v ? 'Visible para el paciente · se puede descargar en PDF' : 'Oculto para el paciente'}
                  </p>
                </div>
                <Interruptor etiqueta={`Mostrar ${i.titulo} en el portal`} activo={v} alCambiar={(nuevo) => alternar(i, nuevo)} />
              </li>
            )
          })}
        </ul>
        {bloqueado && (
          <div className="banda banda--aviso" role="alert">
            <div>
              <p className="banda__titulo">No se puede mostrar {bloqueado.titulo.toLowerCase()}</p>
              <p>Aún no está validada por el laboratorio. Se podrá publicar en cuanto se firme.</p>
            </div>
          </div>
        )}
      </section>
      {guardar.isError && <p className="aviso-error" role="alert">{guardar.error.message}</p>}
      {guardar.isSuccess && pendientes.length === 0 && <p className="aviso-exito" role="status">Cambios guardados.</p>}
      <div className="solicitud__pie portal__pie">
        <p className="nota__pie">{REGLA}</p>
        <button
          type="button"
          className="boton boton--primario"
          disabled={guardar.isPending || pendientes.length === 0}
          onClick={() =>
            guardar.mutate(
              pendientes.map((i) => ({ tipo: i.tipo, id: i.id, visible: cambios[claveItem(i)] })),
              { onSuccess: () => setCambios({}) },
            )
          }
        >
          Guardar cambios
        </button>
      </div>
    </>
  )
}

function PortalDePaciente({ pacienteId }: { pacienteId: number }) {
  const portal = usePortalPaciente(pacienteId)
  // maya-main no manda el nombre de la institución en la configuración del portal: se toma de la sesión.
  const sesion = useSesion()
  if (portal.isError) {
    return <EstadoError codigo={portal.error instanceof ApiError ? portal.error.codigo : 'ERROR_INTERNO'} />
  }
  if (!portal.data) return <p className="cargando">Cargando…</p>
  const v = portal.data
  return (
    <>
      <section className="tarjeta portal__general">
        <div>
          <p className="tabla__principal">Portal del paciente en {v.institucion || sesion.data?.institucion || 'la institución'}</p>
          <p className="tabla__secundario">
            {v.portalActivo ? 'Activo' : 'Inactivo'}. El administrador puede mostrarlo u ocultarlo para toda la institución.
          </p>
        </div>
        <Interruptor etiqueta="Portal del paciente activo" activo={v.portalActivo} deshabilitado />
      </section>
      <Estudios pacienteId={pacienteId} vista={v} />
    </>
  )
}

/** El paciente elegido, en lugar de la búsqueda, con «Cambiar paciente». */
function PacienteElegido({ pacienteId, alCambiar }: { pacienteId: number; alCambiar: () => void }) {
  const paciente = usePaciente(pacienteId)
  const p = paciente.data
  return (
    <section className="tarjeta portal__paciente" aria-label="Paciente elegido">
      {p ? (
        <>
          <div className="portal__paciente-foto">
            <FotoPaciente archivoId={p.fotoArchivoId ?? null} nombre={p.nombreCompleto} />
          </div>
          <div className="portal__paciente-datos">
            <p className="tabla__principal">{p.nombreCompleto}</p>
            <p className="tabla__secundario">
              Exp. {p.numeroExpediente} · {SEXOS[p.sexo]} · {p.edad} años · CURP {p.curp}
            </p>
          </div>
        </>
      ) : (
        <p className="cargando">Cargando paciente…</p>
      )}
      <button type="button" className="boton boton--secundario" onClick={alCambiar}>
        Cambiar paciente
      </button>
    </section>
  )
}

/**
 * Médico · Qué estudios puede consultar el paciente en el portal (pantalla 11). Al elegir al paciente la búsqueda se
 * oculta y sus estudios quedan a la vista (antes salían debajo de la lista de resultados, fuera de la pantalla).
 */
export function PaginaVisibilidad() {
  const [parametros, setParametros] = useSearchParams()
  const pacienteId = Number(parametros.get('paciente')) || null

  // Al elegir o cambiar de paciente, la página vuelve arriba para que se vea lo que cambió.
  useEffect(() => {
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }, [pacienteId])

  return (
    <div className="portal">
      <header className="encabezado">
        <p className="encabezado__ruta">Consulta de expediente</p>
        <h1>Qué estudios puede consultar el paciente</h1>
      </header>
      {pacienteId === null ? (
        <section className="tarjeta">
          <BuscadorPacientes textoAccion="Ver estudios" alSeleccionar={(p) => setParametros({ paciente: String(p.id) })} />
        </section>
      ) : (
        <>
          <PacienteElegido pacienteId={pacienteId} alCambiar={() => setParametros({})} />
          <PortalDePaciente key={pacienteId} pacienteId={pacienteId} />
        </>
      )}
    </div>
  )
}
