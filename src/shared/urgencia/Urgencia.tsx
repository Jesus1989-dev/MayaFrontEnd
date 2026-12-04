import '../../enfermeria/enfermeria.css'
import './urgencia.css'

/**
 * Insignia "Urgente" con el motivo que escribió el médico (mockup 11 y audio del 02/12: "la observación ya existía con
 * el médico, pero no se veía en laboratorio ni gabinete. Ahora sí").
 */
export function Urgencia({ motivo, enLinea = false }: { motivo: string | null | undefined; enLinea?: boolean }) {
  return (
    <span className={enLinea ? 'urgencia urgencia--en-linea' : 'urgencia'}>
      <span className="insignia insignia--peligro">Urgente</span>
      {motivo && <span className="urgencia__motivo">Motivo: {motivo}</span>}
    </span>
  )
}

/** Banda bajo el encabezado de una orden urgente (muestra del laboratorio, estudio de imagen). */
export function BandaUrgencia({ motivo }: { motivo: string | null | undefined }) {
  return (
    <div className="banda-urgencia" role="note" aria-label="Motivo de la urgencia">
      <p className="banda-urgencia__titulo">Urgente</p>
      <p>{motivo ?? 'El médico la marcó como urgente.'}</p>
    </div>
  )
}
