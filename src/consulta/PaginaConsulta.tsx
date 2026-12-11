import { useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { TIPOS_CITA } from '../agenda/api'
import { useCitasDeHoy } from '../enfermeria/api'
import { SEXOS } from '../pacientes/api'
import { FichaIdentificacion } from './FichaIdentificacion'
import { EDAD_GINECO_OBLIGATORIO, GinecoObstetricos } from './GinecoObstetricos'
import { Interrogatorio } from './Interrogatorio'
import { AntecedentesCompletos } from './AntecedentesCompletos'
import { ExploracionFisica } from './ExploracionFisica'
import { PronosticoTratamiento } from './PronosticoTratamiento'
import { Descarga } from '../shared/api/Descarga'
import { ApiError, urlApi } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import {
  antecedentesCompletos,
  claveDiagnostico,
  useActualizarAlergias,
  useAntecedentes,
  useContextoConsulta,
  useGuardarNota,
  useNotasDePaciente,
  usaAntecedentes,
  usaCorreccion,
  type ContextoConsulta,
  type Diagnostico,
  type VistaNota,
  textoDiagnosticoCompleto,
  claveBorradorNota,
} from './api'
import { FotoPaciente } from '../shared/paciente/FotoPaciente'
import { esMayaMain } from '../shared/api/backend'
import { estudiosNoRealizados, useResultados } from '../resultados/api'
import { borrarBorradorLocal, leerBorradorLocal, useBorradorLocal } from '../shared/borradorLocal'
import { BuscadorDiagnostico } from './BuscadorDiagnostico'
import { FormularioAdenda } from './FormularioAdenda'
import { FormularioCorreccion } from './FormularioCorreccion'
import '../enfermeria/enfermeria.css'
import './consulta.css'

const MENSAJE_SIN_DIAGNOSTICO = 'Elige un diagnóstico del catálogo antes de firmar la nota.'
const MENSAJE_SIN_ANTECEDENTES =
  'En la consulta de primera vez el expediente va completo: guarda los antecedentes heredofamiliares, personales patológicos y no patológicos antes de firmar.'

/**
 * Primera vez: historia clínica con el expediente completo (NOM-024). Subsecuente: nota de evolución (demo con el
 * cliente del 04/12).
 */
const tituloNota = (tipo: ContextoConsulta['cita']['tipo']) =>
  tipo === 'PRIMERA_VEZ' ? 'Historia clínica · Primera vez (SOAP)' : 'Nota de evolución (SOAP)'

function fechaCorta(iso: string) {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

function horaCorta(iso: string) {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function CabeceraPaciente({ contexto }: { contexto: ContextoConsulta }) {
  const { paciente: p, cita } = contexto
  const actualizar = useActualizarAlergias(cita.id)
  const [editando, setEditando] = useState(false)
  const [alergias, setAlergias] = useState(p.alergias ?? '')
  const id = useId()

  return (
    <section className="tarjeta cabecera-paciente">
      <div className="cabecera-paciente__datos">
        <h1>{p.nombreCompleto}</h1>
        <p className="cabecera-paciente__subtitulo">
          Exp. {p.numeroExpediente} · {SEXOS[p.sexo]} · {p.edad} años · CURP {p.curp}
        </p>
        <div className="cabecera-paciente__foto">
          <FotoPaciente archivoId={p.fotoArchivoId ?? null} nombre={p.nombreCompleto} />
        </div>
        {editando && (
          <div className="cabecera-paciente__alergias">
            <label htmlFor={id} className="campo__etiqueta">
              Alergias
            </label>
            <input id={id} value={alergias} onChange={(e) => setAlergias(e.target.value)} placeholder="Ninguna conocida" />
            <button
              type="button"
              className="boton boton--primario"
              disabled={actualizar.isPending}
              onClick={() =>
                actualizar.mutate({ pacienteId: p.id, alergias }, { onSuccess: () => setEditando(false) })
              }
            >
              Guardar alergias
            </button>
            <button type="button" className="boton boton--secundario" onClick={() => setEditando(false)}>
              Cancelar
            </button>
          </div>
        )}
      </div>
      <div className="cabecera-paciente__insignias">
        {/* La insignia de alergias es también el botón para editarlas. */}
        <button
          type="button"
          className={`insignia cabecera-paciente__alergia ${p.alergias ? 'insignia--peligro' : 'insignia--neutro'}`}
          aria-label={`Editar alergias. ${p.alergias ? `Alergia: ${p.alergias}` : 'Sin alergias registradas'}`}
          title="Editar alergias"
          disabled={editando}
          onClick={() => {
            setAlergias(p.alergias ?? '')
            setEditando(true)
          }}
        >
          {p.alergias ? `Alergia: ${p.alergias}` : 'Sin alergias registradas'}
        </button>
        <span className="insignia insignia--neutro">
          Cita {cita.hora} · {TIPOS_CITA[cita.tipo]}
        </span>
      </div>
    </section>
  )
}

function Campo({
  etiqueta,
  valor,
  alCambiar,
  sugerencia,
}: {
  etiqueta: string
  valor: string
  alCambiar: (v: string) => void
  sugerencia?: string
}) {
  const id = useId()
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <textarea id={id} rows={3} value={valor} placeholder={sugerencia} onChange={(e) => alCambiar(e.target.value)} />
    </div>
  )
}

/** Antecedentes del paciente (NOM-024). En primera vez son obligatorios; en subsecuente se revisan y actualizan. */
function SeccionAntecedentes({
  pacienteId,
  primeraVez,
  error,
  alGuardar,
}: {
  pacienteId: number
  primeraVez: boolean
  error?: string
  alGuardar: () => void
}) {
  const antecedentes = useAntecedentes(pacienteId)
  if (antecedentes.isPending) return <p className="cargando">Cargando antecedentes…</p>
  if (antecedentes.isError) return <p className="aviso-error">No se pudieron leer los antecedentes del paciente.</p>
  return (
    <AntecedentesCompletos
      key={antecedentes.data.actualizadosEn ?? 'nuevos'}
      pacienteId={pacienteId}
      inicial={antecedentes.data}
      primeraVez={primeraVez}
      error={error}
      alGuardar={alGuardar}
    />
  )
}

/** Lo que se guarda en el navegador mientras no llega al servidor. */
type BorradorNota = {
  subjetivo: string
  objetivo: string
  diagnosticoPresuntivo: Diagnostico | null
  diagnosticoFinal: Diagnostico | null
  plan: string
  notaEvolucion: string
}

function FormularioNota({ contexto }: { contexto: ContextoConsulta }) {
  const guardar = useGuardarNota(contexto.cita.id)
  // Si la sesión expiró o se cayó la conexión antes de guardar, se recupera lo que se escribía (mockup 12).
  const claveBorrador = claveBorradorNota(contexto.cita.id)
  const [recuperado] = useState(() => leerBorradorLocal<BorradorNota>(claveBorrador))
  const inicial = recuperado ?? contexto.nota
  const [subjetivo, setSubjetivo] = useState(inicial?.subjetivo ?? '')
  // Un borrador con el objetivo vacío también toma la somatometría que se registró después.
  const [objetivo, setObjetivo] = useState(inicial?.objetivo || contexto.somatometria || '')
  const [presuntivo, setPresuntivo] = useState<Diagnostico | null>(inicial?.diagnosticoPresuntivo ?? null)
  const [final, setFinal] = useState<Diagnostico | null>(inicial?.diagnosticoFinal ?? null)
  const [plan, setPlan] = useState(inicial?.plan ?? '')
  const [evolucion, setEvolucion] = useState(inicial?.notaEvolucion ?? '')
  const [editado, setEditado] = useState(recuperado !== null)
  useBorradorLocal<BorradorNota>(
    claveBorrador,
    { subjetivo, objetivo, diagnosticoPresuntivo: presuntivo, diagnosticoFinal: final, plan, notaEvolucion: evolucion },
    editado,
  )
  /** Envuelve un "set" para marcar que hay cambios sin enviar (se guardan en este equipo). */
  const cambiar =
    <T,>(set: (valor: T) => void) =>
    (valor: T) => {
      set(valor)
      setEditado(true)
    }
  const [errorPresuntivo, setErrorPresuntivo] = useState<string | undefined>()
  const [errorAntecedentes, setErrorAntecedentes] = useState<string | undefined>()
  const [confirmando, setConfirmando] = useState(false)
  const primeraVez = contexto.cita.tipo === 'PRIMERA_VEZ'
  const antecedentes = useAntecedentes(usaAntecedentes() ? contexto.paciente.id : null)
  const [guardadoA, setGuardadoA] = useState<string | null>(
    contexto.nota ? horaCorta(contexto.nota.actualizadaEn) : null,
  )

  const enviar = (firmar: boolean) => {
    setConfirmando(false)
    guardar.mutate(
      {
        firmar,
        solicitud: {
          subjetivo,
          objetivo,
          diagnosticoPresuntivo: presuntivo && claveDiagnostico(presuntivo),
          diagnosticoFinal: final && claveDiagnostico(final),
          plan,
          notaEvolucion: evolucion,
        },
      },
      {
        onSuccess: (nota) => {
          setGuardadoA(horaCorta(nota.actualizadaEn))
          setEditado(false)
          borrarBorradorLocal(claveBorrador)
        },
        onError: (error) => {
          const delPresuntivo =
            error instanceof ApiError ? error.errores.find((e) => e.campo === 'diagnosticoPresuntivo') : undefined
          if (delPresuntivo) setErrorPresuntivo(delPresuntivo.mensaje)
        },
      },
    )
  }

  const pedirFirma = () => {
    if (!presuntivo) {
      setErrorPresuntivo(MENSAJE_SIN_DIAGNOSTICO)
      return
    }
    // NOM-024: la primera vez exige el expediente completo (los antecedentes guardados).
    if (usaAntecedentes() && primeraVez && !(antecedentes.data && antecedentesCompletos(antecedentes.data))) {
      setErrorAntecedentes(MENSAJE_SIN_ANTECEDENTES)
      return
    }
    setConfirmando(true)
  }

  const errorGeneral =
    guardar.error && !(guardar.error instanceof ApiError && guardar.error.errores.length > 0) ? guardar.error.message : null

  return (
    <form className="tarjeta nota" onSubmit={(e) => e.preventDefault()} noValidate>
      <div className="nota__titulo">
        <h2>
          {tituloNota(contexto.cita.tipo)}
          {contexto.nota?.corrigeANotaId ? ' · Corrección' : ''}
        </h2>
        {usaAntecedentes() && <PdfHistoria citaId={contexto.cita.id} />}
      </div>
      {contexto.nota?.corrigeANotaId && (
        <p className="tabla__secundario">
          Corrige la nota firmada de esta cita. Motivo: {contexto.nota.motivoCorreccion}. Al firmarla, la original se
          conserva y queda como reemplazada.
        </p>
      )}
      {recuperado && (
        <p className="aviso-exito" role="status">
          Recuperamos lo que escribías y no se había guardado. Revísalo y guarda el borrador.
        </p>
      )}
      {usaAntecedentes() && (
        <SeccionAntecedentes
          pacienteId={contexto.paciente.id}
          primeraVez={primeraVez}
          error={errorAntecedentes}
          alGuardar={() => setErrorAntecedentes(undefined)}
        />
      )}
      {usaAntecedentes() && (
        <GinecoObstetricos
          pacienteId={contexto.paciente.id}
          obligatorio={contexto.paciente.sexo === 'MUJER' && contexto.paciente.edad >= EDAD_GINECO_OBLIGATORIO}
        />
      )}
      {usaAntecedentes() && primeraVez && <Interrogatorio citaId={contexto.cita.id} motivo={contexto.cita.motivo} />}
      <Campo etiqueta="S · Subjetivo" valor={subjetivo} alCambiar={cambiar(setSubjetivo)} />
      <Campo etiqueta="O · Objetivo" valor={objetivo} alCambiar={cambiar(setObjetivo)} />
      {usaAntecedentes() && <ExploracionFisica citaId={contexto.cita.id} />}
      <Link className="boton boton--primario nota__resultados" to={`/medico/resultados?paciente=${contexto.paciente.id}`}>
        Consultar resultados de estudios
      </Link>
      <BuscadorDiagnostico
        etiqueta="A · Diagnóstico (catálogo)"
        subetiqueta="Diagnóstico presuntivo"
        nombreBusqueda="Buscar diagnóstico presuntivo"
        valor={presuntivo}
        error={errorPresuntivo}
        alCambiar={(d) => {
          cambiar(setPresuntivo)(d)
          setErrorPresuntivo(undefined)
        }}
      />
      <BuscadorDiagnostico
        etiqueta="A · Diagnóstico final"
        nombreBusqueda="Buscar diagnóstico final"
        valor={final}
        alCambiar={cambiar(setFinal)}
      />
      <Campo etiqueta="P · Plan" valor={plan} alCambiar={cambiar(setPlan)} />
      {usaAntecedentes() && <PronosticoTratamiento citaId={contexto.cita.id} />}
      <Campo etiqueta="Nota médica o de evolución" valor={evolucion} alCambiar={cambiar(setEvolucion)} sugerencia="Se observa…" />

      {errorGeneral && (
        <p className="aviso-error" role="alert">
          {errorGeneral}
        </p>
      )}
      {guardadoA && !guardar.isPending && (
        <p className="nota__guardado" role="status">
          Borrador guardado a las {guardadoA}
        </p>
      )}

      {confirmando ? (
        <div className="nota__confirmar">
          <p>Una vez firmada, la nota ya no se puede editar.</p>
          <button type="button" className="boton boton--primario" onClick={() => enviar(true)}>
            Confirmar firma
          </button>
          <button type="button" className="boton boton--secundario" onClick={() => setConfirmando(false)}>
            Cancelar
          </button>
        </div>
      ) : (
        <div className="nota__acciones">
          <button type="button" className="boton boton--secundario" disabled={guardar.isPending} onClick={() => enviar(false)}>
            Guardar borrador
          </button>
          <button type="button" className="boton boton--primario" disabled={guardar.isPending} onClick={pedirFirma}>
            Firmar nota
          </button>
        </div>
      )}
      <p className="nota__pie">
        {usaCorreccion()
          ? 'Una nota firmada ya no se edita: se corrige con una nota de corrección.'
          : 'Una nota firmada ya no se edita: los cambios se agregan como adenda.'}
      </p>
    </form>
  )
}

function Renglon({ etiqueta, valor }: { etiqueta: string; valor: string | null }) {
  return (
    <div className="nota__renglon">
      <dt>{etiqueta}</dt>
      <dd>{valor || '—'}</dd>
    </div>
  )
}

/**
 * Lo que se agrega a una nota firmada. maya-main: nota de corrección (solo desde la consulta de esa cita, donde se
 * edita la corrección); backend actual: adendas.
 */
function Adendas({ nota, corregible = true }: { nota: VistaNota; corregible?: boolean }) {
  if (usaCorreccion()) {
    return (
      <>
        {nota.corrigeANotaId && (
          <p className="tabla__secundario">Nota de corrección. Motivo: {nota.motivoCorreccion}</p>
        )}
        {nota.reemplazadaPorNotaId ? (
          <p className="tabla__secundario">Reemplazada por una nota de corrección.</p>
        ) : (
          corregible && <FormularioCorreccion notaId={nota.id} />
        )}
      </>
    )
  }
  return (
    <>
      {nota.adendas.length > 0 && (
        <ul className="adendas">
          {nota.adendas.map((a, i) => (
            <li key={i}>
              <span className="tabla__secundario">
                Adenda · {a.autor} · {fechaCorta(a.fecha)} {horaCorta(a.fecha)}
              </span>
              {a.texto}
            </li>
          ))}
        </ul>
      )}
      <FormularioAdenda notaId={nota.id} />
    </>
  )
}

/** PDF de la historia clínica o nota de evolución de la consulta (etapa 6), con los apartados de la NOM-004. */
function PdfHistoria({ citaId }: { citaId: number }) {
  return (
    <Descarga className="boton boton--contorno" url={urlApi(`/api/v1/citas/${citaId}/historia-clinica/pdf`)} nombre={`historia-clinica-${citaId}.pdf`}>
      Descargar PDF
    </Descarga>
  )
}

function NotaFirmada({ nota, tipo }: { nota: VistaNota; tipo: ContextoConsulta['cita']['tipo'] }) {
  return (
    <section className="tarjeta nota">
      <div className="nota__titulo">
        <h2>{tituloNota(tipo)} · Firmada</h2>
        {usaAntecedentes() && <PdfHistoria citaId={nota.citaId} />}
      </div>
      <p className="tabla__secundario">
        Firmada por {nota.medico} · {fechaCorta(nota.firmadaEn!)} {horaCorta(nota.firmadaEn!)}
      </p>
      <dl className="nota__lectura">
        <Renglon etiqueta="S · Subjetivo" valor={nota.subjetivo} />
        <Renglon etiqueta="O · Objetivo" valor={nota.objetivo} />
        <Renglon etiqueta="A · Diagnóstico presuntivo" valor={nota.diagnosticoPresuntivo && textoDiagnosticoCompleto(nota.diagnosticoPresuntivo)} />
        <Renglon etiqueta="A · Diagnóstico final" valor={nota.diagnosticoFinal && textoDiagnosticoCompleto(nota.diagnosticoFinal)} />
        <Renglon etiqueta="P · Plan" valor={nota.plan} />
        <Renglon etiqueta="Nota médica o de evolución" valor={nota.notaEvolucion} />
      </dl>
      <Adendas nota={nota} />
    </section>
  )
}

/**
 * Estudios que imagenología no pudo hacer («no procede», p. ej. equipo descompuesto) y que el médico aún no vuelve a
 * pedir (demo con el cliente del 04/12). La consulta abierta es de hoy, así que «Volver a solicitar» la usa.
 */
function EstudiosNoRealizados({ pacienteId, citaId }: { pacienteId: number; citaId: number }) {
  const resultados = useResultados(esMayaMain() ? pacienteId : null)
  const id = useId()
  const pendientes = estudiosNoRealizados(resultados.data?.solicitudes ?? [])
  if (pendientes.length === 0) return null
  return (
    <section className="tarjeta lateral no-realizados" aria-labelledby={id}>
      <h2 id={id}>Estudios no realizados</h2>
      <p className="lateral__descripcion">No se pudieron hacer y regresaron a ti. Si aún los necesitas, vuelve a pedirlos.</p>
      <ul className="no-realizados__lista">
        {pendientes.map((e) => (
          <li key={e.ordenId}>
            <span className="tabla__principal">{e.estudio}</span>
            <span className="tabla__secundario">
              {e.tipo === 'IMAGEN' ? 'Imagen' : 'Laboratorio'} · solicitado el {fechaCorta(e.solicitadaEn)}
            </span>
            <span className="no-realizados__motivo">{e.motivo}</span>
          </li>
        ))}
      </ul>
      <Link className="boton boton--secundario lateral__accion" to={`/medico/solicitud?cita=${citaId}`}>
        Volver a solicitar
      </Link>
    </section>
  )
}

/** Notas anteriores del paciente (Angie, 08/12): listado por fecha, de la más reciente a la más antigua; cada una se despliega. */
function NotasAnteriores({ pacienteId, excluir }: { pacienteId: number; excluir: number | null }) {
  const notas = useNotasDePaciente(pacienteId)
  const anteriores = (notas.data ?? [])
    .filter((n) => n.id !== excluir)
    .sort((a, b) => (b.firmadaEn ?? b.actualizadaEn).localeCompare(a.firmadaEn ?? a.actualizadaEn))
  const id = useId()

  return (
    <section className="tarjeta lateral" aria-labelledby={id}>
      <h2 id={id}>Notas anteriores</h2>
      {notas.isSuccess && anteriores.length === 0 && <p className="tabla__secundario">Sin notas firmadas anteriores.</p>}
      {anteriores.length > 0 && <p className="tabla__secundario">{anteriores.length} {anteriores.length === 1 ? 'nota' : 'notas'}, de la más reciente a la más antigua.</p>}
      <ol className="notas-previas">
        {anteriores.map((n) => (
          <li key={n.id}>
            <article className="nota-previa">
            <details>
              <summary className="nota-previa__cabecera">
                <span className="nota-previa__fecha">
                  {fechaCorta(n.firmadaEn ?? n.actualizadaEn)} · {n.medico}
                </span>
                <span className="nota-previa__firmada">{n.estado === 'FIRMADA' ? 'Firmada' : 'Borrador'}</span>
                {n.diagnosticoPresuntivo && <span className="nota-previa__diagnostico">{textoDiagnosticoCompleto(n.diagnosticoPresuntivo)}</span>}
              </summary>
              <dl className="nota-previa__contenido">
                {n.subjetivo && (<><dt>S · Subjetivo</dt><dd>{n.subjetivo}</dd></>)}
                {n.objetivo && (<><dt>O · Objetivo</dt><dd>{n.objetivo}</dd></>)}
                {n.diagnosticoFinal && (<><dt>Diagnóstico final</dt><dd>{textoDiagnosticoCompleto(n.diagnosticoFinal)}</dd></>)}
                {n.plan && (<><dt>P · Plan</dt><dd>{n.plan}</dd></>)}
                {n.notaEvolucion && (<><dt>Nota de evolución</dt><dd>{n.notaEvolucion}</dd></>)}
              </dl>
            </details>
            <Adendas nota={n} corregible={false} />
            </article>
          </li>
        ))}
      </ol>
    </section>
  )
}

function ListaParaConsulta() {
  const [, setParametros] = useSearchParams()
  const citas = useCitasDeHoy()
  const listos = (citas.data ?? []).filter((c) => c.estado === 'LLEGO' || c.estado === 'EN_CONSULTA')

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Consultorio</p>
        <h1>Consulta en curso</h1>
      </header>
      <section className="tarjeta tarjeta--tabla">
        <h2 className="tarjeta__titulo">Pacientes listos para consulta</h2>
        {citas.isSuccess && listos.length === 0 && (
          <p className="tarjeta__vacio">
            Nadie espera consulta. Revisa <Link to="/medico/citas">Mis citas de hoy</Link>.
          </p>
        )}
        {listos.length > 0 && (
          <table className="tabla tabla--plana">
            <tbody>
              {listos.map((c) => (
                <tr key={c.id}>
                  <td>{c.hora}</td>
                  <td>
                    <span className="tabla__principal">{c.paciente}</span>
                    <span className="tabla__secundario">Exp. {c.numeroExpediente}</span>
                  </td>
                  <td className="tabla__acciones">
                    <button type="button" className="boton boton--secundario" onClick={() => setParametros({ cita: String(c.id) })}>
                      {c.estado === 'EN_CONSULTA' ? 'Continuar consulta' : 'Iniciar consulta'}
                    </button>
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

/**
 * Si el médico inicia la consulta sin somatometría, se le pregunta si la va a tomar (demo con el cliente del 04/12).
 * «Continuar sin somatometría» lo recuerda para esa cita en esta pestaña.
 */
function PreguntaSomatometria({ citaId, alContinuar }: { citaId: number; alContinuar: () => void }) {
  const id = useId()
  return (
    <section className="tarjeta pregunta-somatometria" role="alertdialog" aria-labelledby={id}>
      <h2 id={id}>No se ha realizado la somatometría</h2>
      <p>Nadie ha tomado sus signos vitales en esta cita. ¿Vas a tomar la somatometría antes de la consulta?</p>
      <div className="nota__acciones">
        <Link className="boton boton--primario" to={`/medico/somatometria?cita=${citaId}`}>
          Sí, tomar somatometría
        </Link>
        <button type="button" className="boton boton--secundario" onClick={alContinuar}>
          No, continuar sin somatometría
        </button>
      </div>
    </section>
  )
}

const claveSinSomatometria = (citaId: number) => `consulta-sin-somatometria-${citaId}`

/** Médico · Consulta en curso y nota SOAP (pantalla 07). */
export function PaginaConsulta() {
  const [parametros] = useSearchParams()
  const citaId = Number(parametros.get('cita')) || null
  const contexto = useContextoConsulta(citaId)
  const [sinSomatometria, setSinSomatometria] = useState(
    () => citaId !== null && sessionStorage.getItem(claveSinSomatometria(citaId)) === '1',
  )

  if (citaId === null) return <ListaParaConsulta />
  if (contexto.isPending) return <p className="cargando">Cargando…</p>
  if (contexto.isError) {
    const error = contexto.error
    if (error instanceof ApiError && error.codigo === 'CITA_SIN_LLEGADA') {
      return <p className="aviso-error" role="alert">{error.message}</p>
    }
    return <EstadoError codigo={error instanceof ApiError ? error.codigo : 'ERROR_INTERNO'} />
  }

  const c = contexto.data
  // Mientras la cita no tenga somatometría y su nota no esté firmada (aunque ya haya un borrador).
  const preguntar = c.somatometria === null && c.nota?.estado !== 'FIRMADA' && !sinSomatometria
  return (
    <div className="consulta">
      <CabeceraPaciente contexto={c} />
      <FichaIdentificacion pacienteId={c.paciente.id} primeraVez={c.cita.tipo === 'PRIMERA_VEZ'} />
      {preguntar && (
        <PreguntaSomatometria
          citaId={c.cita.id}
          alContinuar={() => {
            sessionStorage.setItem(claveSinSomatometria(c.cita.id), '1')
            setSinSomatometria(true)
          }}
        />
      )}
      <div className="consulta__cuerpo">
        {c.nota?.estado === 'FIRMADA' ? (
          <NotaFirmada nota={c.nota} tipo={c.cita.tipo} />
        ) : (
          <FormularioNota key={c.cita.id} contexto={c} />
        )}
        <div className="consulta__lateral">
          <section className="tarjeta lateral">
            <h2>Solicitar estudios de laboratorio y/o imagenología</h2>
            <p className="lateral__descripcion">Indica diagnóstico presuntivo y estudios de laboratorio e imagen.</p>
            <Link className="boton boton--primario lateral__accion" to={`/medico/solicitud?cita=${c.cita.id}`}>
              Continuar con la solicitud
            </Link>
          </section>
          <EstudiosNoRealizados pacienteId={c.paciente.id} citaId={c.cita.id} />
          <NotasAnteriores pacienteId={c.paciente.id} excluir={c.nota?.id ?? null} />
        </div>
      </div>
    </div>
  )
}
