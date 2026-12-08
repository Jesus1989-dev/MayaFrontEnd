import { useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useSesion } from '../auth/sesion'
import { fechaCorta } from '../paciente/calendario'
import { fechaHora } from '../laboratorio/api'
import { esMayaMain } from '../shared/api/backend'
import { ApiError } from '../shared/api/cliente'
import { borrarBorradorLocal, leerBorradorLocal, useBorradorLocal } from '../shared/borradorLocal'
import { EstadoError } from '../shared/errores/EstadoError'
import { Marca } from '../shared/marca/Marca'
import { NOMBRE_ROL } from '../shared/layout/menus'
import { BandaUrgencia } from '../shared/urgencia/Urgencia'
import { useEstudio, useInforme, useSeries, type VistaEstudio } from './api'
import { urlDeEjemplo } from './imagenesEjemplo'
import { Visor } from './Visor'
import '../shared/layout/LayoutPrincipal.css'
import './gabinete.css'

/** "María Fernanda Ruiz Salgado" → "MARÍA FERNANDA RUIZ SALGADO", como el rótulo del equipo. */
const rotulo = (e: VistaEstudio) => `${e.paciente.toUpperCase()} · ${e.modalidad} · ${fechaCorta(e.fecha)}`

const AL_FIRMAR = 'El informe firmado se liga al estudio y al expediente y ya no se edita.'

function errorDe(error: unknown, campo: string) {
  return error instanceof ApiError ? error.errores.find((x) => x.campo === campo)?.mensaje : undefined
}

/**
 * Informe sin borrador (mockup 05 del módulo 3): solo "Firmar informe". Lo escrito se guarda en este navegador mientras
 * tanto, para no perderlo si el PACS no responde o la sesión expira.
 */
function Informe({ estudio, sinPacs, alReintentar }: { estudio: VistaEstudio; sinPacs: boolean; alReintentar: () => void }) {
  const { firmar } = useInforme(estudio.ordenId)
  const clave = `informe-imagen-${estudio.ordenId}`
  const local = leerBorradorLocal<{ hallazgos: string; conclusion: string }>(clave)
  const [hallazgos, setHallazgos] = useState(local?.hallazgos ?? estudio.informe?.hallazgos ?? '')
  const [conclusion, setConclusion] = useState(local?.conclusion ?? estudio.informe?.conclusion ?? '')
  const idHallazgos = useId()
  const idConclusion = useId()
  const informe = estudio.informe
  const error = firmar.error
  useBorradorLocal(clave, { hallazgos, conclusion }, informe?.estado !== 'FIRMADO' && !!(hallazgos || conclusion))
  const general = error && !(error instanceof ApiError && error.errores.length > 0) ? error.message : null

  if (informe?.estado === 'FIRMADO') {
    return (
      <aside className="informe" aria-label="Informe">
        <h2>Informe</h2>
        <p className="aviso-exito" role="status">
          Firmado por {informe.especialista} · {informe.firmadoEn && fechaHora(informe.firmadoEn)}. Ya está en el expediente y el
          médico recibió un aviso.
        </p>
        <h3 className="informe__subtitulo">Hallazgos</h3>
        <p className="informe__texto">{informe.hallazgos}</p>
        <h3 className="informe__subtitulo">Interpretación</h3>
        <p className="informe__texto">{informe.conclusion}</p>
      </aside>
    )
  }

  const sinLlegar = estudio.estado === 'POR_LLEGAR' || estudio.estado === 'NO_SE_PRESENTO'
  // maya-main solo firma un estudio realizado: antes hay que adquirir las imágenes (revisión del 06/12).
  const sinAdquirir = esMayaMain() && estudio.estado === 'EN_GABINETE'
  const texto = { hallazgos, conclusion }
  return (
    <aside className="informe" aria-label="Informe">
      <h2>Informe</h2>
      {sinLlegar && (
        <p className="aviso-error" role="alert">
          El paciente aún no llega al gabinete: el informe se escribe cuando recepción confirme su llegada.
        </p>
      )}
      {sinAdquirir && (
        <p className="informe__nota" role="note">
          Puedes escribir el informe, pero se firma después de adquirir las imágenes («Adquirir imágenes» en la agenda).
        </p>
      )}
      <div className="campo">
        <label htmlFor={idHallazgos}>Hallazgos</label>
        <textarea id={idHallazgos} rows={6} value={hallazgos} disabled={sinLlegar} onChange={(e) => setHallazgos(e.target.value)} />
        {errorDe(error, 'hallazgos') && <p className="campo__error">{errorDe(error, 'hallazgos')}</p>}
      </div>
      <div className="campo">
        <label htmlFor={idConclusion}>Interpretación</label>
        <textarea id={idConclusion} rows={3} value={conclusion} disabled={sinLlegar} onChange={(e) => setConclusion(e.target.value)} />
        {errorDe(error, 'conclusion') && <p className="campo__error">{errorDe(error, 'conclusion')}</p>}
      </div>
      <p className="nota__pie">{AL_FIRMAR}</p>

      {sinPacs && (
        <div className="informe__alterno" role="alert">
          <div>
            <p className="informe__alterno-titulo">Estado alterno: No se pudo conectar con el PACS</p>
            <p>Las imágenes no están disponibles.</p>
          </div>
          <button type="button" className="boton boton--secundario" onClick={alReintentar}>
            Reintentar
          </button>
        </div>
      )}

      {general && (
        <p className="aviso-error" role="alert">
          {general}
        </p>
      )}
      <button
        type="button"
        className="boton boton--primario informe__firmar"
        disabled={sinLlegar || sinAdquirir || sinPacs || firmar.isPending}
        title={
          sinPacs
            ? 'Sin imágenes no se puede firmar: reintenta la conexión con el PACS.'
            : sinAdquirir
              ? 'Primero adquiere las imágenes en la agenda de hoy.'
              : undefined
        }
        onClick={() => firmar.mutate(texto, { onSuccess: () => borrarBorradorLocal(clave) })}
      >
        Firmar informe
      </button>
    </aside>
  )
}

/** Especialista · Estudio de imagen: visor y informe a pantalla completa (mockup 08). */
export function PaginaEstudioImagen() {
  const [parametros] = useSearchParams()
  const orden = Number(parametros.get('orden')) || null
  const estudio = useEstudio(orden)
  const sesion = useSesion()

  if (orden === null) {
    return (
      <p className="aviso-error" role="alert">
        Elige un estudio en tu <Link to="/imagen/agenda">agenda de hoy</Link>.
      </p>
    )
  }
  if (estudio.isError) {
    return <EstadoError codigo={estudio.error instanceof ApiError ? estudio.error.codigo : 'ERROR_INTERNO'} />
  }
  if (!estudio.data) return <p className="cargando">Cargando…</p>

  const e = estudio.data
  return (
    <div className="estudio">
      <header className="estudio__cabecera">
        <Marca version="compacta" ancho={130} />
        <div className="estudio__titulo">
          <h1>
            {e.paciente} · {e.estudio}
          </h1>
          <p>
            Exp. {e.expediente} · Orden {e.folio} · Solicita {e.medico}
            {e.sala && ` · Sala ${e.sala}`}
          </p>
        </div>
        <div className="estudio__usuario">
          <p>
            {sesion.data?.nombre}
            {sesion.data && ` · ${NOMBRE_ROL[sesion.data.rol]}`}
          </p>
          <Link to="/imagen/agenda">← Agenda de estudios</Link>
        </div>
      </header>
      {e.prioridad === 'URGENTE' && <BandaUrgencia motivo={e.motivoUrgencia} />}
      <ContenidoEstudio estudio={e} />
    </div>
  )
}

function ContenidoEstudio({ estudio }: { estudio: VistaEstudio }) {
  const series = useSeries(estudio.ordenId)
  const sinPacs = series.isError
  return (
    <div className="estudio__cuerpo">
      <section className="estudio__visor" aria-label="Imágenes del estudio">
        {series.data && series.data.series.length > 0 && (
          <Visor
            orden={estudio.ordenId}
            series={series.data.series}
            rotulo={rotulo(estudio)}
            fuente={esMayaMain() ? urlDeEjemplo(estudio.modalidad) : undefined}
          />
        )}
        {esMayaMain() && series.data && series.data.series.length > 0 && (
          <p className="estudio__nota">Adquisición simulada: imágenes de ejemplo, no diagnósticas. Con el PACS conectado se verán las del equipo.</p>
        )}
        {esMayaMain() && series.data && series.data.series.length === 0 && (
          <p className="estudio__sin-imagenes">Aún no se adquieren las imágenes: usa «Adquirir imágenes» en la agenda de hoy.</p>
        )}
        {series.data && estudio.enlaceVisor && (
          <p>
            <a className="boton boton--secundario" href={estudio.enlaceVisor} target="_blank" rel="noreferrer">
              Abrir imágenes en el visor del PACS
            </a>
          </p>
        )}
        {series.isPending && <p className="cargando">Conectando con el PACS…</p>}
        {sinPacs && <p className="estudio__sin-imagenes">Imágenes no disponibles: no se pudo conectar con el PACS.</p>}
      </section>
      <Informe key={estudio.informe?.estado ?? 'nuevo'} estudio={estudio} sinPacs={sinPacs} alReintentar={() => void series.refetch()} />
    </div>
  )
}
