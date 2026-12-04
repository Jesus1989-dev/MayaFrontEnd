import { useState } from 'react'
import { urlIcs, type ProximaCita } from './api'
import { enlaceGoogle, enlaceOutlook } from './calendario'
import { abrirExterno, descargar } from './nativo'

type Estado = 'agregada' | 'fallo' | null

/** Portal · Agregar cita al calendario (mockup 20): hoja inferior con Google, Apple, Outlook y el archivo .ics. */
export function HojaCalendario({ cita, alCerrar }: { cita: ProximaCita; alCerrar: () => void }) {
  const [estado, setEstado] = useState<Estado>(null)
  const ics = () => descargar(urlIcs(cita.citaId, cita.pacienteId), `cita-${cita.citaId}.ics`).then((ok) => setEstado(ok ? 'agregada' : 'fallo'))

  return (
    <div className="hoja__fondo" onClick={alCerrar}>
      <section className="hoja" role="dialog" aria-modal="true" aria-label="Agregar al calendario" onClick={(e) => e.stopPropagation()}>
        <span className="hoja__asa" aria-hidden="true" />
        <h2>Agregar al calendario</h2>
        <p className="portal__subtitulo">Se crea un evento con fecha, hora, médico, dirección y un aviso un día antes.</p>
        <button type="button" className="boton boton--primario portal__boton" onClick={() => setEstado(abrirExterno(enlaceGoogle(cita)) ? 'agregada' : 'fallo')}>
          Google Calendar
        </button>
        {/* En el iPhone el archivo .ics abre directamente el Calendario de Apple. */}
        <button type="button" className="boton boton--secundario portal__boton" onClick={() => void ics()}>
          Calendario de Apple (iPhone)
        </button>
        <button type="button" className="boton boton--secundario portal__boton" onClick={() => setEstado(abrirExterno(enlaceOutlook(cita)) ? 'agregada' : 'fallo')}>
          Outlook
        </button>
        <button type="button" className="boton boton--secundario portal__boton" onClick={() => void ics()}>
          Descargar archivo .ics
        </button>
        {estado === 'agregada' && (
          <div className="portal__exito" role="status">
            <p className="portal__exito-titulo">Cita agregada a tu calendario</p>
            <p>Si cambia la cita, te avisaremos para actualizarla.</p>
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
