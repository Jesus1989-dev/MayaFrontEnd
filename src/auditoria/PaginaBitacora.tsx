import { Descarga } from '../shared/api/Descarga'
import { useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { ACCIONES, fechaHoraCorta, hoyIso, urlCsv, useBitacora, type Accion, type EventoBitacora, type Filtros } from './api'
import '../enfermeria/enfermeria.css'
import './auditoria.css'

const CLASE_RESULTADO: Record<EventoBitacora['resultado'], string> = {
  PERMITIDO: 'resultado--permitido',
  DENEGADO: 'resultado--denegado',
  FALLIDO: 'resultado--fallido',
  BLOQUEADO: 'resultado--fallido',
}

/**
 * El equipo llega como User-Agent completo («Mozilla/5.0 (Windows NT 10.0; …)»), que no cabe en la
 * columna. Se recorta el nombre del equipo pero la IP se conserva siempre; el texto completo va en el
 * `title` de la celda. El estado completo está en el CSV.
 */
const EQUIPO_MAX = 22

function equipoDe(e: EventoBitacora): string {
  const equipo = e.equipo && e.equipo.length > EQUIPO_MAX ? `${e.equipo.slice(0, EQUIPO_MAX).trimEnd()}…` : e.equipo
  return [equipo, e.ip].filter(Boolean).join(' · ') || '—'
}

function equipoCompleto(e: EventoBitacora): string {
  return [e.equipo, e.ip].filter(Boolean).join(' · ') || '—'
}

/**
 * Deja cortar «ConfiguracionPortal/1» antes de una mayúscula. Sin esto, `overflow-wrap: anywhere`
 * partía la palabra a media sílaba («ConfiguracionPo / rtal/1»).
 */
const conCortes = (texto: string) => texto.replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, '$1\u200b$2')

/** Auditoría · Bitácora general (mockup 13): quién hizo qué, sobre qué expediente, desde dónde y con qué resultado. */
export function PaginaBitacora() {
  const { pathname } = useLocation()
  const [borrador, setBorrador] = useState<Filtros>({ desde: hoyIso(-6), hasta: hoyIso(), usuario: '', accion: '', expediente: '' })
  const [filtros, setFiltros] = useState<Filtros>(borrador)
  const consulta = useBitacora(filtros)

  if (consulta.isError) {
    return <EstadoError codigo={consulta.error instanceof ApiError ? consulta.error.codigo : 'ERROR_INTERNO'} />
  }

  const aplicar = (e: FormEvent) => {
    e.preventDefault()
    setFiltros({ ...borrador })
  }
  const datos = consulta.data
  const revisando = filtros.usuarioId !== undefined
  // maya-main devuelve una alerta por cada detección, con el mismo texto por usuario: en la pantalla
  // se muestra una por usuario (la más reciente) en vez de 20 banners repetidos.
  const alertas = datos ? datos.alertas.filter((a, i, todas) => todas.findIndex((x) => x.usuarioId === a.usuarioId) === i) : []

  return (
    <div className="auditoria">
      <header className="auditoria__encabezado">
        <div className="encabezado">
          <p className="encabezado__ruta">{pathname.startsWith('/admin') ? 'Administración › Bitácora' : 'Auditoría › Bitácora'}</p>
          <h1>Bitácora de accesos y cambios</h1>
          <p className="encabezado__subtitulo">Registro inalterable: no se puede editar ni borrar desde la aplicación.</p>
        </div>
        <Descarga className="boton boton--secundario" url={urlCsv(filtros)} nombre="bitacora.csv">
          Exportar CSV
        </Descarga>
      </header>

      <form className="tarjeta auditoria__filtros" onSubmit={aplicar} aria-label="Filtros de la bitácora">
        <fieldset className="campo auditoria__periodo">
          <legend>Periodo</legend>
          <div>
            <input
              type="date"
              aria-label="Desde"
              value={borrador.desde}
              onChange={(e) => setBorrador({ ...borrador, desde: e.target.value })}
            />
            <span aria-hidden="true">–</span>
            <input
              type="date"
              aria-label="Hasta"
              value={borrador.hasta}
              onChange={(e) => setBorrador({ ...borrador, hasta: e.target.value })}
            />
          </div>
        </fieldset>
        <label className="campo">
          Usuario
          <input
            placeholder="Nombre o correo"
            value={borrador.usuario}
            onChange={(e) => setBorrador({ ...borrador, usuario: e.target.value })}
          />
        </label>
        <label className="campo">
          Acción
          <select value={borrador.accion} onChange={(e) => setBorrador({ ...borrador, accion: e.target.value as Accion | '' })}>
            <option value="">Todas</option>
            {ACCIONES.map((a) => (
              <option key={a.valor} value={a.valor}>
                {a.etiqueta}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Expediente o CURP
          <input
            placeholder="Ej. 000482"
            value={borrador.expediente}
            onChange={(e) => setBorrador({ ...borrador, expediente: e.target.value })}
          />
        </label>
        <button type="submit" className="boton boton--primario">
          Aplicar filtros
        </button>
      </form>

      {!revisando && alertas.length > 0 && (
        <section className="tarjeta auditoria__alertas" aria-label="Actividad inusual">
          <h2 className="tarjeta__titulo">
            Actividad inusual · {alertas.length} {alertas.length === 1 ? 'usuario' : 'usuarios'}
          </h2>
          <ul className="auditoria__lista-alertas">
            {alertas.map((a) => (
              <li key={a.usuarioId} className="auditoria__alerta">
                <div>
                  <p className="auditoria__alerta-titulo">
                    Actividad inusual: {a.denegados} accesos denegados de {a.usuario} en{' '}
                    {a.minutos <= 1 ? '1 minuto' : `${a.minutos} minutos`}
                  </p>
                  {a.pacientes > 0 && (
                    <p>
                      Intentó abrir {a.recurso.toLowerCase()} de{' '}
                      {a.pacientes === 1 ? '1 paciente' : `${a.pacientes} pacientes distintos`} sin permiso para su rol.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  className="enlace auditoria__revisar"
                  onClick={() => setFiltros({ ...filtros, usuarioId: a.usuarioId, resultado: 'DENEGADO' })}
                >
                  Revisar eventos
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {revisando && (
        <p className="auditoria__chip">
          Mostrando solo los accesos denegados de ese usuario.{' '}
          <button
            type="button"
            className="enlace"
            onClick={() => setFiltros({ ...filtros, usuarioId: undefined, resultado: '' })}
          >
            Ver todos los eventos
          </button>
        </p>
      )}

      <section className="tarjeta tarjeta--tabla auditoria__eventos">
        <h2 className="tarjeta__titulo">
          Eventos más recientes{datos ? ` · ${datos.eventos.length}${datos.hayMas ? '+' : ''}` : ''}
        </h2>
        {consulta.isPending ? (
          <p className="tarjeta__vacio">Cargando…</p>
        ) : datos && datos.eventos.length === 0 ? (
          <p className="tarjeta__vacio">No hay eventos con estos filtros.</p>
        ) : (
          <div className="auditoria__tabla-scroll">
            <table className="tabla tabla--plana auditoria__tabla">
              <thead>
                <tr>
                  <th>Fecha y hora</th>
                  <th>Usuario</th>
                  <th>Acción</th>
                  <th>Recurso</th>
                  <th>Expediente</th>
                  <th>Equipo / IP</th>
                  <th>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {datos?.eventos.map((e) => (
                  <tr key={e.id} className={e.resultado === 'DENEGADO' ? 'fila--denegada' : undefined}>
                    <td className="auditoria__fecha">{fechaHoraCorta(e.fechaHora)}</td>
                    <td>
                      <p className="tabla__principal">{e.usuario}</p>
                      <p className="tabla__secundario">{e.rol}</p>
                    </td>
                    <td>{e.accionEtiqueta}</td>
                      <td title={e.detalle ?? undefined}>{conCortes(e.recurso)}</td>
                    <td>{e.expediente ?? '—'}</td>
                    <td className="auditoria__equipo" title={equipoCompleto(e)}>
                      {equipoDe(e)}
                    </td>
                    <td className={`auditoria__resultado ${CLASE_RESULTADO[e.resultado]}`}>{e.resultadoEtiqueta}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {datos?.hayMas && (
          <p className="tarjeta__pie">Se muestran los 200 más recientes. Acota el periodo o exporta a CSV para verlos todos.</p>
        )}
      </section>
    </div>
  )
}
