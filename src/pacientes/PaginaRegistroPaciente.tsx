import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { FormProvider, useForm, useWatch, type Path } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { useSesion } from '../auth/sesion'
import { ApiError } from '../shared/api/cliente'
import { Campo } from '../shared/formulario/Campo'
import { CampoArchivo } from '../shared/formulario/CampoArchivo'
import {
  ESTADOS_CIVILES,
  SEXOS,
  TIPOS_IDENTIFICADOR,
  useCodigoPostal,
  useEntidades,
  useRegistrarPaciente,
  buscarPacientes,
  type PacienteResumen,
} from './api'
import { calcularEdad, datosDeCurp, entidadDeCurp, formatearFecha, normalizarCurp } from './curp'
import {
  aSolicitud,
  campoDelServidor,
  esMenor,
  esquemaRegistro,
  VALORES_INICIALES,
  type FormularioRegistro,
} from './esquemaRegistro'
import { SeccionTutores } from './SeccionTutores'
import './PaginaRegistroPaciente.css'

function AvisoDuplicado({
  paciente,
  alIrAgenda,
  alDescartar,
}: {
  paciente: PacienteResumen
  alIrAgenda: () => void
  alDescartar: () => void
}) {
  return (
    <div className="aviso aviso--ambar" role="alert">
      <div>
        <p className="aviso__titulo">Ya existe un paciente con esta CURP</p>
        <p className="aviso__texto">
          {paciente.nombreCompleto} · nació el {formatearFecha(paciente.fechaNacimiento)} · Exp.{' '}
          {paciente.numeroExpediente}. No se creará un expediente duplicado.
        </p>
      </div>
      <div className="aviso__acciones">
        <button type="button" className="boton boton--primario" onClick={alIrAgenda}>
          Agenda de citas
        </button>
        <button type="button" className="boton boton--secundario" onClick={alDescartar}>
          Es otra persona
        </button>
      </div>
    </div>
  )
}

function Confirmacion({ paciente, alAgendar, alNuevo }: { paciente: PacienteResumen; alAgendar: () => void; alNuevo: () => void }) {
  return (
    <section className="tarjeta confirmacion">
      <h2>Paciente registrado</h2>
      <p>
        {paciente.nombreCompleto} · Exp. {paciente.numeroExpediente}
      </p>
      <div className="confirmacion__acciones">
        <button type="button" className="boton boton--primario" onClick={alAgendar}>
          Agendar cita
        </button>
        <button type="button" className="boton boton--secundario" onClick={alNuevo}>
          Registrar otro paciente
        </button>
      </div>
    </section>
  )
}

/** Pantalla 02 · Recepción · Registro de paciente. */
export function PaginaRegistroPaciente() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const sesion = useSesion()
  const entidades = useEntidades()
  const registrar = useRegistrarPaciente()
  const [duplicado, setDuplicado] = useState<PacienteResumen | null>(null)
  const [registrado, setRegistrado] = useState<PacienteResumen | null>(null)
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [momento] = useState(() => new Date())

  const formulario = useForm<FormularioRegistro>({
    resolver: zodResolver(esquemaRegistro),
    defaultValues: VALORES_INICIALES,
  })
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    setFocus,
    reset,
    formState: { errors },
  } = formulario

  const { control } = formulario
  const fechaNacimiento = useWatch({ control, name: 'fechaNacimiento' })
  const edad = calcularEdad(fechaNacimiento)
  const menor = esMenor(fechaNacimiento)

  const cp = useWatch({ control, name: 'domicilio.codigoPostal' })
  const fotoNombre = useWatch({ control, name: 'fotoNombre' })
  const codigoPostal = useCodigoPostal(cp)
  useEffect(() => {
    const datos = codigoPostal.data
    if (!datos) return
    setValue('domicilio.municipio', datos.municipio, { shouldValidate: true })
    setValue('domicilio.entidad', datos.entidad, { shouldValidate: true })
    if (datos.ciudad) setValue('domicilio.localidad', datos.ciudad)
    if (datos.colonias.length === 1) setValue('domicilio.colonia', datos.colonias[0], { shouldValidate: true })
  }, [codigoPostal.data, setValue])

  // Si la CURP se escribió antes de que llegara el catálogo de entidades (Render puede tardar al despertar), el selector
  // aún no tenía opciones y la entidad propuesta no se veía: se vuelve a aplicar en cuanto llega el catálogo.
  useEffect(() => {
    const lista = entidades.data ?? []
    const curp = formulario.getValues('curp')
    if (lista.length === 0 || !datosDeCurp(curp)) return
    const propuesta = entidadDeCurp(curp, lista)
    const actual = formulario.getValues('entidadNacimiento')
    if (propuesta && (!actual || actual === propuesta)) setValue('entidadNacimiento', propuesta, { shouldValidate: true })
  }, [entidades.data, formulario, setValue])

  const irAgenda = (paciente: PacienteResumen) => navigate(`/recepcion/agenda?paciente=${paciente.id}`)

  /** Al salir del campo CURP: completa fecha, sexo y entidad de nacimiento, y revisa si ya hay expediente. */
  const revisarCurp = async (texto: string) => {
    setDuplicado(null)
    const datos = datosDeCurp(texto)
    if (!datos) return
    setValue('curp', normalizarCurp(texto))
    setValue('fechaNacimiento', datos.fechaNacimiento, { shouldValidate: true })
    setValue('sexo', datos.sexo, { shouldValidate: true })
    const entidad = entidadDeCurp(texto, entidades.data ?? [])
    if (entidad) setValue('entidadNacimiento', entidad, { shouldValidate: true })
    const curp = normalizarCurp(texto)
    try {
      const encontrados = await queryClient.fetchQuery({
        queryKey: ['pacientes', 'buscar', curp],
        queryFn: () => buscarPacientes(curp),
      })
      setDuplicado(encontrados.find((p) => p.curp === curp) ?? null)
    } catch {
      // Si la consulta falla, el servidor vuelve a revisar al guardar.
    }
  }

  const descartarDuplicado = () => {
    setDuplicado(null)
    setValue('curp', '')
    setFocus('curp')
  }

  const enviar = handleSubmit((formularioValido) => {
    setErrorGeneral(null)
    registrar.mutate(aSolicitud(formularioValido), {
      onSuccess: (paciente) => {
        setRegistrado(paciente)
        void queryClient.invalidateQueries({ queryKey: ['pacientes'] })
      },
      onError: (error) => {
        if (error instanceof ApiError && error.codigo === 'PACIENTE_DUPLICADO') {
          setDuplicado(error.datos.paciente as PacienteResumen)
          window.scrollTo({ top: 0, behavior: 'smooth' })
        } else if (error instanceof ApiError && error.errores.length > 0) {
          error.errores.forEach((e, i) =>
            setError(campoDelServidor(e.campo) as Path<FormularioRegistro>, { message: e.mensaje }, { shouldFocus: i === 0 }),
          )
        } else {
          setErrorGeneral(error.message)
        }
      },
    })
  })

  const nuevo = () => {
    reset(VALORES_INICIALES)
    setRegistrado(null)
    setDuplicado(null)
  }

  if (registrado) {
    return (
      <div className="registro">
        <Encabezado />
        <Confirmacion paciente={registrado} alAgendar={() => irAgenda(registrado)} alNuevo={nuevo} />
      </div>
    )
  }

  const listaEntidades = entidades.data ?? []
  const colonias = codigoPostal.data?.colonias ?? []

  return (
    <div className="registro">
      <Encabezado />

      {duplicado && (
        <AvisoDuplicado paciente={duplicado} alIrAgenda={() => irAgenda(duplicado)} alDescartar={descartarDuplicado} />
      )}

      <FormProvider {...formulario}>
        <form className="tarjeta registro__formulario" onSubmit={enviar} noValidate>
          <fieldset className="seccion">
            <legend className="seccion__titulo">Datos de identificación</legend>
            <p className="seccion__chip">
              <span className="chip">{sesion.data?.institucion ?? 'Institución'}</span>
              Se toma de la sesión de recepción · Registro: {sesion.data?.nombre ?? '…'} ·{' '}
              {momento.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })} (queda en bitácora)
            </p>

            <div className="rejilla">
              <Campo id="tipoIdentificador" etiqueta="Tipo de identificador" obligatorio>
                <select id="tipoIdentificador" {...register('tipoIdentificador')}>
                  {Object.entries(TIPOS_IDENTIFICADOR).map(([valor, texto]) => (
                    <option key={valor} value={valor}>
                      {texto}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo
                id="identificador"
                etiqueta="Número de identificador de paciente (NSS, número de ISSSTE, etc.)"
                obligatorio
                error={errors.identificador?.message}
                className="rejilla__doble"
              >
                <input id="identificador" placeholder="XXXXX" aria-invalid={!!errors.identificador} {...register('identificador')} />
              </Campo>

              <Campo id="nombres" etiqueta="Nombre(s)" obligatorio error={errors.nombres?.message}>
                <input id="nombres" aria-invalid={!!errors.nombres} {...register('nombres')} />
              </Campo>
              <Campo id="primerApellido" etiqueta="Primer apellido" obligatorio error={errors.primerApellido?.message}>
                <input id="primerApellido" aria-invalid={!!errors.primerApellido} {...register('primerApellido')} />
              </Campo>
              <Campo id="segundoApellido" etiqueta="Segundo apellido">
                <input id="segundoApellido" {...register('segundoApellido')} />
              </Campo>

              <Campo
                id="curp"
                etiqueta="CURP"
                obligatorio
                error={errors.curp?.message}
                nota={duplicado && <p className="campo__aviso">CURP válida, pero ya está registrada.</p>}
              >
                <input
                  id="curp"
                  maxLength={18}
                  autoCapitalize="characters"
                  className={duplicado ? 'entrada--ambar' : undefined}
                  aria-invalid={!!errors.curp}
                  {...register('curp', {
                    // En cuanto la CURP está completa se proponen fecha, sexo y entidad (no hace falta salir del campo).
                    onChange: (e) => {
                      if (normalizarCurp(e.target.value).length === 18) void revisarCurp(e.target.value)
                    },
                    onBlur: (e) => {
                      void formulario.trigger('curp')
                      void revisarCurp(e.target.value)
                    },
                  })}
                />
              </Campo>
              <Campo id="fechaNacimiento" etiqueta="Fecha de nacimiento" obligatorio error={errors.fechaNacimiento?.message}>
                <input id="fechaNacimiento" type="date" aria-invalid={!!errors.fechaNacimiento} {...register('fechaNacimiento')} />
              </Campo>
              <Campo id="sexo" etiqueta="Sexo" obligatorio error={errors.sexo?.message}>
                <select id="sexo" aria-invalid={!!errors.sexo} {...register('sexo')}>
                  <option value="">Elige</option>
                  {Object.entries(SEXOS).map(([valor, texto]) => (
                    <option key={valor} value={valor}>
                      {texto}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo id="edad" etiqueta="Edad">
                <input id="edad" readOnly value={edad === null ? '' : `${edad} años (se calcula sola)`} placeholder="Se calcula sola" />
              </Campo>
              <Campo id="estadoCivil" etiqueta="Estado civil" obligatorio error={errors.estadoCivil?.message}>
                <select id="estadoCivil" aria-invalid={!!errors.estadoCivil} {...register('estadoCivil')}>
                  <option value="">Elige</option>
                  {Object.entries(ESTADOS_CIVILES).map(([valor, texto]) => (
                    <option key={valor} value={valor}>
                      {texto}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="ocupacion" etiqueta="Ocupación">
                <input id="ocupacion" {...register('ocupacion')} />
              </Campo>

              <Campo id="entidadNacimiento" etiqueta="Entidad federativa" obligatorio error={errors.entidadNacimiento?.message}>
                <select id="entidadNacimiento" aria-invalid={!!errors.entidadNacimiento} {...register('entidadNacimiento')}>
                  <option value="">Elige</option>
                  {listaEntidades.map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="telefono" etiqueta="Teléfono" error={errors.telefono?.message}>
                <input id="telefono" type="tel" placeholder="55 0000 0000" aria-invalid={!!errors.telefono} {...register('telefono')} />
              </Campo>
              <Campo id="correo" etiqueta="Correo electrónico" error={errors.correo?.message}>
                <input id="correo" type="email" aria-invalid={!!errors.correo} {...register('correo')} />
              </Campo>

              <Campo id="rfc" etiqueta="RFC" error={errors.rfc?.message}>
                <input id="rfc" maxLength={13} aria-invalid={!!errors.rfc} {...register('rfc')} />
              </Campo>
              <div className="rejilla__doble">
                <CampoArchivo
                  descripcion="Foto del paciente (JPG o PNG, máx. 10 MB)"
                  aceptar=".jpg,.jpeg,.png"
                  etiquetaBoton="Adjuntar foto"
                  conCamara
                  nombreActual={fotoNombre}
                  alSubir={(archivo) => {
                    setValue('fotoArchivoId', archivo.id)
                    setValue('fotoNombre', archivo.nombre)
                  }}
                />
              </div>
            </div>
          </fieldset>

          <fieldset className="seccion">
            <legend className="seccion__titulo">Domicilio y residencia</legend>
            <p className="seccion__nota">
              Al escribir el código postal se llenan colonia, municipio o alcaldía y entidad (catálogo SEPOMEX / INEGI).
            </p>
            <div className="rejilla">
              <Campo id="calle" etiqueta="Calle" obligatorio error={errors.domicilio?.calle?.message}>
                <input id="calle" aria-invalid={!!errors.domicilio?.calle} {...register('domicilio.calle')} />
              </Campo>
              <Campo id="numeroExterior" etiqueta="Número exterior" obligatorio error={errors.domicilio?.numeroExterior?.message}>
                <input id="numeroExterior" aria-invalid={!!errors.domicilio?.numeroExterior} {...register('domicilio.numeroExterior')} />
              </Campo>
              <Campo id="numeroInterior" etiqueta="Número interior">
                <input id="numeroInterior" {...register('domicilio.numeroInterior')} />
              </Campo>

              <Campo
                id="codigoPostal"
                etiqueta="Código postal"
                obligatorio
                error={errors.domicilio?.codigoPostal?.message}
                nota={codigoPostal.isError && <p className="campo__aviso">{codigoPostal.error.message}</p>}
              >
                <input
                  id="codigoPostal"
                  inputMode="numeric"
                  maxLength={5}
                  aria-invalid={!!errors.domicilio?.codigoPostal}
                  {...register('domicilio.codigoPostal')}
                />
              </Campo>
              <Campo id="colonia" etiqueta="Colonia" obligatorio error={errors.domicilio?.colonia?.message}>
                <input id="colonia" list="colonias-cp" aria-invalid={!!errors.domicilio?.colonia} {...register('domicilio.colonia')} />
                <datalist id="colonias-cp">
                  {colonias.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Campo>
              <Campo id="municipio" etiqueta="Municipio o alcaldía" obligatorio error={errors.domicilio?.municipio?.message}>
                <input id="municipio" aria-invalid={!!errors.domicilio?.municipio} {...register('domicilio.municipio')} />
              </Campo>

              <Campo id="entidadResidencia" etiqueta="Entidad de residencia" obligatorio error={errors.domicilio?.entidad?.message}>
                <select id="entidadResidencia" aria-invalid={!!errors.domicilio?.entidad} {...register('domicilio.entidad')}>
                  <option value="">Elige</option>
                  {listaEntidades
                    .filter((e) => e !== 'Nacido en el extranjero')
                    .map((e) => (
                      <option key={e} value={e}>
                        {e}
                      </option>
                    ))}
                </select>
              </Campo>
              <Campo id="localidad" etiqueta="Localidad">
                <input id="localidad" {...register('domicilio.localidad')} />
              </Campo>
            </div>
          </fieldset>

          <fieldset className="seccion">
            <legend className="seccion__titulo">Contacto de emergencia o responsable</legend>
            <p className="seccion__nota">Opcional para adultos.</p>
            <div className="rejilla">
              <Campo id="contactoNombre" etiqueta="Nombre completo del contacto">
                <input id="contactoNombre" {...register('contactoEmergencia.nombre')} />
              </Campo>
              <Campo id="contactoParentesco" etiqueta="Parentesco del contacto">
                <input id="contactoParentesco" {...register('contactoEmergencia.parentesco')} />
              </Campo>
              <Campo id="contactoTelefono" etiqueta="Teléfono del contacto" error={errors.contactoEmergencia?.telefono?.message}>
                <input id="contactoTelefono" type="tel" {...register('contactoEmergencia.telefono')} />
              </Campo>
            </div>
          </fieldset>

          <SeccionTutores activa={menor} />

          <p className="registro__nota">* Campos obligatorios.</p>
          {errorGeneral && (
            <p className="campo__error" role="status">
              {errorGeneral}
            </p>
          )}

          <div className="registro__acciones">
            <button type="button" className="boton boton--secundario" onClick={nuevo}>
              Cancelar
            </button>
            <button type="submit" className="boton boton--primario" disabled={registrar.isPending}>
              {registrar.isPending ? 'Guardando…' : 'Guardar paciente'}
            </button>
          </div>
        </form>
      </FormProvider>
    </div>
  )
}

function Encabezado() {
  return (
    <header className="encabezado">
      <p className="encabezado__ruta">Recepción › Pacientes</p>
      <h1>Registro de paciente</h1>
      <p className="encabezado__subtitulo">Un solo expediente por persona. La CURP identifica al paciente.</p>
    </header>
  )
}
