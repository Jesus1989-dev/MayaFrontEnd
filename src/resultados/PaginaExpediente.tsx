import { Link, useNavigate, useSearchParams } from 'react-router'
import { usePaciente } from '../agenda/api'
import { textoDiagnosticoCompleto, useAntecedentes, useNotasDePaciente, usaAntecedentes } from '../consulta/api'
import { useCitasDeHoy } from '../enfermeria/api'
import { fechaHora } from '../laboratorio/api'
import { Insignia } from '../laboratorio/Insignia'
import { BuscadorPacientes } from '../pacientes/BuscadorPacientes'
import { SEXOS } from '../pacientes/api'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { FotoPaciente } from '../shared/paciente/FotoPaciente'
import { estadoPendiente, useResultados, type EstudioResultado } from './api'
import '../enfermeria/enfermeria.css'
import '../consulta/consulta.css'
import './resultados.css'

const fecha = (iso: string) => fechaHora(iso).slice(0, 10)

function Antecedentes({ pacienteId }: { pacienteId: number }) {
  const antecedentes = useAntecedentes(pacienteId)
  if (!usaAntecedentes()) return null
  const a = antecedentes.data
  return (
    <section className="tarjeta expediente__seccion" aria-label="Antecedentes">
      <h2 className="tarjeta__titulo">
        Antecedentes (NOM-024)
        {a && <Insignia texto={a.completos ? 'Completos' : 'Incompletos'} tono={a.completos ? 'exito' : 'aviso'} />}
      </h2>
      {antecedentes.isPending && <p className="cargando">Cargando…</p>}
      {a && (
        <dl className="nota__lectura">
          <div className="nota__renglon">
            <dt>Heredofamiliares</dt>
            <dd>{a.heredofamiliares || '—'}</dd>
          </div>
          <div className="nota__renglon">
            <dt>Personales patológicos</dt>
            <dd>{a.personalesPatologicos || '—'}</dd>
          </div>
          <div className="nota__renglon">
            <dt>Personales no patológicos</dt>
            <dd>{a.personalesNoPatologicos || '—'}</dd>
          </div>
        </dl>
      )}
      {a && !a.completos && (
        <p className="tabla__secundario">Se completan en la consulta, antes de firmar la historia clínica de primera vez.</p>
      )}
    </section>
  )
}

function Notas({ pacienteId }: { pacienteId: number }) {
  const notas = useNotasDePaciente(pacienteId)
  const vigentes = (notas.data ?? []).filter((n) => !n.reemplazadaPorNotaId)
  return (
    <section className="tarjeta expediente__seccion" aria-label="Notas firmadas">
      <h2 className="tarjeta__titulo">Notas firmadas</h2>
      {notas.isPending && <p className="cargando">Cargando…</p>}
      {notas.isSuccess && vigentes.length === 0 && <p className="tabla__secundario">Sin notas firmadas.</p>}
      {vigentes.map((n) => (
        <article key={n.id} className="nota-previa">
          <div className="nota-previa__cabecera">
            <span className="nota-previa__fecha">
              {n.firmadaEn ? fecha(n.firmadaEn) : ''} · {n.medico}
            </span>
            <span className="nota-previa__firmada">{n.corrigeANotaId ? 'Corrección firmada' : 'Firmada'}</span>
          </div>
          {n.diagnosticoPresuntivo && <p>Presuntivo: {textoDiagnosticoCompleto(n.diagnosticoPresuntivo)}</p>}
          {n.diagnosticoFinal && <p>Final: {textoDiagnosticoCompleto(n.diagnosticoFinal)}</p>}
          {n.plan && <p className="tabla__secundario">Plan: {n.plan}</p>}
        </article>
      ))}
    </section>
  )
}

function FilaEstudio({ e, citaId, citaDeHoy }: { e: EstudioResultado; citaId: number; citaDeHoy: boolean }) {
  const noRealizado = e.estado === 'CANCELADA'
  return (
    <tr>
      <td>
        <span className="tabla__principal">{e.estudio}</span>
        <span className="tabla__secundario">
          {e.tipo === 'IMAGEN' ? 'Imagen' : 'Laboratorio'} · {e.folio}
        </span>
      </td>
      <td>
        {e.validado ? (
          <Insignia texto={e.tipo === 'IMAGEN' ? 'Informe firmado' : 'Validado y firmado'} tono="exito" />
        ) : (
          <Insignia texto={estadoPendiente(e)} tono={noRealizado ? 'peligro' : 'aviso'} />
        )}
        {e.motivoNoRealizado && <span className="tabla__secundario">{e.motivoNoRealizado}</span>}
      </td>
      <td className="tabla__acciones">
        {noRealizado && citaDeHoy && (
          <Link className="boton boton--secundario" to={`/medico/solicitud?cita=${citaId}`}>
            Nueva solicitud
          </Link>
        )}
        {noRealizado && !citaDeHoy && <span className="tabla__secundario">Solicítalo de nuevo en su próxima consulta.</span>}
      </td>
    </tr>
  )
}

function Estudios({ pacienteId }: { pacienteId: number }) {
  const resultados = useResultados(pacienteId)
  const citasHoy = useCitasDeHoy()
  const deHoy = new Set((citasHoy.data ?? []).map((c) => c.id))
  const solicitudes = resultados.data?.solicitudes ?? []
  return (
    <section className="tarjeta tarjeta--tabla expediente__seccion" aria-label="Estudios">
      <h2 className="tarjeta__titulo">Estudios solicitados</h2>
      {resultados.isPending && <p className="tarjeta__vacio">Cargando…</p>}
      {resultados.isSuccess && solicitudes.length === 0 && <p className="tarjeta__vacio">Sin estudios solicitados.</p>}
      {solicitudes.length > 0 && (
        <table className="tabla tabla--plana">
          <tbody>
            {solicitudes.flatMap((s) =>
              s.estudios.map((e) => <FilaEstudio key={e.ordenId} e={e} citaId={s.citaId} citaDeHoy={deHoy.has(s.citaId)} />),
            )}
          </tbody>
        </table>
      )}
      <div className="expediente__acciones">
        <Link className="boton boton--secundario" to={`/medico/resultados?paciente=${pacienteId}`}>
          Ver resultados completos
        </Link>
      </div>
    </section>
  )
}

function ExpedientePaciente({ pacienteId }: { pacienteId: number }) {
  const paciente = usePaciente(pacienteId)
  if (paciente.isError) {
    return <EstadoError codigo={paciente.error instanceof ApiError ? paciente.error.codigo : 'ERROR_INTERNO'} rutaBusqueda="/medico/expediente" />
  }
  if (!paciente.data) return <p className="cargando">Cargando…</p>
  const p = paciente.data
  return (
    <div className="resultados expediente">
      <header className="encabezado">
        <p className="encabezado__ruta">
          <Link to="/medico/expediente">Consulta de expediente</Link> › Exp. {p.numeroExpediente}
        </p>
        <h1>{p.nombreCompleto}</h1>
      </header>
      <section className="tarjeta cabecera-paciente">
        <div className="cabecera-paciente__datos">
          <p className="cabecera-paciente__subtitulo">
            Exp. {p.numeroExpediente} · {SEXOS[p.sexo]} · {p.edad} años · CURP {p.curp}
          </p>
          <div className="cabecera-paciente__foto">
            <FotoPaciente archivoId={p.fotoArchivoId ?? null} nombre={p.nombreCompleto} />
          </div>
        </div>
        <div className="cabecera-paciente__insignias">
          <span className={`insignia ${p.alergias ? 'insignia--peligro' : 'insignia--neutro'}`}>
            {p.alergias ? `Alergia: ${p.alergias}` : 'Sin alergias registradas'}
          </span>
        </div>
      </section>
      <Antecedentes pacienteId={pacienteId} />
      <Notas pacienteId={pacienteId} />
      <Estudios pacienteId={pacienteId} />
    </div>
  )
}

/**
 * Médico · Consultar expediente (pantalla 09). Sin paciente, el buscador; con paciente, su expediente: datos,
 * antecedentes, notas firmadas y estudios, incluidos los que no se realizaron y regresaron al médico (demo con el
 * cliente del 04/12: el enlace ya no lleva a resultados).
 */
export function PaginaExpediente() {
  const navegar = useNavigate()
  const [parametros] = useSearchParams()
  const pacienteId = Number(parametros.get('paciente')) || null
  if (pacienteId !== null) return <ExpedientePaciente key={pacienteId} pacienteId={pacienteId} />
  return (
    <div className="registro">
      <header className="encabezado">
        <p className="encabezado__ruta">Consulta de expediente</p>
        <h1>Paciente</h1>
      </header>
      <section className="tarjeta">
        <BuscadorPacientes
          textoAccion="Consultar expediente"
          alSeleccionar={(p) => navegar(`/medico/expediente?paciente=${p.id}`)}
        />
      </section>
    </div>
  )
}
