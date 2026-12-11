import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useSesion } from '../auth/sesion'
import { hoyIso } from '../auditoria/api'
import { ApiError } from '../shared/api/cliente'
import type { Rol } from '../shared/layout/menus'
import { PERFILES, etiquetaRol, useCrearUsuario, useUsuarios, type Alta, type Modalidad, type UsuarioPersonal } from './api'
import { CasillasModalidades } from './CasillasModalidades'
import { esMayaMain } from '../shared/api/backend'
import '../enfermeria/enfermeria.css'
import './administracion.css'

type Datos = Record<string, string>

const NOTA_PERFIL: Partial<Record<Rol, string>> = {
  MEDICO:
    'El médico firma notas, solicitudes y diagnósticos con su cédula. Aparece en la agenda y en el directorio del portal.',
  RECEPCION: 'Recepción registra pacientes y agenda citas de las agendas que gestiona.',
  ESPECIALISTA_IMAGEN: 'El radiólogo interpreta y firma informes de imagen de su especialidad.',
}

/** Administración · Alta de personal por perfil (mockup 16): los datos que se piden cambian según el perfil. */
export function PaginaAltaPersonal() {
  const sesion = useSesion()
  const crear = useCrearUsuario()
  const personal = useUsuarios()
  const navegar = useNavigate()
  const [rol, setRol] = useState<Rol>('MEDICO')
  const [d, setD] = useState<Datos>({ fechaAlta: hoyIso(), duracionCitaMin: '30', turno: 'Matutino' })
  const [creado, setCreado] = useState<UsuarioPersonal | null>(null)
  const [modalidades, setModalidades] = useState<Modalidad[]>([])
  const [medicoIds, setMedicoIds] = useState<number[]>([])

  const medicos = (personal.data ?? []).filter((u) => u.rol === 'MEDICO' && u.estado === 'ACTIVO')

  const errores = crear.error instanceof ApiError ? crear.error.errores : []
  const errorDe = (campo: string) => errores.find((e) => e.campo === campo)?.mensaje
  const valor = (campo: string) => d[campo] ?? ''
  const cambiar = (campo: string, v: string) => setD({ ...d, [campo]: v })

  const campo = (id: string, etiqueta: string, opciones: { obligatorio?: boolean; tipo?: string; ayuda?: string; control?: ReactNode } = {}) => (
    <div className="campo">
      <label htmlFor={`alta-${id}`}>
        {etiqueta}
        {opciones.obligatorio && <span aria-hidden="true"> *</span>}
      </label>
      {opciones.control ?? (
        <input
          id={`alta-${id}`}
          type={opciones.tipo ?? 'text'}
          value={valor(id)}
          required={opciones.obligatorio}
          aria-invalid={!!errorDe(id)}
          placeholder={opciones.ayuda}
          onChange={(e) => cambiar(id, e.target.value)}
        />
      )}
      {errorDe(id) && <p className="campo__error">{errorDe(id)}</p>}
    </div>
  )

  const select = (id: string, valores: string[]) => (
    <select id={`alta-${id}`} value={valor(id)} aria-invalid={!!errorDe(id)} onChange={(e) => cambiar(id, e.target.value)}>
      <option value="">Elige…</option>
      {valores.map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </select>
  )

  const completo =
    !!valor('nombreCompleto').trim() &&
    !!valor('curp').trim() &&
    !!valor('correo').trim() &&
    !!valor('fechaAlta') &&
    (rol !== 'MEDICO' || (!!valor('cedulaProfesional').trim() && !!valor('especialidad').trim())) &&
    (rol !== 'ESPECIALISTA_IMAGEN' || !!valor('especialidad')) &&
    (rol !== 'RECEPCION' || !!valor('area').trim())

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const texto = (c: string) => valor(c).trim() || undefined
    const alta: Alta = {
      rol,
      nombreCompleto: valor('nombreCompleto').trim(),
      correo: valor('correo').trim(),
      curp: texto('curp'),
      telefono: texto('telefono'),
      fechaAlta: texto('fechaAlta'),
      cedulaProfesional: texto('cedulaProfesional'),
    }
    if (rol === 'MEDICO') {
      Object.assign(alta, {
        especialidad: texto('especialidad'),
        cedulaEspecialidad: texto('cedulaEspecialidad'),
        consultorio: texto('consultorio'),
        horario: texto('horario'),
        duracionCitaMin: valor('duracionCitaMin') ? Number(valor('duracionCitaMin')) : undefined,
      })
    } else if (rol === 'RECEPCION') {
      Object.assign(alta, { area: texto('area'), turno: texto('turno'), agendas: texto('agendas'), cedulaProfesional: undefined })
    } else {
      Object.assign(alta, {
        especialidad: rol === 'ESPECIALISTA_IMAGEN' ? texto('especialidad') : undefined,
        area: texto('area'),
        vigenciaHasta: texto('vigenciaHasta'),
        modalidades: rol === 'ESPECIALISTA_IMAGEN' ? modalidades : undefined,
      })
    }
    if (rol === 'RECEPCION' || rol === 'ENFERMERIA') alta.medicoIds = medicoIds
    crear.mutate(alta, {
      onSuccess: (u) => {
        setCreado(u)
        setD({ fechaAlta: hoyIso(), duracionCitaMin: '30', turno: 'Matutino' })
        setModalidades([])
        setMedicoIds([])
      },
    })
  }

  return (
    <div className="administracion">
      <header className="encabezado">
        <p className="encabezado__ruta">Administración › Usuarios › Nuevo</p>
        <h1>Alta de personal</h1>
        <p className="encabezado__subtitulo">
          Los datos que se piden cambian según el perfil. El rol define qué puede ver y hacer en el sistema.
        </p>
      </header>

      {creado && (
        <p className="aviso-exito" role="status">
          Se dio de alta a {creado.nombre} como {creado.rolEtiqueta} (usuario <strong>{creado.usuario}</strong>). Le enviamos un
          correo a {creado.correo} para que defina su contraseña. <Link to="/admin/usuarios">Ver usuarios</Link>
        </p>
      )}

      <section className="tarjeta administracion__seccion" aria-labelledby="alta-perfil">
        <h2 id="alta-perfil">1 · Perfil</h2>
        <div className="administracion__perfiles" role="group" aria-label="Perfil">
          {PERFILES.map((p) => (
            <button
              key={p.rol}
              type="button"
              aria-pressed={rol === p.rol}
              className={`administracion__perfil${rol === p.rol ? ' administracion__perfil--activo' : ''}`}
              onClick={() => setRol(p.rol)}
            >
              {p.etiqueta}
            </button>
          ))}
        </div>
      </section>

      <form className="tarjeta administracion__seccion" onSubmit={enviar} noValidate aria-label="Datos del alta">
        <h2>2 · Datos generales</h2>
        <div className="administracion__rejilla">
          {campo('nombreCompleto', 'Nombre completo', { obligatorio: true })}
          {campo('curp', 'CURP', { obligatorio: true })}
          {campo('correo', 'Correo institucional', { obligatorio: true, tipo: 'email' })}
          {campo('telefono', 'Teléfono', { tipo: 'tel' })}
          {campo('institucion', 'Institución', {
            obligatorio: true,
            control: <input id="alta-institucion" value={sesion.data?.institucion ?? ''} readOnly />,
          })}
          {campo('fechaAlta', 'Fecha de alta', { obligatorio: true, tipo: 'date' })}
        </div>

        <h2>3 · Datos del perfil: {etiquetaRol(rol)}</h2>
        <div className="administracion__rejilla">
          {rol === 'MEDICO' && (
            <>
              {campo('cedulaProfesional', 'Cédula profesional', { obligatorio: true })}
              {campo('especialidad', 'Especialidad', { obligatorio: true, ayuda: 'Ej. Medicina interna' })}
              {campo('cedulaEspecialidad', 'Cédula de especialidad')}
              {campo('consultorio', 'Consultorio', { ayuda: 'Ej. Consultorio 14' })}
              {campo('horario', 'Horario de consulta', { ayuda: 'Ej. Lun a vie · 08:00 – 14:00' })}
              {campo('duracionCitaMin', 'Duración de cita', {
                control: (
                  <select id="alta-duracionCitaMin" value={valor('duracionCitaMin')} onChange={(e) => cambiar('duracionCitaMin', e.target.value)}>
                    {['15', '20', '30', '45', '60'].map((m) => (
                      <option key={m} value={m}>
                        {m} minutos
                      </option>
                    ))}
                  </select>
                ),
              })}
            </>
          )}
          {rol === 'RECEPCION' && (
            <>
              {campo('area', 'Área', { obligatorio: true, ayuda: 'Ej. Consulta externa' })}
              {campo('turno', 'Turno', { control: select('turno', ['Matutino', 'Vespertino', 'Nocturno', 'Mixto']) })}
            </>
          )}
          {(rol === 'RECEPCION' || rol === 'ENFERMERIA') && (
            <div className="campo administracion__ancho">
              <span className="campo__etiqueta">Médicos cuyo consultorio atiende</span>
              <p className="administracion__nota">
                Verá sus citas en «Citas del consultorio» y podrá confirmar la llegada. Sin ninguno, será recepción general.
              </p>
              {medicos.length === 0 ? (
                <p className="campo__error">Aún no hay médicos activos. Cree primero el perfil del médico.</p>
              ) : (
                <div className="administracion__medicos">
                  {medicos.map((m) => (
                    <label key={m.id} className="administracion__medico">
                      <input
                        type="checkbox"
                        checked={medicoIds.includes(m.id)}
                        onChange={(e) =>
                          setMedicoIds(e.target.checked ? [...medicoIds, m.id] : medicoIds.filter((id) => id !== m.id))
                        }
                      />
                      {m.nombre}
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
          {rol !== 'MEDICO' && rol !== 'RECEPCION' && (
            <>
              {rol === 'ESPECIALISTA_IMAGEN' &&
                campo('especialidad', 'Especialidad', {
                  obligatorio: true,
                  control: (
                    <select
                      id="alta-especialidad"
                      value={valor('especialidad')}
                      aria-invalid={!!errorDe('especialidad')}
                      onChange={(e) => {
                        cambiar('especialidad', e.target.value)
                        // Punto de partida: la ultrasonidista, solo ultrasonido; el radiólogo, las tres.
                        setModalidades(e.target.value === 'Ultrasonido' ? ['US'] : e.target.value === 'Radiología' ? ['US', 'DX', 'CT'] : [])
                      }}
                    >
                      <option value="">Elige…</option>
                      <option value="Radiología">Radiología</option>
                      <option value="Ultrasonido">Ultrasonido</option>
                    </select>
                  ),
                })}
              {rol === 'ESPECIALISTA_IMAGEN' && esMayaMain() && (
                <div className="campo administracion__ancho">
                  <CasillasModalidades valor={modalidades} alCambiar={setModalidades} />
                </div>
              )}
              {campo('cedulaProfesional', 'Cédula profesional (si aplica)')}
              {campo('area', 'Área o equipo', { ayuda: rol === 'LABORATORISTA' ? 'Ej. Química clínica' : undefined })}
              {campo('vigenciaHasta', 'Vigencia del acceso', { tipo: 'date' })}
            </>
          )}
        </div>

        <p className="administracion__nota">
          {NOTA_PERFIL[rol] ?? ''} Para Recepción se piden área, turno y agendas; para los demás perfiles, cédula si aplica, área o
          equipo y vigencia del acceso.
        </p>
        {crear.isError && errores.length === 0 && (
          <p className="aviso-error" role="alert">
            {crear.error.message}
          </p>
        )}
        <div className="administracion__pie">
          <p className="administracion__nota">Al crear la cuenta se envía un correo para que la persona defina su contraseña.</p>
          <button type="button" className="boton boton--secundario" onClick={() => navegar('/admin/usuarios')}>
            Cancelar
          </button>
          <button type="submit" className="boton boton--primario" disabled={!completo || crear.isPending}>
            Dar de alta
          </button>
        </div>
      </form>
    </div>
  )
}
