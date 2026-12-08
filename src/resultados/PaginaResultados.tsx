import { useEffect, useId, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Visor } from '../gabinete/Visor'
import { seriesDeEjemplo, urlDeEjemplo } from '../gabinete/imagenesEjemplo'
import { BuscadorPacientes } from '../pacientes/BuscadorPacientes'
import { esMayaMain } from '../shared/api/backend'
import { BuscadorDiagnostico } from '../consulta/BuscadorDiagnostico'
import {
  textoDiagnostico,
  textoDiagnosticoCompleto,
  useAgregarAdenda,
  useNotasDePaciente,
  useRegistrarDiagnosticoFinal,
  usaCorreccion,
  type Diagnostico,
  type VistaNota,
} from '../consulta/api'
import { fechaHora } from '../laboratorio/api'
import { Insignia } from '../laboratorio/Insignia'
import { TablaResultados } from '../laboratorio/TablaResultados'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { nombreAbreviado } from '../shared/texto'
import {
  estadoPendiente,
  resumenValores,
  useAvisos,
  useMarcarLeidos,
  useResultados,
  type EstudioResultado,
  type SolicitudResultados,
} from './api'
import '../enfermeria/enfermeria.css'
import '../consulta/consulta.css'
import '../laboratorio/laboratorio.css'
import '../solicitud/solicitud.css'
import './resultados.css'

const fecha = (iso: string) => fechaHora(iso).slice(0, 10)


/**
 * Imágenes del estudio de imagenología en el informe (Angie, 08/12: «no muestra las imágenes»). Mientras la adquisición
 * es simulada son las de ejemplo de su modalidad; con el PACS serán las del equipo.
 */
function ImagenesDelEstudio({ e }: { e: EstudioResultado }) {
  const series = useQuery({ queryKey: ['imagenes-ejemplo', e.modalidad], queryFn: () => seriesDeEjemplo(e.modalidad!), staleTime: Infinity })
  if (!series.data || series.data.length === 0) return null
  return (
    <section className="resultado__imagenes" aria-label={`Imágenes de ${e.estudio}`}>
      <Visor orden={e.ordenId} series={series.data} rotulo={e.estudio} fuente={urlDeEjemplo(e.modalidad!)} />
      <p className="tabla__secundario">Imágenes de ejemplo, no diagnósticas: cuando se conecte el PACS se verán las del equipo.</p>
    </section>
  )
}

function TarjetaEstudio({ e }: { e: EstudioResultado }) {
  const [completo, setCompleto] = useState(false)
  const anormal = e.resultados.some((r) => r.estado !== 'NORMAL')
  return (
    <article className="tarjeta resultado" aria-label={e.estudio}>
      <div className="resultado__cabecera">
        <h3>{e.estudio}</h3>
        {e.validado ? (
          <Insignia texto={e.tipo === 'IMAGEN' ? 'Informe firmado' : 'Validado y firmado'} tono="exito" />
        ) : (
          <Insignia texto={estadoPendiente(e)} tono="aviso" />
        )}
      </div>
      <p className="tabla__secundario">
        {e.folio}
        {e.validado && e.validadoEn && ` · ${e.validadoPor} · ${fechaHora(e.validadoEn)}`}
      </p>
      {e.resultados.length > 0 && (
        <p className={anormal ? 'resultado__resumen resultado__resumen--fuera' : 'resultado__resumen'}>{resumenValores(e.resultados)}</p>
      )}
      {e.conclusion && <p className="resultado__resumen">Interpretación: {e.conclusion}</p>}
      {e.observaciones && <p>Evento: {e.observaciones}</p>}
      {e.motivoNoRealizado && (
        <p className="resultado__no-realizado">
          {e.motivoNoRealizado}. Regresó a ti: si aún lo necesitas, haz una nueva solicitud desde la consulta.
        </p>
      )}
      {e.validado && (e.resultados.length > 0 || e.interpretacion || e.hallazgos) && (
        <button type="button" className="enlace" aria-expanded={completo} onClick={() => setCompleto((v) => !v)}>
          {e.tipo === 'IMAGEN'
            ? completo
              ? 'Ocultar informe completo'
              : 'Ver informe completo'
            : completo
              ? 'Ocultar resultado completo'
              : 'Ver resultado completo'}
        </button>
      )}
      {completo && (
        <div className="resultado__completo">
          {e.resultados.length > 0 && <TablaResultados resultados={e.resultados} />}
          {e.interpretacion && <p>Interpretación del laboratorio: {e.interpretacion}</p>}
          {e.hallazgos && <p>Hallazgos: {e.hallazgos}</p>}
          {e.tipo === 'IMAGEN' && e.modalidad && esMayaMain() && <ImagenesDelEstudio e={e} />}
        </div>
      )}
    </article>
  )
}

/**
 * maya-main: el diagnóstico final de una nota firmada se registra una sola vez, aparte de la nota (no hay adendas ni
 * comentario). Si la nota ya lo trae, solo se muestra.
 */
function DiagnosticoFinalV1({ nota }: { nota: VistaNota }) {
  const registrar = useRegistrarDiagnosticoFinal()
  const [diagnostico, setDiagnostico] = useState<Diagnostico | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (nota.diagnosticoFinal) {
    return (
      <section className="tarjeta resultados__final" aria-label="Diagnóstico final">
        <h3 className="seccion__titulo">Diagnóstico final</h3>
        <p className="tabla__secundario">
          {textoDiagnosticoCompleto(nota.diagnosticoFinal)}
          {nota.diagnosticoFinalRegistrado &&
            ` — ${nota.diagnosticoFinalRegistrado.medico}, ${fechaHora(nota.diagnosticoFinalRegistrado.fecha)}`}
        </p>
      </section>
    )
  }
  const guardar = () => {
    if (!diagnostico) return setError('Elige el diagnóstico del catálogo.')
    setError(null)
    registrar.mutate({ notaId: nota.id, diagnostico })
  }
  return (
    <section className="tarjeta resultados__final" aria-label="Diagnóstico final">
      <h3 className="seccion__titulo">Diagnóstico final</h3>
      <BuscadorDiagnostico
        etiqueta="Diagnóstico final"
        nombreBusqueda="Buscar diagnóstico final"
        valor={diagnostico}
        error={error ?? undefined}
        alCambiar={setDiagnostico}
      />
      {registrar.isError && <p className="aviso-error" role="alert">{registrar.error.message}</p>}
      <div className="solicitud__pie">
        <p className="nota__pie">La nota firmada no cambia: el diagnóstico final se registra aparte, una sola vez.</p>
        <button type="button" className="boton boton--primario" disabled={registrar.isPending} onClick={guardar}>
          Registrar diagnóstico final
        </button>
      </div>
    </section>
  )
}

function DiagnosticoFinal({ nota, provisional }: { nota: VistaNota; provisional: boolean }) {
  if (usaCorreccion()) return <DiagnosticoFinalV1 nota={nota} />
  return <DiagnosticoFinalAdenda nota={nota} provisional={provisional} />
}

function DiagnosticoFinalAdenda({ nota, provisional }: { nota: VistaNota; provisional: boolean }) {
  const adenda = useAgregarAdenda()
  const [diagnostico, setDiagnostico] = useState<Diagnostico | null>(null)
  const [comentario, setComentario] = useState('')
  const [error, setError] = useState<string | null>(null)
  const id = useId()

  const guardar = () => {
    if (!diagnostico) return setError('Elige el diagnóstico del catálogo.')
    setError(null)
    const tipo = provisional ? 'provisional' : 'definitivo'
    const texto = `Diagnóstico final (${tipo}): ${textoDiagnostico(diagnostico)}.${comentario.trim() ? ` ${comentario.trim()}` : ''}`
    adenda.mutate(
      { notaId: nota.id, texto },
      {
        onSuccess: () => {
          setDiagnostico(null)
          setComentario('')
        },
      },
    )
  }

  const registrados = nota.adendas.filter((a) => a.texto.startsWith('Diagnóstico final'))
  return (
    <section className="tarjeta resultados__final" aria-label="Diagnóstico final">
      <h3 className="seccion__titulo">Diagnóstico final</h3>
      {registrados.map((a) => (
        <p key={a.fecha} className="tabla__secundario">
          {a.texto} — {a.autor}, {fechaHora(a.fecha)}
        </p>
      ))}
      <BuscadorDiagnostico
        etiqueta={provisional ? 'Diagnóstico provisional' : 'Diagnóstico final'}
        nombreBusqueda="Buscar diagnóstico final"
        valor={diagnostico}
        error={error ?? undefined}
        alCambiar={setDiagnostico}
      />
      <div className="campo">
        <label htmlFor={id}>Comentario (opcional)</label>
        <textarea id={id} rows={2} value={comentario} onChange={(e) => setComentario(e.target.value)} />
      </div>
      {adenda.isError && <p className="aviso-error" role="alert">{adenda.error.message}</p>}
      {adenda.isSuccess && <p className="nota__guardado" role="status">Diagnóstico agregado a la nota como adenda.</p>}
      <div className="solicitud__pie">
        <p className="nota__pie">La nota ya está firmada: el diagnóstico se agrega como adenda.</p>
        <button type="button" className="boton boton--primario" disabled={adenda.isPending} onClick={guardar}>
          Agregar diagnóstico a la nota
        </button>
      </div>
    </section>
  )
}

function GrupoSolicitud({ s, notas }: { s: SolicitudResultados; notas: VistaNota[] }) {
  const faltan = s.estudios.filter((e) => !e.validado)
  const nota = notas.find((n) => n.citaId === s.citaId)
  return (
    <section className="resultados__grupo" aria-label={`Solicitud del ${fecha(s.solicitadaEn)}`}>
      <h2 className="seccion__titulo">
        Solicitud del {fecha(s.solicitadaEn)} · Presuntivo {textoDiagnostico(s.diagnosticoPresuntivo)}
      </h2>
      {s.preguntaClinica && <p className="tabla__secundario">¿Qué necesitas saber? {s.preguntaClinica}</p>}
      <div className="resultados__tarjetas">
        {s.estudios.map((e) => (
          <TarjetaEstudio key={e.ordenId} e={e} />
        ))}
      </div>
      {faltan.length > 0 && (
        <div className="banda banda--info">
          <div>
            <p className="banda__titulo">
              Falta {faltan.length} {faltan.length === 1 ? 'estudio' : 'estudios'}: {faltan.map((e) => e.estudio.toLowerCase()).join(', ')}
            </p>
            <p>Puedes cerrar con un diagnóstico provisional y actualizarlo cuando llegue el resultado.</p>
          </div>
        </div>
      )}
      {nota ? (
        <DiagnosticoFinal nota={nota} provisional={faltan.length > 0} />
      ) : (
        <p className="nota__pie">Firma la nota de esa consulta para registrar el diagnóstico final.</p>
      )}
    </section>
  )
}

function ResultadosPaciente({ pacienteId }: { pacienteId: number }) {
  const resultados = useResultados(pacienteId)
  const notas = useNotasDePaciente(pacienteId)
  const marcar = useMarcarLeidos()
  const { mutate } = marcar

  useEffect(() => {
    mutate(pacienteId)
  }, [pacienteId, mutate])

  if (resultados.isError) {
    return <EstadoError codigo={resultados.error instanceof ApiError ? resultados.error.codigo : 'ERROR_INTERNO'} />
  }
  if (!resultados.data) return <p className="cargando">Cargando…</p>

  const { paciente, solicitudes } = resultados.data
  return (
    <div className="resultados">
      <header className="encabezado">
        <p className="encabezado__ruta">
          <Link to={`/medico/expediente?paciente=${pacienteId}`}>Expediente {paciente.numeroExpediente}</Link> › Resultados
        </p>
        <h1>{nombreAbreviado(paciente.nombreCompleto)} · Resultados</h1>
      </header>
      {solicitudes.length === 0 && <p className="tarjeta tarjeta__vacio">El paciente no tiene estudios solicitados.</p>}
      {solicitudes.map((s) => (
        <GrupoSolicitud key={s.solicitudId} s={s} notas={notas.data ?? []} />
      ))}
      <div>
        <Link className="boton boton--primario" to="/medico/resultados">
          Regresar
        </Link>
      </div>
    </div>
  )
}

function BandejaAvisos() {
  const avisos = useAvisos()
  const navegar = useNavigate()
  const porPaciente = new Map<number, { paciente: string; expediente: string; textos: string[] }>()
  for (const a of avisos.data ?? []) {
    const g = porPaciente.get(a.pacienteId) ?? { paciente: a.paciente, expediente: a.expediente, textos: [] }
    g.textos.push(a.texto)
    porPaciente.set(a.pacienteId, g)
  }
  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Consultorio</p>
        <h1>Resultados nuevos</h1>
        <p className="encabezado__subtitulo">Resultados validados por el laboratorio e informes de imagen de los estudios que solicitaste.</p>
      </header>
      <section className="tarjeta" aria-label="Buscar resultados de un paciente">
        <BuscadorPacientes textoAccion="Ver resultados" alSeleccionar={(p) => navegar(`/medico/resultados?paciente=${p.id}`)} />
      </section>
      <section className="tarjeta tarjeta--tabla" aria-label="Resultados nuevos">
        {avisos.isSuccess && porPaciente.size === 0 && (
          <p className="tarjeta__vacio">
            No hay resultados nuevos. Para ver todo el historial, usa <Link to="/medico/expediente">Consultar expediente</Link>.
          </p>
        )}
        {porPaciente.size > 0 && (
          <table className="tabla tabla--plana">
            <tbody>
              {[...porPaciente].map(([id, g]) => (
                <tr key={id}>
                  <td>
                    <span className="tabla__principal">{g.paciente}</span>
                    <span className="tabla__secundario">Exp. {g.expediente}</span>
                  </td>
                  <td>{g.textos.join(' · ')}</td>
                  <td className="tabla__acciones">
                    <Link className="boton boton--secundario" to={`/medico/resultados?paciente=${id}`}>
                      Ver resultados
                    </Link>
                    <Link className="boton boton--secundario" to={`/medico/expediente?paciente=${id}`}>
                      Consultar expediente
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}

/** Médico · Resultados nuevos y resultados de un paciente con diagnóstico final (pantalla 10). */
export function PaginaResultados() {
  const [parametros] = useSearchParams()
  const pacienteId = Number(parametros.get('paciente')) || null
  return pacienteId === null ? <BandejaAvisos /> : <ResultadosPaciente key={pacienteId} pacienteId={pacienteId} />
}
