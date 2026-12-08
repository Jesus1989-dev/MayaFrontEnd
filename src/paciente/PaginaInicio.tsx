import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import {
  urlIcs,
  urlIcsEstudio,
  urlPdf,
  useExpediente,
  useInicio,
  type ExpedientePortal,
  type PacientePortal,
  type ProximaCita,
  type ResultadoPortal,
} from './api'
import { eventoDeCita, eventoDeEstudio, fechaCita, fechaCorta } from './calendario'
import { esMayaMain } from '../shared/api/backend'
import { HojaCalendario } from './HojaCalendario'
import { abrirPdf } from './nativo'
import { IconoCampana } from '../shared/iconos/IconoCampana'

const primerNombre = (nombre: string) => nombre.split(' ')[0]

/** "Ver expediente de": Yo / Santiago · 9 años (mockup 10b). */
function Selector({ expedientes, actual, alElegir }: { expedientes: PacientePortal[]; actual: number; alElegir: (id: number) => void }) {
  return (
    <section aria-label="Ver expediente de">
      <p className="portal__etiqueta">Ver expediente de</p>
      <div className="selector">
        {expedientes.map((e) => (
          <button
            key={e.pacienteId}
            type="button"
            aria-pressed={e.pacienteId === actual}
            className={e.pacienteId === actual ? 'selector__opcion selector__opcion--activa' : 'selector__opcion'}
            onClick={() => alElegir(e.pacienteId)}
          >
            <span className="selector__avatar" aria-hidden="true">
              {e.iniciales}
            </span>
            <span>
              <span className="selector__nombre">{e.relacion === 'YO' ? 'Yo' : `${primerNombre(e.nombre)} · ${e.edad} años`}</span>
              <span className="selector__detalle">{e.relacion === 'YO' ? e.nombre.split(' ').slice(0, 2).join(' ') : 'Eres su tutor(a)'}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

function TarjetaCita({ cita, deQuien }: { cita: ProximaCita; deQuien: string | null }) {
  const [calendario, setCalendario] = useState(false)
  return (
    <section className="portal-tarjeta" aria-label="Próxima cita">
      <p className="portal__etiqueta portal__etiqueta--acento">Próxima cita{deQuien ? ` de ${deQuien}` : ''}</p>
      <h2 className="cita__fecha">{fechaCita(cita.inicio)}</h2>
      <p className="portal__subtitulo">
        {cita.medico}
        {cita.especialidad && deQuien ? ` · ${cita.especialidad}` : ''}
        {cita.consultorio ? ` · ${cita.consultorio}` : ''}
      </p>
      <div className="cita__acciones">
        <button type="button" className="boton boton--contorno" onClick={() => setCalendario(true)}>
          Agregar al calendario
        </button>
        <Link to="/notificaciones" className="boton boton--primario cita__campana" aria-label="Recordatorios y notificaciones">
          <IconoCampana />
        </Link>
      </div>
      {/* Sin "Confirmar asistencia": producto lo quitó también de esta tarjeta (03/12). */}
      {calendario && (
        <HojaCalendario
          evento={eventoDeCita(cita)}
          urlIcs={urlIcs(cita.citaId, cita.pacienteId)}
          archivo={`cita-${cita.citaId}.ics`}
          alCerrar={() => setCalendario(false)}
        />
      )}
    </section>
  )
}

/** Un estudio programado que todavía no llega su hora se puede agregar al calendario (solo maya-main). */
function porVenir(r: ResultadoPortal, ahora: number): r is ResultadoPortal & { programadoPara: string } {
  return esMayaMain() && r.estado === 'EN_PROCESO' && !!r.programadoPara && new Date(r.programadoPara).getTime() > ahora
}

function TarjetaResultado({ r, pacienteId, alFallar }: { r: ResultadoPortal; pacienteId: number; alFallar: () => void }) {
  const [abriendo, setAbriendo] = useState(false)
  const [calendario, setCalendario] = useState(false)
  const [ahora] = useState(() => Date.now())
  if (r.estado === 'EN_PROCESO') {
    return (
      <article className="portal-tarjeta portal-tarjeta--pendiente" aria-label={r.estudio}>
        <div className="resultado-portal__cabecera">
          <h3>{r.estudio}</h3>
          <span className="estado estado--proceso">{porVenir(r, ahora) ? 'Programado' : 'En proceso'}</span>
        </div>
        <p className="portal__subtitulo">{r.resumen}</p>
        {porVenir(r, ahora) && (
          <>
            <button type="button" className="boton boton--contorno portal__boton" onClick={() => setCalendario(true)}>
              Agregar al calendario
            </button>
            {calendario && (
              <HojaCalendario
                evento={eventoDeEstudio(r)}
                urlIcs={urlIcsEstudio(pacienteId, r.tipo, r.ordenId)}
                archivo={`estudio-${r.tipo.toLowerCase()}-${r.ordenId}.ics`}
                esEstudio
                alCerrar={() => setCalendario(false)}
              />
            )}
          </>
        )}
      </article>
    )
  }
  // Como el mockup: el laboratorio se visualiza en pantalla; el informe de imagen se descarga.
  const descargar = r.tipo === 'IMAGEN'
  return (
    <article className="portal-tarjeta" aria-label={r.estudio}>
      <div className="resultado-portal__cabecera">
        <h3>{r.estudio}</h3>
        <span className="estado estado--disponible">Disponible</span>
      </div>
      <p className="portal__subtitulo">
        {r.fecha && `${fechaCorta(r.fecha)} · `}
        {r.resumen}
      </p>
      <button
        type="button"
        className="boton boton--secundario portal__boton"
        disabled={abriendo}
        onClick={async () => {
          setAbriendo(true)
          const ok = await abrirPdf(urlPdf(pacienteId, r.ordenId, descargar, r.tipo), `${r.estudio}.pdf`, descargar)
          setAbriendo(false)
          if (!ok) alFallar()
        }}
      >
        {descargar ? 'Descargar PDF' : 'Visualizar PDF'}
      </button>
    </article>
  )
}

function Expediente({ e }: { e: ExpedientePortal }) {
  const [falloPdf, setFalloPdf] = useState(false)
  const tutor = e.paciente.relacion === 'TUTOR'
  const nombre = primerNombre(e.paciente.nombre)
  return (
    <>
      {e.proximaCita ? (
        <TarjetaCita cita={e.proximaCita} deQuien={tutor ? nombre : null} />
      ) : (
        <section className="portal-tarjeta" aria-label="Próxima cita">
          <p className="portal__etiqueta portal__etiqueta--acento">Próxima cita</p>
          <p className="portal__subtitulo">No tienes citas programadas.</p>
        </section>
      )}

      <h2 className="portal__seccion">{tutor ? `Resultados de ${nombre}` : 'Mis resultados'}</h2>
      {!e.portalActivo && (
        <p className="portal-tarjeta portal__subtitulo">Por ahora el hospital no muestra resultados en el portal.</p>
      )}
      {e.portalActivo && e.resultados.length === 0 && <p className="portal__subtitulo">Aún no hay estudios.</p>}
      {e.resultados.map((r) => (
        <TarjetaResultado
          key={`${r.tipo}-${r.ordenId}`}
          r={r}
          pacienteId={e.paciente.pacienteId}
          alFallar={() => setFalloPdf(true)}
        />
      ))}
      {falloPdf && (
        <div className="portal__alerta" role="alert">
          <p className="portal__alerta-titulo">No se pudo descargar el PDF</p>
          <p>Revisa tu conexión e intenta de nuevo.</p>
        </div>
      )}
      {tutor && (
        <aside className="portal__nota-tutor">
          <p className="portal__nota-titulo">Acceso como tutor(a)</p>
          <p>
            Cada consulta queda en la bitácora. El acceso termina cuando {nombre} cumpla 18 años o si la institución retira
            la tutela.
          </p>
        </aside>
      )}
    </>
  )
}

/** Portal · Mis resultados y citas (mockup 11) y cuenta del tutor (mockup 10b). */
export function PaginaInicio() {
  const inicio = useInicio()
  const [parametros, setParametros] = useSearchParams()
  const expedientes = inicio.data?.expedientes ?? []
  const elegido = Number(parametros.get('expediente')) || expedientes[0]?.pacienteId || null
  const expediente = useExpediente(elegido)

  const error = inicio.error ?? expediente.error
  if (error) {
    return (
      <EstadoError
        codigo={error instanceof ApiError ? error.codigo : 'ERROR_INTERNO'}
        folio={error instanceof ApiError ? (error.datos.folio as string | undefined) : undefined}
        rutaInicio="/inicio"
        rutaLogin="/entrar"
        rutaBusqueda="/inicio"
      />
    )
  }
  if (inicio.isSuccess && expedientes.length === 0) {
    return <p className="portal__subtitulo">Tu cuenta no tiene expedientes vinculados. Pide ayuda en recepción.</p>
  }
  if (!expediente.data || elegido === null) return <p className="cargando">Cargando…</p>

  return (
    <div className="portal__pila">
      {expedientes.length > 1 && (
        <Selector expedientes={expedientes} actual={elegido} alElegir={(id) => setParametros({ expediente: String(id) })} />
      )}
      <Expediente key={elegido} e={expediente.data} />
    </div>
  )
}
