import { Descarga } from '../shared/api/Descarga'
import { esMayaMain } from '../shared/api/backend'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { nombreAbreviado } from '../shared/texto'
import {
  diaLargo,
  horaCorta,
  urlPdfHistorial,
  useBuscarPacientes,
  useHistorial,
  type EventoBitacora,
} from './api'
import '../enfermeria/enfermeria.css'
import './auditoria.css'

const FECHA_HORA = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

const fechaHoraLarga = (iso: string) => FECHA_HORA.format(new Date(iso)).replace(',', '')

function titulo(e: EventoBitacora) {
  if (e.tipo === 'NOTA_MODIFICADA') return 'Modificación de la nota SOAP'
  if (e.resultado === 'DENEGADO') return `Acceso denegado · ${e.recurso}`
  return `${e.accionEtiqueta} · ${e.recurso}`
}

function tituloFila(e: EventoBitacora) {
  if (e.tipo === 'NOTA_MODIFICADA') return 'Modificación · Nota SOAP'
  if (e.resultado === 'DENEGADO') return `Acceso denegado · ${e.recurso.replace(' de laboratorio', '')}`
  return `${e.accionEtiqueta} · ${e.recurso}`
}

/** El campo que cambió, a partir del detalle «Campo «P · Plan» · nota 12». */
const campo = (e: EventoBitacora) => e.detalle?.match(/Campo «([^»]+)»/)?.[1]

/** Auditoría · Historial de un expediente (mockup 14): quién lo consultó o modificó, cuándo y desde dónde. */
export function PaginaHistorial() {
  const [parametros, setParametros] = useSearchParams()
  const pacienteId = parametros.get('paciente') ? Number(parametros.get('paciente')) : null
  return pacienteId === null ? (
    <BuscarExpediente alElegir={(id) => setParametros({ paciente: String(id) })} />
  ) : (
    <Historial pacienteId={pacienteId} alCambiar={() => setParametros({})} />
  )
}

function BuscarExpediente({ alElegir }: { alElegir: (id: number) => void }) {
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const resultados = useBuscarPacientes(q)
  return (
    <div className="auditoria">
      <header className="encabezado">
        <p className="encabezado__ruta">Auditoría › Historial por expediente</p>
        <h1>Historial por expediente</h1>
        <p className="encabezado__subtitulo">Quién consultó o modificó un expediente, cuándo y desde dónde.</p>
      </header>
      <form
        className="tarjeta auditoria__buscar"
        onSubmit={(e) => {
          e.preventDefault()
          setQ(texto.trim())
        }}
      >
        <label className="campo">
          Expediente, CURP o nombre
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej. 000482" />
        </label>
        <button type="submit" className="boton boton--primario">
          Buscar
        </button>
      </form>
      {resultados.data && resultados.data.length === 0 && <p className="tarjeta__vacio">No encontramos ese expediente.</p>}
      {resultados.data && resultados.data.length > 0 && (
        <ul className="tarjeta auditoria__resultados" aria-label="Expedientes encontrados">
          {resultados.data.map((p) => (
            <li key={p.id}>
              <button type="button" className="auditoria__paciente" onClick={() => alElegir(p.id)}>
                <span className="tabla__principal">{p.nombre}</span>
                <span className="tabla__secundario">
                  Expediente {p.expediente} · {p.curp}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Historial({ pacienteId, alCambiar }: { pacienteId: number; alCambiar: () => void }) {
  const historial = useHistorial(pacienteId)
  const [elegido, setElegido] = useState<number | null>(null)

  if (historial.isError) {
    return <EstadoError codigo={historial.error instanceof ApiError ? historial.error.codigo : 'ERROR_INTERNO'} />
  }
  if (!historial.data) return <p className="cargando">Cargando historial…</p>

  const { paciente, integra, eventos } = historial.data
  const actual =
    eventos.find((e) => e.id === elegido) ?? eventos.find((e) => e.antes !== null || e.despues !== null) ?? eventos[0]
  const dias = new Map<string, EventoBitacora[]>()
  for (const e of eventos) {
    const dia = diaLargo(e.fechaHora)
    dias.set(dia, [...(dias.get(dia) ?? []), e])
  }

  return (
    <div className="auditoria">
      <header className="auditoria__encabezado">
        <div className="encabezado">
          <p className="encabezado__ruta">
            Auditoría › Expediente {paciente.expediente}{' '}
            <button type="button" className="enlace" onClick={alCambiar}>
              (buscar otro)
            </button>
          </p>
          <h1>{nombreAbreviado(paciente.nombre)} · Historial</h1>
          <p className="encabezado__subtitulo">Quién consultó o modificó este expediente, cuándo y desde dónde.</p>
        </div>
        {integra ? (
          <span className="auditoria__integridad">✓ Bitácora íntegra: sin alteraciones</span>
        ) : (
          <span className="auditoria__integridad auditoria__integridad--rota" role="alert">
            Bitácora alterada: la cadena de huellas no coincide
          </span>
        )}
      </header>

      {eventos.length === 0 ? (
        <p className="tarjeta tarjeta__vacio">Este expediente aún no tiene eventos en la bitácora.</p>
      ) : (
        <div className="auditoria__historial">
          <section className="tarjeta tarjeta--tabla" aria-label="Eventos del expediente">
            {[...dias.entries()].map(([dia, lista]) => (
              <div key={dia}>
                <h2 className="auditoria__dia">{dia}</h2>
                <ul className="auditoria__linea">
                  {lista.map((e) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        aria-pressed={actual?.id === e.id}
                        className={`auditoria__evento${actual?.id === e.id ? ' auditoria__evento--activo' : ''}${
                          e.resultado === 'DENEGADO' ? ' auditoria__evento--denegado' : ''
                        }`}
                        onClick={() => setElegido(e.id)}
                      >
                        <span className="auditoria__hora">{horaCorta(e.fechaHora)}</span>
                        <span>
                          <span className="auditoria__evento-titulo">{tituloFila(e)}</span>
                          <span className="tabla__secundario">
                            {e.usuario} · {e.rol}
                            {e.resultado === 'DENEGADO' ? ' · sin permiso' : ''}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          {actual && (
            <section className="tarjeta auditoria__detalle" aria-label="Detalle del evento">
              <h2>{titulo(actual)}</h2>
              <dl className="auditoria__datos">
                <div>
                  <dt>Usuario</dt>
                  <dd>{actual.usuario}</dd>
                </div>
                <div>
                  <dt>Fecha y hora</dt>
                  <dd>{fechaHoraLarga(actual.fechaHora)}</dd>
                </div>
                <div>
                  <dt>Equipo / IP</dt>
                  <dd>{[actual.equipo, actual.ip].filter(Boolean).join(' · ') || '—'}</dd>
                </div>
                <div>
                  <dt>{actual.tipo === 'NOTA_MODIFICADA' ? 'Estado de la nota' : 'Resultado'}</dt>
                  <dd>{actual.tipo === 'NOTA_MODIFICADA' ? 'Borrador (sin firma)' : actual.resultadoEtiqueta}</dd>
                </div>
              </dl>
              {campo(actual) && <p className="auditoria__campo">Campo «{campo(actual)}»</p>}
              {(actual.antes !== null || actual.despues !== null) && (
                <>
                  <div className="auditoria__cambio auditoria__cambio--antes">
                    <p className="auditoria__cambio-titulo">Antes</p>
                    <p>{actual.antes ?? '(vacío)'}</p>
                  </div>
                  <div className="auditoria__cambio auditoria__cambio--despues">
                    <p className="auditoria__cambio-titulo">Después</p>
                    <p>{actual.despues ?? '(vacío)'}</p>
                  </div>
                </>
              )}
              {!campo(actual) && actual.detalle && <p className="auditoria__nota">{actual.detalle}</p>}
              <p className="auditoria__nota">
                {esMayaMain()
                  ? 'Las notas firmadas no se modifican: se corrigen con una nota de corrección, que aparece con su propio evento.'
                  : 'Los cambios en notas firmadas no se registran como modificación: se guardan como adenda con su propio evento.'}
              </p>
              <Descarga className="boton boton--secundario" url={urlPdfHistorial(paciente.id)} nombre={`historial-${paciente.expediente}.pdf`}>
                Exportar historial del expediente (PDF)
              </Descarga>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
