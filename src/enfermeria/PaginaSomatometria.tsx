import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { BarraBusqueda } from '../shared/formulario/BarraBusqueda'
import { normalizarBusqueda } from '../shared/texto'
import {
  calcularImc,
  evaluar,
  useCitasDeHoy,
  useReferencias,
  useRegistrarSomatometria,
  type CitaDelDia,
  type EstadoMedicion,
  type Referencia,
  type SolicitudSignos,
  type VistaSomatometria,
} from './api'
import { useArea } from './area'
import './enfermeria.css'

const TEXTO_ESTADO: Record<EstadoMedicion, string> = {
  NORMAL: 'Normal',
  ALTO: 'Fuera de rango ↑',
  BAJO: 'Fuera de rango ↓',
  SIN_REFERENCIA: '—',
}

function InsigniaMedicion({ estado }: { estado: EstadoMedicion | null }) {
  if (estado === null) return null
  if (estado === 'SIN_REFERENCIA') return <span>—</span>
  return (
    <span className={`insignia insignia--${estado === 'NORMAL' ? 'exito' : 'peligro'}`}>{TEXTO_ESTADO[estado]}</span>
  )
}

function referenciaTexto(r: Referencia) {
  return r.minimo === null ? '—' : `${r.minimo} – ${r.maximo}`
}

/** Lista de quienes ya llegaron y esperan sus signos vitales. */
function EnEspera({ citas }: { citas: CitaDelDia[] }) {
  const area = useArea()
  const [, setParametros] = useSearchParams()
  const [filtro, setFiltro] = useState('')
  const buscado = normalizarBusqueda(filtro)
  const enEspera = citas
    .filter((c) => c.estado === 'LLEGO')
    .filter((c) => buscado === '' || normalizarBusqueda(`${c.paciente} ${c.curp} ${c.numeroExpediente}`).includes(buscado))

  return (
    <div className="enfermeria">
      <header className="enfermeria__cabecera">
        <div className="encabezado">
          <p className="encabezado__ruta">{area.nombre}</p>
          <h1>Somatometría</h1>
        </div>
        <div className="enfermeria__buscar">
          <BarraBusqueda etiqueta="Buscar por CURP o nombre" placeholder="Ej. ROMA900315 o Ana Rodríguez" alBuscar={setFiltro} />
        </div>
      </header>
      <section className="tarjeta tarjeta--tabla">
        <h2 className="tarjeta__titulo">Pacientes en espera de somatometría</h2>
        {enEspera.length === 0 && buscado !== '' ? (
          <p className="tarjeta__vacio">Nadie en espera coincide con «{filtro}».</p>
        ) : enEspera.length === 0 ? (
          <p className="tarjeta__vacio">
            Nadie espera signos vitales. Primero confirma la llegada en <Link to={`${area.base}/citas`}>{area.citas}</Link>;
            solo salen los pacientes de los médicos asignados a tu consultorio.
          </p>
        ) : (
          <table className="tabla tabla--plana" aria-label="Pacientes en espera de somatometría">
            <thead>
              <tr>
                <th>Hora</th>
                <th>Paciente</th>
                <th>Médico</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {enEspera.map((c) => (
                <tr key={c.id}>
                  <td>{c.hora}</td>
                  <td>
                    <span className="tabla__principal">{c.paciente}</span>
                    <span className="tabla__secundario">Exp. {c.numeroExpediente}</span>
                  </td>
                  <td>{c.medico}</td>
                  <td className="tabla__acciones">
                    <button type="button" className="boton boton--secundario" onClick={() => setParametros({ cita: String(c.id) })}>
                      Tomar signos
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

type Valores = Partial<Record<keyof SolicitudSignos, string>>

function Captura({ cita, referencias }: { cita: CitaDelDia; referencias: Referencia[] }) {
  const area = useArea()
  const registrar = useRegistrarSomatometria(cita.id)
  const [valores, setValores] = useState<Valores>({})
  const [errores, setErrores] = useState<Partial<Record<string, string>>>({})
  const [registrada, setRegistrada] = useState<VistaSomatometria | null>(null)

  const capturables = referencias.filter((r): r is Referencia & { campo: keyof SolicitudSignos } => r.campo !== null)
  const numero = (campo: keyof SolicitudSignos) => {
    const texto = valores[campo]?.trim()
    return texto ? Number(texto) : null
  }
  const imc = calcularImc(numero('pesoKg') ?? 0, numero('tallaM') ?? 0)

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const faltantes = Object.fromEntries(
      capturables.filter((r) => !r.opcional && numero(r.campo) === null).map((r) => [r.campo, 'Captura este valor']),
    )
    setErrores(faltantes)
    if (Object.keys(faltantes).length > 0) return
    const signos = Object.fromEntries(capturables.map((r) => [r.campo, numero(r.campo)])) as unknown as SolicitudSignos
    registrar.mutate(signos, {
      onSuccess: setRegistrada,
      onError: (error) => {
        if (error instanceof ApiError && error.errores.length > 0) {
          setErrores(Object.fromEntries(error.errores.map((x) => [x.campo, x.mensaje])))
        }
      },
    })
  }

  if (registrada) {
    return (
      <section className="tarjeta confirmacion">
        <h2>Somatometría registrada</h2>
        <p>
          {cita.paciente} pasó a consulta con {cita.medico}.
        </p>
        <p className="confirmacion__resumen">{registrada.resumen}</p>
        {area.base === '/medico' ? (
          // El médico que la tomó al iniciar la consulta regresa a ella (demo con el cliente del 04/12).
          <Link className="boton boton--primario" to={`/medico/consulta?cita=${cita.id}`}>
            Continuar con la consulta
          </Link>
        ) : (
          <Link className="boton boton--primario" to={`${area.base}/citas`}>
            Volver a {area.citas.charAt(0).toLowerCase() + area.citas.slice(1)}
          </Link>
        )}
      </section>
    )
  }

  return (
    <form className="tarjeta tarjeta--tabla" onSubmit={enviar} noValidate>
      <h2 className="tarjeta__titulo">Signos vitales y somatometría</h2>
      <table className="tabla tabla--plana tabla--signos">
        <thead>
          <tr>
            <th>Signo</th>
            <th>Resultado</th>
            <th>Unidad</th>
            <th>Referencia</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          {referencias.map((r) => {
            const valor = r.campo ? numero(r.campo) : imc
            const estado = valor === null ? null : evaluar(r, valor)
            const fuera = estado === 'ALTO' || estado === 'BAJO'
            const error = r.campo ? errores[r.campo] : undefined
            return (
              <tr key={r.signo} className={fuera ? 'fila--fuera' : undefined}>
                <td>
                  {r.nombre}
                  {r.opcional && <span className="tabla__secundario"> · opcional</span>}
                </td>
                <td>
                  {r.campo ? (
                    <>
                      <input
                        aria-label={r.nombre}
                        inputMode="decimal"
                        className="tabla__entrada"
                        aria-invalid={!!error}
                        value={valores[r.campo] ?? ''}
                        onChange={(e) => setValores((v) => ({ ...v, [r.campo as string]: e.target.value }))}
                      />
                      {error && <p className="campo__error">{error}</p>}
                    </>
                  ) : (
                    <span className={fuera ? 'valor--fuera' : undefined}>{imc ?? '—'}</span>
                  )}
                </td>
                <td>{r.unidad}</td>
                <td>{referenciaTexto(r)}</td>
                <td>
                  <InsigniaMedicion estado={estado} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {registrar.error && !(registrar.error instanceof ApiError && registrar.error.errores.length > 0) && (
        <p className="aviso-error" role="alert">
          {registrar.error.message}
        </p>
      )}
      <div className="tarjeta__pie">
        <button type="submit" className="boton boton--primario" disabled={registrar.isPending}>
          {registrar.isPending ? 'Registrando…' : 'Registrar somatometría'}
        </button>
      </div>
    </form>
  )
}

/** Enfermería · Somatometría (pantallas 05–06). */
export function PaginaSomatometria() {
  const area = useArea()
  const [parametros] = useSearchParams()
  const citas = useCitasDeHoy()
  const citaId = Number(parametros.get('cita')) || null
  // Con maya-main las referencias son de la cita (dependen de la edad y el sexo del paciente).
  const referencias = useReferencias(citaId)

  const error = citas.error ?? referencias.error
  if (error) return <EstadoError codigo={error instanceof ApiError ? error.codigo : 'ERROR_INTERNO'} />
  if (!citas.data) return <p className="cargando">Cargando…</p>
  if (citaId === null) return <EnEspera citas={citas.data} />
  if (!referencias.data) return <p className="cargando">Cargando…</p>

  const cita = citas.data.find((c) => c.id === citaId)
  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">
          <Link to={`${area.base}/somatometria`}>Somatometría</Link>
        </p>
        <h1>{cita?.paciente ?? 'Cita no encontrada'}</h1>
        {cita && (
          <p className="encabezado__subtitulo">
            Exp. {cita.numeroExpediente} · Cita {cita.hora} con {cita.medico}
          </p>
        )}
      </header>
      {!cita && <p className="tarjeta__vacio">Esa cita no está entre las de hoy.</p>}
      {cita && cita.estado === 'PROGRAMADA' && (
        <p className="aviso-error" role="alert">
          Primero confirma la llegada del paciente en <Link to={`${area.base}/citas`}>{area.citas}</Link>.
        </p>
      )}
      {cita && cita.estado !== 'PROGRAMADA' && <Captura key={cita.id} cita={cita} referencias={referencias.data} />}
    </div>
  )
}
