import { useState } from 'react'
import { enlaceGoogle, enlaceOutlook, type EventoCalendario } from './calendario'
import { abrirExterno, descargar } from './nativo'

type Estado = 'agregada' | 'fallo' | null

/**
 * Portal · Agregar al calendario (mockup 20): hoja inferior con Google, Apple, Outlook y el archivo .ics. Sirve para la
 * próxima cita y para los estudios programados (laboratorio e imagen, pedido de Angie del 07/12).
 */
export function HojaCalendario({
  evento,
  urlIcs,
  archivo,
  esEstudio = false,
  alCerrar,
}: {
  evento: EventoCalendario
  urlIcs: string
  archivo: string
  esEstudio?: boolean
  alCerrar: () => void
}) {
  const [estado, setEstado] = useState<Estado>(null)
  const ics = () => descargar(urlIcs, archivo).then((ok) => setEstado(ok ? 'agregada' : 'fallo'))

  return (
    <div className="hoja__fondo" onClick={alCerrar}>
      <section className="hoja" role="dialog" aria-modal="true" aria-label="Agregar al calendario" onClick={(e) => e.stopPropagation()}>
        <span className="hoja__asa" aria-hidden="true" />
        <h2>Agregar al calendario</h2>
        <p className="portal__subtitulo">
          {esEstudio
            ? 'Se crea un evento con fecha, hora, el estudio, sus indicaciones y un aviso un día antes.'
            : 'Se crea un evento con fecha, hora, médico, dirección y un aviso un día antes.'}
        </p>
        <button type="button" className="boton boton--primario portal__boton" onClick={() => setEstado(abrirExterno(enlaceGoogle(evento)) ? 'agregada' : 'fallo')}>
          Google Calendar
        </button>
        {/* En el iPhone el archivo .ics abre directamente el Calendario de Apple. */}
        <button type="button" className="boton boton--secundario portal__boton" onClick={() => void ics()}>
          Calendario de Apple (iPhone)
        </button>
        <button type="button" className="boton boton--secundario portal__boton" onClick={() => setEstado(abrirExterno(enlaceOutlook(evento)) ? 'agregada' : 'fallo')}>
          Outlook
        </button>
        <button type="button" className="boton boton--secundario portal__boton" onClick={() => void ics()}>
          Descargar archivo .ics
        </button>
        {estado === 'agregada' && (
          <div className="portal__exito" role="status">
            <p className="portal__exito-titulo">{esEstudio ? 'Estudio agregado' : 'Cita agregada'} a tu calendario</p>
            <p>Si cambia la fecha, te avisaremos para actualizarla.</p>
          </div>
        )}
        {estado === 'fallo' && (
          <div className="portal__alerta" role="alert">
            <p className="portal__alerta-titulo">No pudimos abrir tu calendario</p>
            <p>Descarga el archivo .ics e impórtalo manualmente.</p>
          </div>
        )}
        <button type="button" className="enlace" onClick={alCerrar}>
          Cerrar
        </button>
      </section>
    </div>
  )
}
