import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { esMayaMain } from '../shared/api/backend'
import { ApiError } from '../shared/api/cliente'
import { SEXOS } from '../pacientes/api'
import {
  ESTADOS_CIVILES,
  corregirDatosGenerales,
  entidadesFederativas,
  fichaIdentificacion,
  type DatosGenerales,
  type FichaIdentificacion as Ficha,
} from '../pacientes/apiV1'
import { formatearFecha } from '../pacientes/curp'

/**
 * Ficha de identificación de la historia clínica (NOM-004, plan de Angie · etapa 1): se hereda del registro del
 * paciente; el médico no la vuelve a escribir, pero puede corregir un dato erróneo (estado civil, ocupación, contacto,
 * domicilio). Abierta en primera vez; plegada en subsecuente.
 */
export function FichaIdentificacion({ pacienteId, primeraVez }: { pacienteId: number; primeraVez: boolean }) {
  const clave = ['ficha-identificacion', pacienteId]
  const queryClient = useQueryClient()
  const ficha = useQuery({ queryKey: clave, queryFn: () => fichaIdentificacion(pacienteId), enabled: esMayaMain() })
  const [editando, setEditando] = useState(false)
  const [guardado, setGuardado] = useState(false)
  if (!esMayaMain() || ficha.isError) return null
  const f = ficha.data
  const dato = (valor: string | number | null | undefined) =>
    valor === null || valor === undefined || valor === '' ? <span className="ficha__sin">Sin capturar</span> : valor

  return (
    <details className="tarjeta ficha" open={primeraVez || editando} aria-label="Ficha de identificación">
      <summary className="ficha__titulo">
        Ficha de identificación <span className="ficha__origen">· tomada del registro</span>
      </summary>
      {!f ? (
        <p className="cargando">Cargando…</p>
      ) : editando ? (
        <FormularioDatosGenerales
          ficha={f}
          pacienteId={pacienteId}
          alCancelar={() => setEditando(false)}
          alGuardar={(nueva) => {
            queryClient.setQueryData(clave, nueva)
            setEditando(false)
            setGuardado(true)
          }}
        />
      ) : (
        <>
          <dl className="ficha__datos">
            <div><dt>Nombre completo</dt><dd>{f.nombreCompleto}</dd></div>
            <div><dt>Edad y sexo</dt><dd>{f.edad !== null ? `${f.edad} años` : ''} · {SEXOS[f.sexo as keyof typeof SEXOS] ?? f.sexo}</dd></div>
            <div><dt>Fecha de nacimiento</dt><dd>{formatearFecha(f.fechaNacimiento)}</dd></div>
            <div><dt>CURP</dt><dd>{f.curp}</dd></div>
            <div><dt>Estado civil</dt><dd>{dato(f.estadoCivil)}</dd></div>
            <div><dt>Ocupación</dt><dd>{dato(f.ocupacion)}</dd></div>
            <div><dt>Lugar de origen</dt><dd>{dato(f.lugarOrigen)}</dd></div>
            <div className="ficha__ancho"><dt>Residencia y domicilio</dt><dd>{dato(f.domicilio)}</dd></div>
            <div><dt>Teléfono</dt><dd>{dato(f.telefono)}</dd></div>
            <div><dt>Correo</dt><dd>{dato(f.correo)}</dd></div>
            <div className="ficha__ancho"><dt>Contacto de emergencia</dt><dd>{dato(f.contactoEmergencia)}</dd></div>
            {f.tutores.length > 0 && (
              <div className="ficha__ancho">
                <dt>Responsable o tutor</dt>
                <dd>{f.tutores.map((t) => `${t.nombre} (${t.parentesco}) · ${t.telefono}`).join(' · ')}</dd>
              </div>
            )}
          </dl>
          {guardado && <p className="aviso-exito" role="status">Datos corregidos en el registro del paciente.</p>}
          <div className="ficha__pie">
            <p className="ficha__nota">
              Si algún dato está mal, corrígelo aquí. Nombre, CURP, fecha de nacimiento y sexo los corrige recepción.
            </p>
            <button type="button" className="boton boton--secundario" onClick={() => { setGuardado(false); setEditando(true) }}>
              Corregir datos
            </button>
          </div>
        </>
      )}
    </details>
  )
}

function FormularioDatosGenerales({
  ficha,
  pacienteId,
  alCancelar,
  alGuardar,
}: {
  ficha: Ficha
  pacienteId: number
  alCancelar: () => void
  alGuardar: (f: Ficha) => void
}) {
  const [d, setD] = useState<DatosGenerales>(ficha.editables)
  const [conContacto, setConContacto] = useState(ficha.editables.contactoEmergencia !== null || ficha.menor)
  const [contacto, setContacto] = useState(ficha.editables.contactoEmergencia ?? { nombre: '', parentesco: '', telefono: '' })
  const [faltan, setFaltan] = useState<string | null>(null)
  const entidades = useQuery({ queryKey: ['entidades-federativas'], queryFn: entidadesFederativas, staleTime: Infinity })
  const guardar = useMutation({ mutationFn: (datos: DatosGenerales) => corregirDatosGenerales(pacienteId, datos), onSuccess: alGuardar })
  const dom = (campo: keyof DatosGenerales['domicilio'], valor: string) => setD({ ...d, domicilio: { ...d.domicilio, [campo]: valor } })

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const dm = d.domicilio
    const obligatorios = [d.estadoCivil, d.correo, dm.calle, dm.numeroExterior, dm.codigoPostal, dm.colonia, dm.municipioAlcaldia, dm.entidadResidencia]
    const contactoIncompleto = conContacto && (!contacto.nombre.trim() || !contacto.parentesco.trim() || !contacto.telefono.trim())
    if (obligatorios.some((v) => !v.trim()) || contactoIncompleto) {
      return setFaltan('Completa los campos marcados con * (estado civil, correo, domicilio y, si lo hay, el contacto de emergencia).')
    }
    setFaltan(null)
    guardar.mutate({ ...d, contactoEmergencia: conContacto ? contacto : null })
  }

  const campo = (id: string, etiqueta: string, valor: string, cambiar: (v: string) => void, extra: { obligatorio?: boolean; tipo?: string; max?: number } = {}) => (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}{extra.obligatorio ? ' *' : ''}</label>
      <input id={id} type={extra.tipo ?? 'text'} maxLength={extra.max} value={valor} onChange={(e) => cambiar(e.target.value)} />
    </div>
  )

  return (
    <form className="ficha__formulario" onSubmit={enviar} noValidate aria-label="Corregir datos generales">
      <div className="ficha__grupo">
        <div className="campo">
          <label htmlFor="ficha-estado-civil">Estado civil *</label>
          <select id="ficha-estado-civil" value={d.estadoCivil} onChange={(e) => setD({ ...d, estadoCivil: e.target.value })}>
            <option value="">Elige…</option>
            {Object.entries(ESTADOS_CIVILES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </div>
        {campo('ficha-ocupacion', 'Ocupación', d.ocupacion, (v) => setD({ ...d, ocupacion: v }), { max: 120 })}
        {campo('ficha-telefono', 'Teléfono', d.telefono, (v) => setD({ ...d, telefono: v }), { tipo: 'tel', max: 20 })}
        {campo('ficha-correo', 'Correo', d.correo, (v) => setD({ ...d, correo: v }), { obligatorio: true, tipo: 'email', max: 200 })}
      </div>
      <fieldset className="ficha__grupo">
        <legend>Domicilio</legend>
        {campo('ficha-calle', 'Calle', d.domicilio.calle, (v) => dom('calle', v), { obligatorio: true, max: 200 })}
        {campo('ficha-num-ext', 'Número exterior', d.domicilio.numeroExterior, (v) => dom('numeroExterior', v), { obligatorio: true, max: 20 })}
        {campo('ficha-num-int', 'Número interior', d.domicilio.numeroInterior, (v) => dom('numeroInterior', v), { max: 20 })}
        {campo('ficha-cp', 'Código postal', d.domicilio.codigoPostal, (v) => dom('codigoPostal', v), { obligatorio: true, max: 5 })}
        {campo('ficha-colonia', 'Colonia', d.domicilio.colonia, (v) => dom('colonia', v), { obligatorio: true, max: 120 })}
        {campo('ficha-municipio', 'Municipio o alcaldía', d.domicilio.municipioAlcaldia, (v) => dom('municipioAlcaldia', v), { obligatorio: true, max: 120 })}
        {campo('ficha-localidad', 'Localidad', d.domicilio.localidad, (v) => dom('localidad', v), { max: 120 })}
        <div className="campo">
          <label htmlFor="ficha-entidad">Entidad de residencia *</label>
          <select id="ficha-entidad" value={d.domicilio.entidadResidencia} onChange={(e) => dom('entidadResidencia', e.target.value)}>
            <option value="">Elige…</option>
            {(entidades.data ?? []).map((e) => <option key={e.clave} value={e.clave}>{e.nombre}</option>)}
          </select>
        </div>
      </fieldset>
      <fieldset className="ficha__grupo">
        <legend>Contacto de emergencia</legend>
        {!ficha.menor && (
          <label className="casilla ficha__ancho">
            <input type="checkbox" checked={conContacto} onChange={(e) => setConContacto(e.target.checked)} /> Tiene contacto de emergencia
          </label>
        )}
        {conContacto && (
          <>
            {campo('ficha-contacto-nombre', 'Nombre', contacto.nombre, (v) => setContacto({ ...contacto, nombre: v }), { obligatorio: true, max: 120 })}
            {campo('ficha-contacto-parentesco', 'Parentesco', contacto.parentesco, (v) => setContacto({ ...contacto, parentesco: v }), { obligatorio: true, max: 60 })}
            {campo('ficha-contacto-telefono', 'Teléfono', contacto.telefono, (v) => setContacto({ ...contacto, telefono: v }), { obligatorio: true, tipo: 'tel', max: 20 })}
          </>
        )}
      </fieldset>
      {faltan && <p className="campo__error" role="alert">{faltan}</p>}
      {guardar.isError && (
        <p className="aviso-error" role="alert">
          {guardar.error instanceof ApiError && guardar.error.errores.length > 0 ? guardar.error.errores.map((x) => x.mensaje).join(' ') : guardar.error.message}
        </p>
      )}
      <div className="ficha__acciones">
        <button type="button" className="boton boton--secundario" onClick={alCancelar}>Cancelar</button>
        <button type="submit" className="boton boton--primario" disabled={guardar.isPending}>
          {guardar.isPending ? 'Guardando…' : 'Guardar correcciones'}
        </button>
      </div>
    </form>
  )
}
