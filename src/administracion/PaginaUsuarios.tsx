import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useSesion } from '../auth/sesion'
import { ApiError } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import { Campo } from '../shared/formulario/Campo'
import { BarraBusqueda } from '../shared/formulario/BarraBusqueda'
import { normalizarBusqueda } from '../shared/texto'
import type { Rol } from '../shared/layout/menus'
import {
  PERFILES,
  fechaCorta,
  textoModalidades,
  ultimoAcceso,
  useCambiarRol,
  useCrearUsuario,
  useDesbloquear,
  useReenviarEnlace,
  useUsuarios,
  type Modalidad,
  type UsuarioPersonal,
} from './api'
import { CasillasModalidades } from './CasillasModalidades'
import { esMayaMain } from '../shared/api/backend'
import '../enfermeria/enfermeria.css'
import './administracion.css'

export function EstadoInsignia({ u }: { u: UsuarioPersonal }) {
  const [texto, tono] = {
    ACTIVO: ['Activo', 'exito'],
    BLOQUEADA: ['Bloqueada', 'aviso'],
    PENDIENTE: ['Sin contraseña', 'neutro'],
    BAJA_PROGRAMADA: ['Baja programada', 'aviso'],
    BAJA: ['Baja', 'neutro'],
    VENCIDA: ['Acceso vencido', 'neutro'],
  }[u.estado]
  const fecha = (u.estado === 'BAJA' || u.estado === 'BAJA_PROGRAMADA') && u.fechaBaja ? fechaCorta(u.fechaBaja) : null
  return (
    <span className={`insignia insignia--${tono}`} title={fecha ? `${texto} · ${fecha}` : undefined}>
      {texto}
      {fecha && (
        <>
          <br />
          {fecha}
        </>
      )}
    </span>
  )
}

/**
 * Administración · Usuarios y accesos (mockup 15): lista del personal con desbloqueo y cambio de rol, y alta rápida.
 * Con {@code soloLectura} (perfil Auditor) solo se ve la lista.
 */
export function PaginaUsuarios({ soloLectura = false }: { soloLectura?: boolean }) {
  const usuarios = useUsuarios()
  const sesion = useSesion()
  const desbloquear = useDesbloquear()
  const reenviar = useReenviarEnlace()
  const cambiarRol = useCambiarRol()
  const [editando, setEditando] = useState<{ id: number; rol: Rol; modalidades: Modalidad[]; medicoIds: number[] } | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [filtro, setFiltro] = useState('')

  if (usuarios.isError) {
    return <EstadoError codigo={usuarios.error instanceof ApiError ? usuarios.error.codigo : 'ERROR_INTERNO'} />
  }
  const institucion = sesion.data?.institucion ?? ''
  const medicos = (usuarios.data ?? []).filter((u) => u.rol === 'MEDICO' && u.estado === 'ACTIVO')
  const buscado = normalizarBusqueda(filtro)
  const visibles = (usuarios.data ?? []).filter(
    (u) => buscado === '' || normalizarBusqueda(`${u.nombre} ${u.correo} ${u.usuario}`).includes(buscado),
  )
  const error = [desbloquear, reenviar, cambiarRol].find((m) => m.isError)?.error

  return (
    <div className="administracion">
      <header className="encabezado">
        <p className="encabezado__ruta">{soloLectura ? 'Auditoría › Usuarios' : 'Administración › Usuarios'}</p>
        <h1>Usuarios y accesos</h1>
        <p className="encabezado__subtitulo">
          Cada alta, cambio de rol o desbloqueo queda en la bitácora con quién lo hizo.
        </p>
      </header>
      <div className="administracion__buscar">
        <BarraBusqueda
          etiqueta="Buscar por nombre, correo o usuario"
          placeholder="Ej. Elena, elena@hospital.mx o elena.campos"
          alBuscar={setFiltro}
        />
      </div>
      {mensaje && (
        <p className="aviso-exito" role="status">
          {mensaje}
        </p>
      )}
      {error && (
        <p className="aviso-error" role="alert">
          {error.message}
        </p>
      )}

      <div className={soloLectura ? undefined : 'administracion__columnas'}>
        <section className="tarjeta tarjeta--tabla">
          <h2 className="tarjeta__titulo">Personal de {institucion}</h2>
          {usuarios.isPending ? (
            <p className="tarjeta__vacio">Cargando…</p>
          ) : (
            <div className="administracion__tabla-scroll">
              <table className="tabla tabla--plana administracion__tabla administracion__tabla--personal">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Rol</th>
                    <th>Último acceso</th>
                    <th>Estado</th>
                    {!soloLectura && <th><span className="visualmente-oculto">Acciones</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((u) => (
                    <tr key={u.id} className={u.estado === 'BLOQUEADA' ? 'fila--bloqueada' : undefined}>
                      <td>
                        <p className="tabla__principal">{u.nombre}</p>
                        <p className="tabla__secundario" title={u.correo}>
                          {u.correo}
                        </p>
                      </td>
                      <td>
                        {editando?.id === u.id ? (
                          <select
                            aria-label={`Rol de ${u.nombre}`}
                            value={editando.rol}
                            onChange={(e) => setEditando({ ...editando, rol: e.target.value as Rol })}
                          >
                            {PERFILES.map((p) => (
                              <option key={p.rol} value={p.rol}>
                                {p.etiqueta}
                              </option>
                            ))}
                          </select>
                        ) : (
                          u.rolEtiqueta
                        )}
                        {editando?.id === u.id && editando.rol === 'ESPECIALISTA_IMAGEN' && esMayaMain() && (
                          <CasillasModalidades
                            compacta
                            valor={editando.modalidades}
                            alCambiar={(m) => setEditando({ ...editando, modalidades: m })}
                          />
                        )}
                        {editando?.id === u.id && (editando.rol === 'RECEPCION' || editando.rol === 'ENFERMERIA') && esMayaMain() && (
                          <div className="administracion__medicos">
                            {medicos.length === 0 ? (
                              <p className="tabla__secundario">No hay médicos activos.</p>
                            ) : (
                              medicos.map((m) => (
                                <label key={m.id} className="administracion__medico">
                                  <input
                                    type="checkbox"
                                    checked={editando.medicoIds.includes(m.id)}
                                    onChange={(e) =>
                                      setEditando({
                                        ...editando,
                                        medicoIds: e.target.checked
                                          ? [...editando.medicoIds, m.id]
                                          : editando.medicoIds.filter((id) => id !== m.id),
                                      })
                                    }
                                  />
                                  {m.nombre}
                                </label>
                              ))
                            )}
                          </div>
                        )}
                        {editando?.id !== u.id && u.rol === 'ESPECIALISTA_IMAGEN' && esMayaMain() && (
                          <p className="tabla__secundario">{textoModalidades(u.modalidades)}</p>
                        )}
                      </td>
                      <td className="administracion__acceso">{ultimoAcceso(u)}</td>
                      <td>
                        <EstadoInsignia u={u} />
                      </td>
                      {!soloLectura && (
                        <td className="tabla__acciones">
                          {editando?.id === u.id ? (
                            <>
                              <button
                                type="button"
                                className="boton boton--primario"
                                disabled={cambiarRol.isPending}
                                onClick={() =>
                                  cambiarRol.mutate(editando, {
                                    onSuccess: (r) => {
                                      setEditando(null)
                                      setMensaje(
                                        r.rol === 'ESPECIALISTA_IMAGEN' && esMayaMain()
                                          ? `${r.nombre}: ${r.rolEtiqueta} · ${textoModalidades(r.modalidades)}.`
                                          : `${r.nombre} ahora tiene el rol ${r.rolEtiqueta}.`,
                                      )
                                    },
                                  })
                                }
                              >
                                Guardar
                              </button>
                              <button type="button" className="enlace" onClick={() => setEditando(null)}>
                                Cancelar
                              </button>
                            </>
                          ) : u.estado === 'BLOQUEADA' ? (
                            <button
                              type="button"
                              className="boton boton--contorno"
                              disabled={desbloquear.isPending}
                              onClick={() =>
                                desbloquear.mutate(u.id, {
                                  onSuccess: (r) => setMensaje(`Se desbloqueó la cuenta de ${r.nombre}.`),
                                })
                              }
                            >
                              Desbloquear
                            </button>
                          ) : u.estado === 'PENDIENTE' ? (
                            <button
                              type="button"
                              className="enlace"
                              onClick={() =>
                                reenviar.mutate(u.id, {
                                  onSuccess: (r) => setMensaje(`Reenviamos el enlace a ${r.correo}.`),
                                })
                              }
                            >
                              Reenviar enlace
                            </button>
                          ) : u.estado === 'BAJA' ? (
                            <Link className="enlace" to="/admin/bajas">
                              Ver baja
                            </Link>
                          ) : (
                            <button
                              type="button"
                              className="enlace"
                              aria-label={`Editar ${u.nombre}`}
                              onClick={() => setEditando({ id: u.id, rol: u.rol, modalidades: u.modalidades ?? [], medicoIds: u.medicoIds ?? [] })}
                            >
                              Editar
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={soloLectura ? 4 : 5} className="tarjeta__vacio">
                        Ningún usuario coincide con «{filtro}».
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {!soloLectura && <NuevoUsuario institucion={institucion} alCrear={setMensaje} />}
      </div>
    </div>
  )
}

const CAMPOS_RAPIDOS = ['nombreCompleto', 'correo', 'rol']

function NuevoUsuario({ institucion, alCrear }: { institucion: string; alCrear: (m: string) => void }) {
  const crear = useCrearUsuario()
  const [nombre, setNombre] = useState('')
  const [correo, setCorreo] = useState('')
  const [rol, setRol] = useState<Rol>('RECEPCION_LABORATORIO')
  const errores = crear.error instanceof ApiError ? crear.error.errores : []
  const errorDe = (campo: string) => errores.find((e) => e.campo === campo)?.mensaje
  const necesitaPerfil = errores.some((e) => !CAMPOS_RAPIDOS.includes(e.campo))

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    crear.mutate(
      { nombreCompleto: nombre, correo, rol },
      {
        onSuccess: (u) => {
          alCrear(`Se creó la cuenta de ${u.nombre} (usuario ${u.usuario}). Le enviamos un correo para crear su contraseña.`)
          setNombre('')
          setCorreo('')
        },
      },
    )
  }

  return (
    <form className="tarjeta administracion__nuevo" onSubmit={enviar} aria-label="Nuevo usuario" noValidate>
      <h2>Nuevo usuario</h2>
      <Campo id="nuevo-nombre" etiqueta="Nombre completo" error={errorDe('nombreCompleto')}>
        <input
          id="nuevo-nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          aria-invalid={!!errorDe('nombreCompleto')}
        />
      </Campo>
      <Campo id="nuevo-correo" etiqueta="Correo institucional" error={errorDe('correo')}>
        <input
          id="nuevo-correo"
          type="email"
          value={correo}
          onChange={(e) => setCorreo(e.target.value)}
          aria-invalid={!!errorDe('correo')}
        />
      </Campo>
      <label className="campo">
        Rol
        <select value={rol} onChange={(e) => setRol(e.target.value as Rol)}>
          {PERFILES.map((p) => (
            <option key={p.rol} value={p.rol}>
              {p.etiqueta}
            </option>
          ))}
        </select>
      </label>
      <label className="campo">
        Institución
        <input value={institucion} readOnly />
      </label>
      {necesitaPerfil && (
        <p className="aviso-error" role="alert">
          Este perfil pide más datos (por ejemplo, cédula y especialidad). Usa <Link to="/admin/alta">Alta de personal</Link>.
        </p>
      )}
      <button type="submit" className="boton boton--primario" disabled={!nombre.trim() || !correo.trim() || crear.isPending}>
        Crear usuario
      </button>
      <p className="administracion__nota">El usuario recibe un correo para crear su contraseña.</p>
    </form>
  )
}
