import { useState } from 'react'
import { CodigoBarras } from '../shared/codigoBarras/CodigoBarras'
import { fechaHora, type VistaMuestra } from './api'

const CLAVE_SIN_IMPRESORA = 'maya.laboratorio.sinImpresora'

function leerSinImpresora() {
  try {
    return localStorage.getItem(CLAVE_SIN_IMPRESORA) === '1'
  } catch {
    return false
  }
}

/**
 * Etiqueta del tubo al tomar la muestra (demo con el cliente del 04/12): código de barras del folio con el nombre, el
 * expediente y el estudio. Se imprime con la impresora que tenga el equipo (diálogo del navegador: cualquier impresora
 * con su controlador, también las de etiquetas). Con «No cuento con impresora» se muestran los datos en grande para
 * rotular a mano; la elección se recuerda en este equipo. Solo laboratorio (en gabinete no aplica).
 * TODO(duda): conexión directa con impresoras de etiquetas (ZPL, QZ Tray…) pendiente; ver docs/cambios-recientes.md.
 */
export function EtiquetaMuestra({ m }: { m: VistaMuestra }) {
  const [sinImpresora, setSinImpresora] = useState(leerSinImpresora)
  // Angie, 08/12: la etiqueta lleva la fecha (y hora) de la toma; si aún no se toma, la de la orden.
  const cuando = m.tomadaEn ?? m.creadaEn
  const fecha = cuando ? fechaHora(cuando) : null

  const cambiar = (valor: boolean) => {
    setSinImpresora(valor)
    try {
      if (valor) localStorage.setItem(CLAVE_SIN_IMPRESORA, '1')
      else localStorage.removeItem(CLAVE_SIN_IMPRESORA)
    } catch {
      // Sin almacenamiento local: solo vale para esta pantalla.
    }
  }

  const imprimir = () => {
    // Solo la etiqueta sale en la hoja (laboratorio.css, @media print).
    document.body.classList.add('imprimiendo-etiqueta')
    const quitar = () => {
      document.body.classList.remove('imprimiendo-etiqueta')
      window.removeEventListener('afterprint', quitar)
    }
    window.addEventListener('afterprint', quitar)
    window.print()
  }

  return (
    <section className="tarjeta etiqueta-muestra" aria-label="Etiqueta de la muestra">
      <h2 className="tarjeta__titulo">Etiqueta de la muestra</h2>
      {sinImpresora ? (
        <div className="etiqueta-muestra__manual">
          <p className="tabla__secundario">Rotula el tubo a mano con estos datos:</p>
          <dl>
            <dt>Paciente</dt>
            <dd>{m.paciente}</dd>
            <dt>Expediente</dt>
            <dd>{m.expediente}</dd>
            <dt>Estudio</dt>
            <dd>{m.estudio}</dd>
            <dt>Folio</dt>
            <dd className="tabla__mono">{m.folio}</dd>
            {fecha && (
              <>
                <dt>Fecha</dt>
                <dd>{fecha}</dd>
              </>
            )}
          </dl>
        </div>
      ) : (
        <>
          <div className="etiqueta-muestra__hoja" data-testid="etiqueta">
            <CodigoBarras valor={m.folio} className="etiqueta-muestra__barras" />
            <p className="etiqueta-muestra__folio">{m.folio}</p>
            <p className="etiqueta-muestra__nombre">{m.paciente}</p>
            <p>
              Exp. {m.expediente} · {m.estudio}
            </p>
            {fecha && <p className="etiqueta-muestra__fecha">{fecha}</p>}
          </div>
          <button type="button" className="boton boton--secundario" onClick={imprimir}>
            Imprimir etiqueta
          </button>
        </>
      )}
      <label className="etiqueta-muestra__opcion">
        <input type="checkbox" checked={sinImpresora} onChange={(e) => cambiar(e.target.checked)} />
        No cuento con impresora
      </label>
    </section>
  )
}
