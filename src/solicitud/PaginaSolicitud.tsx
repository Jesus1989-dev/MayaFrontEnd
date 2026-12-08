import { useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { BuscadorDiagnostico } from '../consulta/BuscadorDiagnostico'
import {
  claveBorradorNota,
  claveDiagnostico,
  presuntivoDeLaConsulta,
  useContextoConsulta,
  useGuardarNota,
  type ContextoConsulta,
  type Diagnostico,
  type VistaNota,
} from '../consulta/api'
import { esMayaMain } from '../shared/api/backend'
import { borrarBorradorLocal, leerBorradorLocal } from '../shared/borradorLocal'
import { useCitasDeHoy } from '../enfermeria/api'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { nombreAbreviado } from '../shared/texto'
import {
  fechaDia,
  resumenOrdenes,
  useEnviarSolicitud,
  useOpcionesSolicitud,
  type Estudio,
  type Opciones,
  type Prioridad,
  type Reciente,
  type VistaSolicitud,
} from './api'
import '../enfermeria/enfermeria.css'
import '../consulta/consulta.css'
import './solicitud.css'

const SIN_DIAGNOSTICO = 'Indica un diagnóstico presuntivo: laboratorio e imagen lo necesitan para interpretar el estudio.'
const SIN_CONFIRMAR = 'Confirma los estudios recientes o quítalos de la solicitud.'
const OPCIONES_PRIORIDAD: { valor: Prioridad; titulo: string; detalle: string }[] = [
  { valor: 'ORDINARIA', titulo: 'Normal', detalle: 'Se programa en la siguiente fecha disponible' },
  { valor: 'URGENTE', titulo: 'Urgente', detalle: 'Recepción la programa hoy; laboratorio e imagen la ven primero' },
]

const SIN_MOTIVO = 'Indica el motivo de la urgencia: aplica a todos los estudios de la solicitud.'

function AvisoReciente({ reciente, confirmado, alCambiar }: { reciente: Reciente; confirmado: boolean; alCambiar: (v: boolean) => void }) {
  return (
    <div className="solicitud__reciente">
      <p className="solicitud__reciente-titulo">Estudio reciente</p>
      <p>
        Se solicitó {reciente.estudio} el {fechaDia(reciente.fecha)}.
      </p>
      <label className="casilla">
        <input type="checkbox" checked={confirmado} onChange={(e) => alCambiar(e.target.checked)} />
        Lo solicito de todos modos
      </label>
    </div>
  )
}

function SolicitudEnviada({ solicitud }: { solicitud: VistaSolicitud }) {
  const folios = (tipo: 'LABORATORIO' | 'IMAGEN') =>
    solicitud.ordenes.filter((o) => o.tipo === tipo).map((o) => o.folio).join(', ')
  const partes = [
    folios('LABORATORIO') && `Laboratorio: orden ${folios('LABORATORIO')}`,
    folios('IMAGEN') && `Imagen: orden ${folios('IMAGEN')}`,
  ].filter(Boolean)
  return (
    <div className="aviso-exito solicitud__enviada" role="status">
      <p className="solicitud__enviada-titulo">Solicitud enviada</p>
      <p>
        {partes.join(' · ')}. Recepción de laboratorio e imagen programa las citas. Te avisaremos cuando haya
        resultados.
      </p>
    </div>
  )
}

function FormularioSolicitud({ contexto, opciones }: { contexto: ContextoConsulta; opciones: Opciones }) {
  const citaId = contexto.cita.id
  const enviar = useEnviarSolicitud(citaId)
  const guardarNota = useGuardarNota(citaId)
  // El diagnóstico presuntivo se toma de la consulta, aunque la nota aún no se haya guardado (revisión del 07/12).
  const [deLaConsulta] = useState(() => presuntivoDeLaConsulta(contexto))
  const [presuntivo, setPresuntivo] = useState<Diagnostico | null>(deLaConsulta)
  const [pregunta, setPregunta] = useState('')
  const [prioridad, setPrioridad] = useState<Prioridad>('ORDINARIA')
  const [motivo, setMotivo] = useState('')
  const [laboratorio, setLaboratorio] = useState<number[]>([])
  const [imagen, setImagen] = useState<number | null>(null)
  const [confirmados, setConfirmados] = useState<number[]>([])
  const [recientesExtra, setRecientesExtra] = useState<Reciente[]>([])
  const [errores, setErrores] = useState<{ diagnostico?: string; motivo?: string; estudios?: string; general?: string }>({})
  const [enviada, setEnviada] = useState<VistaSolicitud | null>(null)
  const idPregunta = useId()
  const idImagen = useId()
  const idMotivo = useId()

  const porId = new Map(opciones.estudios.map((e) => [e.id, e]))
  const labs = opciones.estudios.filter((e) => e.tipo === 'LABORATORIO')
  const imagenes = opciones.estudios.filter((e) => e.tipo === 'IMAGEN')
  const elegidos = [...laboratorio, ...(imagen ? [imagen] : [])]
  const recientes = new Map([...opciones.recientes, ...recientesExtra].map((r) => [r.estudioId, r]))
  const sinConfirmar = elegidos.filter((id) => recientes.has(id) && !confirmados.includes(id))
  const ayuno = Math.max(0, ...elegidos.map((id) => porId.get(id)?.ayunoHoras ?? 0))

  const alternar = (lista: number[], id: number, activo: boolean) => (activo ? [...lista, id] : lista.filter((x) => x !== id))

  function aviso(id: number) {
    const r = recientes.get(id)
    if (!r || !elegidos.includes(id)) return null
    return (
      <AvisoReciente
        reciente={r}
        confirmado={confirmados.includes(id)}
        alCambiar={(v) => setConfirmados((c) => alternar(c, id, v))}
      />
    )
  }

  function alEnviar() {
    const nuevos: typeof errores = {}
    if (!presuntivo) nuevos.diagnostico = SIN_DIAGNOSTICO
    if (prioridad === 'URGENTE' && !motivo.trim()) nuevos.motivo = SIN_MOTIVO
    if (elegidos.length === 0) nuevos.estudios = 'Elige al menos un estudio de laboratorio o de imagen.'
    else if (sinConfirmar.length > 0) nuevos.estudios = SIN_CONFIRMAR
    setErrores(nuevos)
    if (Object.keys(nuevos).length > 0 || !presuntivo) return

    // maya-main toma el diagnóstico de la nota guardada de la consulta. Si aún no está en la nota (el médico pasó a la
    // solicitud sin «Guardar borrador», o lo cambió aquí), primero se guarda el borrador con lo escrito en la consulta y
    // este diagnóstico, y después se envía la solicitud (revisión del 07/12).
    const guardado = contexto.nota?.diagnosticoPresuntivo
    const faltaEnLaNota =
      esMayaMain() &&
      contexto.nota?.estado !== 'FIRMADA' &&
      (!guardado || guardado.codigo !== presuntivo.codigo || guardado.sistema !== presuntivo.sistema)
    if (!faltaEnLaNota) return enviarSolicitud(presuntivo)
    const clave = claveBorradorNota(citaId)
    const base: Partial<VistaNota> | null = leerBorradorLocal<Partial<VistaNota>>(clave) ?? contexto.nota
    guardarNota.mutate(
      {
        firmar: false,
        solicitud: {
          subjetivo: base?.subjetivo ?? '',
          objetivo: base?.objetivo || contexto.somatometria || '',
          diagnosticoPresuntivo: claveDiagnostico(presuntivo),
          diagnosticoFinal: base?.diagnosticoFinal ? claveDiagnostico(base.diagnosticoFinal) : null,
          plan: base?.plan ?? '',
          notaEvolucion: base?.notaEvolucion ?? '',
        },
      },
      {
        onSuccess: () => {
          borrarBorradorLocal(clave)
          enviarSolicitud(presuntivo)
        },
        onError: (e) => setErrores({ general: `No se pudo guardar el diagnóstico en la nota de la consulta: ${e.message}` }),
      },
    )
  }

  function enviarSolicitud(presuntivo: Diagnostico) {
    enviar.mutate(
      {
        diagnosticoPresuntivo: claveDiagnostico(presuntivo),
        preguntaClinica: pregunta,
        prioridad,
        ...(prioridad === 'URGENTE' ? { motivoUrgencia: motivo.trim() } : {}),
        estudios: elegidos.map((id) => ({ estudioId: id, aunqueReciente: confirmados.includes(id) })),
      },
      {
        onSuccess: (s) => {
          setEnviada(s)
          setLaboratorio([])
          setImagen(null)
          setConfirmados([])
          setPregunta('')
          setMotivo('')
        },
        onError: (e) => {
          if (!(e instanceof ApiError)) return setErrores({ general: 'No se pudo enviar la solicitud.' })
          if (e.codigo === 'ESTUDIO_RECIENTE') {
            setRecientesExtra((e.datos.recientes as Reciente[] | undefined) ?? [])
            return setErrores({ estudios: SIN_CONFIRMAR })
          }
          const campo = e.errores[0]?.campo
          if (campo === 'diagnosticoPresuntivo') return setErrores({ diagnostico: e.errores[0].mensaje })
          if (campo === 'motivoUrgencia') return setErrores({ motivo: e.errores[0].mensaje })
          if (campo === 'estudios') return setErrores({ estudios: e.errores[0].mensaje })
          setErrores({ general: e.message })
        },
      },
    )
  }

  const nLab = laboratorio.length
  const nImg = imagen ? 1 : 0

  return (
    <>
      {/* Mockup 11 (02/12): la prioridad va primero, en su propia tarjeta, y aplica a toda la solicitud. */}
      <section className="tarjeta solicitud__seccion" aria-labelledby={`${idMotivo}-titulo`}>
        <h2 className="seccion__titulo" id={`${idMotivo}-titulo`}>
          Prioridad de la solicitud *
        </h2>
        <div className="prioridad-opciones" role="radiogroup" aria-label="Prioridad de la solicitud">
          {OPCIONES_PRIORIDAD.map((o) => (
            <label
              key={o.valor}
              className={`prioridad-opcion${prioridad === o.valor ? ' prioridad-opcion--activa' : ''}${o.valor === 'URGENTE' ? ' prioridad-opcion--urgente' : ''}`}
            >
              <input
                type="radio"
                name="prioridad"
                checked={prioridad === o.valor}
                aria-labelledby={`${idMotivo}-${o.valor}`}
                aria-describedby={`${idMotivo}-${o.valor}-detalle`}
                onChange={() => setPrioridad(o.valor)}
              />
              <span className="prioridad-opcion__marca" aria-hidden="true" />
              <span>
                <span className="prioridad-opcion__titulo" id={`${idMotivo}-${o.valor}`}>
                  {o.titulo}
                </span>
                <span className="prioridad-opcion__detalle" id={`${idMotivo}-${o.valor}-detalle`}>
                  {o.detalle}
                </span>
              </span>
            </label>
          ))}
        </div>
        {prioridad === 'URGENTE' && (
          <>
            <div className="prioridad-aviso" role="note">
              <p className="prioridad-aviso__titulo">Urgente: escribe el motivo</p>
              <p>Ej. sospecha de apendicitis. El motivo aparece en la orden y en la lista de recepción, laboratorio e imagenología.</p>
            </div>
            <div className="campo">
              <label htmlFor={idMotivo}>Motivo de urgencia *</label>
              <input
                id={idMotivo}
                type="text"
                maxLength={500}
                value={motivo}
                placeholder="Dolor abdominal agudo en fosa iliaca derecha, descartar apendicitis"
                aria-invalid={errores.motivo ? true : undefined}
                aria-describedby={errores.motivo ? `${idMotivo}-error` : undefined}
                onChange={(e) => {
                  setMotivo(e.target.value)
                  if (e.target.value.trim()) setErrores((x) => ({ ...x, motivo: undefined }))
                }}
              />
              {errores.motivo && (
                <span id={`${idMotivo}-error`} className="campo__error" role="alert">
                  {errores.motivo}
                </span>
              )}
            </div>
          </>
        )}
        <p className="prioridad-nota">La prioridad aplica a todos los estudios de la solicitud. Queda en la bitácora.</p>
      </section>

      <section className="tarjeta solicitud__seccion">
        <h2 className="seccion__titulo">1 · Motivo clínico</h2>
        <BuscadorDiagnostico
          etiqueta="Diagnóstico presuntivo *"
          nombreBusqueda="Buscar diagnóstico presuntivo"
          valor={presuntivo}
          error={errores.diagnostico}
          alCambiar={(d) => {
            setPresuntivo(d)
            if (d) setErrores((e) => ({ ...e, diagnostico: undefined }))
          }}
        />
        {deLaConsulta && presuntivo === deLaConsulta && (
          <p className="solicitud__origen">Tomado de la consulta. Puedes cambiarlo si para estos estudios sospechas otra cosa.</p>
        )}
        <div className="campo">
          <label htmlFor={idPregunta}>¿Qué necesitas saber? (pregunta clínica)</label>
          <textarea id={idPregunta} rows={2} maxLength={2000} value={pregunta} onChange={(e) => setPregunta(e.target.value)} />
        </div>
      </section>

      <div className="solicitud__columnas">
        <section className="tarjeta solicitud__seccion">
          <h2 className="seccion__titulo">2 · Laboratorio</h2>
          {labs.map((e: Estudio) => (
            <div key={e.id} className="solicitud__estudio">
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={laboratorio.includes(e.id)}
                  onChange={(ev) => setLaboratorio((l) => alternar(l, e.id, ev.target.checked))}
                />
                {e.nombre}
              </label>
              {aviso(e.id)}
            </div>
          ))}
          <p className="nota__pie">
            Indicación al paciente: {ayuno > 0 ? `ayuno de ${ayuno} horas.` : 'sin ayuno.'}
          </p>
        </section>

        <section className="tarjeta solicitud__seccion">
          <h2 className="seccion__titulo">3 · Imagenología</h2>
          <div className="campo">
            <label htmlFor={idImagen}>Estudio de imagen</label>
            <select
              id={idImagen}
              value={imagen ?? ''}
              onChange={(e) => setImagen(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">Ninguno</option>
              {imagenes.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre}
                </option>
              ))}
            </select>
          </div>
          {imagen && aviso(imagen)}
        </section>
      </div>

      {errores.estudios && <p className="aviso-error" role="alert">{errores.estudios}</p>}
      {errores.general && <p className="aviso-error" role="alert">{errores.general}</p>}

      <div className="solicitud__pie">
        <p className="nota__pie">
          {elegidos.length > 0
            ? `Se crearán ${resumenOrdenes(nLab, nImg)}, ligadas a esta consulta.`
            : 'Elige los estudios que necesitas.'}
        </p>
        <Link className="boton boton--secundario" to={`/medico/consulta?cita=${citaId}`}>
          Cancelar
        </Link>
        <button type="button" className="boton boton--primario" disabled={enviar.isPending || guardarNota.isPending} onClick={alEnviar}>
          {enviar.isPending || guardarNota.isPending ? 'Enviando…' : 'Enviar solicitud'}
        </button>
      </div>

      {enviada && <SolicitudEnviada solicitud={enviada} />}

      {opciones.enviadas.length > 0 && (
        <section className="tarjeta solicitud__seccion" aria-label="Solicitudes de esta consulta">
          <h2 className="seccion__titulo">Solicitudes de esta consulta</h2>
          <ul className="solicitud__enviadas">
            {opciones.enviadas.flatMap((s) =>
              s.ordenes.map((o) => (
                <li key={o.folio}>
                  <strong>{o.folio}</strong> · {o.estudio}
                  {s.prioridad === 'URGENTE' && <span className="insignia insignia--aviso">Urgente</span>}
                </li>
              )),
            )}
          </ul>
        </section>
      )}
    </>
  )
}

function ElegirConsulta() {
  const citas = useCitasDeHoy()
  const conConsulta = (citas.data ?? []).filter((c) => ['LLEGO', 'EN_CONSULTA', 'ATENDIDA'].includes(c.estado))
  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Consultorio</p>
        <h1>Solicitud de estudios</h1>
        <p className="encabezado__subtitulo">Los estudios se solicitan desde una consulta. Elige al paciente.</p>
      </header>
      <section className="tarjeta tarjeta--tabla">
        {citas.isSuccess && conConsulta.length === 0 && (
          <p className="tarjeta__vacio">
            No hay consultas hoy. Revisa <Link to="/medico/citas">Mis citas de hoy</Link>.
          </p>
        )}
        {conConsulta.length > 0 && (
          <table className="tabla tabla--plana">
            <tbody>
              {conConsulta.map((c) => (
                <tr key={c.id}>
                  <td>{c.hora}</td>
                  <td>
                    <span className="tabla__principal">{c.paciente}</span>
                    <span className="tabla__secundario">Exp. {c.numeroExpediente}</span>
                  </td>
                  <td className="tabla__acciones">
                    <Link className="boton boton--secundario" to={`/medico/solicitud?cita=${c.id}`}>
                      Solicitar estudios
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

/** Médico · Solicitud de estudios con diagnóstico presuntivo (pantalla 08). */
export function PaginaSolicitud() {
  const [parametros] = useSearchParams()
  const citaId = Number(parametros.get('cita')) || null
  const contexto = useContextoConsulta(citaId)
  const opciones = useOpcionesSolicitud(citaId)

  if (citaId === null) return <ElegirConsulta />
  const error = contexto.error ?? opciones.error
  if (error) {
    if (error instanceof ApiError && error.codigo === 'CITA_SIN_LLEGADA') {
      return <p className="aviso-error" role="alert">{error.message}</p>
    }
    return <EstadoError codigo={error instanceof ApiError ? error.codigo : 'ERROR_INTERNO'} />
  }
  if (!contexto.data || !opciones.data) return <p className="cargando">Cargando…</p>

  const p = contexto.data.paciente
  return (
    <div className="solicitud">
      <header className="encabezado">
        <p className="encabezado__ruta">
          <Link to={`/medico/consulta?cita=${citaId}`}>Consulta</Link> › {nombreAbreviado(p.nombreCompleto)} · Exp.{' '}
          {p.numeroExpediente}
        </p>
        <h1>Solicitud de estudios</h1>
        <p className="encabezado__subtitulo">
          El médico indica qué sospecha y qué necesita saber; laboratorio e imagen responden con su resultado o informe.
        </p>
      </header>
      <FormularioSolicitud contexto={contexto.data} opciones={opciones.data} />
    </div>
  )
}
