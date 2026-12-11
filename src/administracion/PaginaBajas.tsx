import { useEffect, useRef, useState } from 'react'
import { useSesion } from '../auth/sesion'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { BarraBusqueda } from '../shared/formulario/BarraBusqueda'
import { normalizarBusqueda } from '../shared/texto'
import {
  useDarDeBaja,
  useImpactoBaja,
  useMedicos,
  useReactivar,
  useUsuarios,
  type Impacto,
  type UsuarioPersonal,
} from './api'
import { EstadoInsignia } from './PaginaUsuarios'
import '../enfermeria/enfermeria.css'
import './administracion.css'

/** Último día del mes en curso: la fecha efectiva más común (fin de contrato). */
function finDeMes(): string {
  const hoy = new Date()
  const fin = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0)
  return `${fin.getFullYear()}-${String(fin.getMonth() + 1).padStart(2, '0')}-${String(fin.getDate()).padStart(2, '0')}`
}

function textoImpacto(i: Impacto) {
  const partes = []
  if (i.citasPendientes > 0) partes.push(i.citasPendientes === 1 ? '1 cita sin reasignar' : `${i.citasPendientes} citas sin reasignar`)
  if (i.notasSinFirmar > 0) partes.push(i.notasSinFirmar === 1 ? '1 nota sin firmar' : `${i.notasSinFirmar} notas sin firmar`)
  return `Tiene ${partes.join(' y ')}.`
}

/** Administración · Baja de personal (mockup 17): desactiva el acceso; nunca borra al usuario. */
export function PaginaBajas() {
  const usuarios = useUsuarios()
  const sesion = useSesion()
  const reactivar = useReactivar()
  const [baja, setBaja] = useState<UsuarioPersonal | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [filtro, setFiltro] = useState('')

  if (usuarios.isError) {
    return <EstadoError codigo={usuarios.error instanceof ApiError ? usuarios.error.codigo : 'ERROR_INTERNO'} />
  }

  const buscado = normalizarBusqueda(filtro)
  const visibles = (usuarios.data ?? []).filter(
    (u) =>
      buscado === '' ||
      normalizarBusqueda(`${u.nombre} ${u.correo} ${u.rolEtiqueta} ${u.motivoBaja ?? ''}`).includes(buscado),
  )

  return (
    <div className="administracion">
      <header className="encabezado">
        <p className="encabezado__ruta">Administración › Bajas</p>
        <h1>Baja de personal</h1>
        <p className="encabezado__subtitulo">
          La baja desactiva el acceso; nunca borra al usuario. Sus notas, firmas y bitácora se conservan.
        </p>
      </header>
      <div className="administracion__buscar">
        <BarraBusqueda
          etiqueta="Buscar por nombre, correo, rol o motivo"
          placeholder="Ej. Patricia, patricia@hospital.mx o Médico"
          alBuscar={setFiltro}
        />
      </div>
      {mensaje && (
        <p className="aviso-exito" role="status">
          {mensaje}
        </p>
      )}
      {reactivar.isError && (
        <p className="aviso-error" role="alert">
          {reactivar.error.message}
        </p>
      )}

      <section className="tarjeta tarjeta--tabla">
        <h2 className="tarjeta__titulo">Personal de {sesion.data?.institucion ?? ''}</h2>
        {usuarios.isPending ? (
          <p className="tarjeta__vacio">Cargando…</p>
        ) : (
          <div className="administracion__tabla-scroll">
            <table className="tabla tabla--plana administracion__tabla administracion__tabla--bajas">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Rol</th>
                  <th>Estado</th>
                  <th>
                    <span className="visualmente-oculto">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <p className="tabla__principal">{u.nombre}</p>
                      <p className="tabla__secundario">{u.correo}</p>
                    </td>
                    <td>{u.rolEtiqueta}</td>
                    <td>
                      <EstadoInsignia u={u} />
                      {u.motivoBaja && <p className="tabla__secundario">{u.motivoBaja}</p>}
                    </td>
                    <td className="tabla__acciones">
                      {u.usuario === sesion.data?.usuario ? (
                        <span className="tabla__secundario">Tu cuenta</span>
                      ) : u.estado === 'BAJA' || u.estado === 'BAJA_PROGRAMADA' ? (
                        <button
                          type="button"
                          className="enlace"
                          aria-label={`Reactivar a ${u.nombre}`}
                          disabled={reactivar.isPending}
                          onClick={() => reactivar.mutate(u.id, { onSuccess: (r) => setMensaje(`${r.nombre} vuelve a tener acceso.`) })}
                        >
                          {u.estado === 'BAJA' ? 'Reactivar' : 'Cancelar baja'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="boton boton--secundario"
                          aria-label={`Dar de baja a ${u.nombre}`}
                          onClick={() => setBaja(u)}
                        >
                          Dar de baja
                        </button>
                      )}
                    </td>
                    </tr>
                  ))}
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={4} className="tarjeta__vacio">
                        Ningún usuario coincide con «{filtro}».
                      </td>
                    </tr>
                  )}
                </tbody>
            </table>
          </div>
        )}
      </section>

      {baja && (
        <DialogoBaja
          usuario={baja}
          alCerrar={() => setBaja(null)}
          alTerminar={(r) => {
            setBaja(null)
            setMensaje(
              r.estado === 'BAJA'
                ? `${r.nombre} quedó dado de baja. Ya no puede iniciar sesión.`
                : `La baja de ${r.nombre} quedó programada para el ${r.fechaBaja?.split('-').reverse().join('/')}.`,
            )
          }}
        />
      )}
    </div>
  )
}

function DialogoBaja({
  usuario,
  alCerrar,
  alTerminar,
}: {
  usuario: UsuarioPersonal
  alCerrar: () => void
  alTerminar: (u: UsuarioPersonal) => void
}) {
  const [motivo, setMotivo] = useState('')
  const [fecha, setFecha] = useState(finDeMes())
  const [reasignarA, setReasignarA] = useState('')
  const [avisar, setAvisar] = useState(true)
  const impacto = useImpactoBaja(usuario.id, fecha)
  const medicos = useMedicos()
  const darDeBaja = useDarDeBaja()
  const dialogo = useRef<HTMLDivElement>(null)

  useEffect(() => {
    dialogo.current?.querySelector<HTMLElement>('input, select, button')?.focus()
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && alCerrar()
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [alCerrar])

  const i = impacto.data
  const conCitas = (i?.citasPendientes ?? 0) > 0
  const conNotas = (i?.notasSinFirmar ?? 0) > 0
  const listo = !!motivo.trim() && !!fecha && !!i && !conNotas && (!conCitas || !!reasignarA)
  const errores = darDeBaja.error instanceof ApiError ? darDeBaja.error.errores : []

  return (
    <div className="dialogo__fondo">
      <div
        ref={dialogo}
        className="dialogo"
        role="dialog"
        aria-modal="true"
        aria-labelledby="baja-titulo"
      >
        <h2 id="baja-titulo">Dar de baja a {usuario.nombre}</h2>
        <p>Ya no podrá iniciar sesión desde la fecha efectiva. Sus notas y firmas anteriores se conservan en los expedientes.</p>
        {i && (conCitas || conNotas) && (
          <div className="dialogo__aviso" role="alert">
            <p className="dialogo__aviso-titulo">{textoImpacto(i)}</p>
            <p>
              {conCitas && conNotas
                ? 'Reasigna las citas y pide que firme o cancele la nota antes de la baja.'
                : conCitas
                  ? 'Elige a qué médico pasan las citas desde la fecha efectiva.'
                  : 'Pide que firme o cancele la nota antes de la baja.'}
            </p>
          </div>
        )}
        <label className="campo">
          <span>
            Motivo <span aria-hidden="true">*</span>
          </span>
          <input
            list="motivos-baja"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Término de contrato"
            aria-invalid={errores.some((e) => e.campo === 'motivo')}
          />
          <datalist id="motivos-baja">
            <option value="Término de contrato" />
            <option value="Renuncia voluntaria" />
            <option value="Jubilación" />
            <option value="Cambio de adscripción" />
          </datalist>
        </label>
        <div className="dialogo__fila">
          <label className="campo">
            <span>
              Fecha efectiva <span aria-hidden="true">*</span>
            </span>
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </label>
          {conCitas && (
            <label className="campo">
              <span>
                Reasignar citas a <span aria-hidden="true">*</span>
              </span>
              <select value={reasignarA} onChange={(e) => setReasignarA(e.target.value)} aria-invalid={!reasignarA}>
                <option value="">Elige un médico</option>
                {(medicos.data ?? [])
                  .filter((m) => m.id !== usuario.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </div>
        {conCitas && (
          <label className="casilla">
            <input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} />
            Avisar por correo a los pacientes con cita
          </label>
        )}
        {darDeBaja.isError && (
          <p className="aviso-error" role="alert">
            {errores[0]?.mensaje ?? darDeBaja.error.message}
          </p>
        )}
        <div className="dialogo__acciones">
          <button type="button" className="boton boton--secundario" onClick={alCerrar}>
            Cancelar
          </button>
          <button
            type="button"
            className="boton boton--peligro"
            disabled={!listo || darDeBaja.isPending}
            onClick={() =>
              darDeBaja.mutate(
                {
                  id: usuario.id,
                  baja: {
                    motivo: motivo.trim(),
                    fechaEfectiva: fecha,
                    reasignarA: conCitas ? Number(reasignarA) : undefined,
                    avisarPacientes: conCitas && avisar,
                  },
                },
                { onSuccess: alTerminar },
              )
            }
          >
            Confirmar baja
          </button>
        </div>
      </div>
    </div>
  )
}
