import { useEffect, useState } from 'react'
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form'
import { Campo } from '../shared/formulario/Campo'
import { CampoArchivo } from '../shared/formulario/CampoArchivo'
import { BuscadorPacientes } from './BuscadorPacientes'
import { TUTOR_VACIO, type FormularioRegistro } from './esquemaRegistro'

function TutorCampos({ indice, alQuitar }: { indice: number; alQuitar?: () => void }) {
  const {
    register,
    control,
    setValue,
    formState: { errors },
  } = useFormContext<FormularioRegistro>()
  const [buscando, setBuscando] = useState(false)
  const error = errors.tutores?.[indice]
  const ruta = `tutores.${indice}` as const
  const documentoNombre = useWatch({ control, name: `${ruta}.documentoNombre` })
  const id = (campo: string) => `tutor-${indice}-${campo}`

  return (
    <div className="tutor">
      {indice > 0 && <h3 className="tutor__titulo">Segundo tutor</h3>}
      <div className="tutor__acciones">
        <button type="button" className="boton boton--secundario" onClick={() => setBuscando(true)}>
          Buscar paciente existente
        </button>
        <button type="button" className="boton boton--secundario" onClick={() => setBuscando(false)}>
          Registrar nuevo tutor
        </button>
        {alQuitar && (
          <button type="button" className="enlace" onClick={alQuitar}>
            Quitar segundo tutor
          </button>
        )}
      </div>

      {buscando && (
        <BuscadorPacientes
          alSeleccionar={(p) => {
            const opciones = { shouldValidate: true }
            setValue(`${ruta}.curp`, p.curp, opciones)
            setValue(`${ruta}.nombreCompleto`, p.nombreCompleto, opciones)
            setValue(`${ruta}.telefono`, p.telefono ?? '', opciones)
            setValue(`${ruta}.correo`, p.correo ?? '', opciones)
            setBuscando(false)
          }}
        />
      )}

      <div className="rejilla">
        <Campo id={id('curp')} etiqueta="CURP del tutor" obligatorio error={error?.curp?.message}>
          <input id={id('curp')} aria-invalid={!!error?.curp} {...register(`${ruta}.curp`)} />
        </Campo>
        <Campo id={id('nombre')} etiqueta="Nombre completo" obligatorio error={error?.nombreCompleto?.message}>
          <input id={id('nombre')} aria-invalid={!!error?.nombreCompleto} {...register(`${ruta}.nombreCompleto`)} />
        </Campo>
        <Campo id={id('parentesco')} etiqueta="Parentesco" obligatorio error={error?.parentesco?.message}>
          <input id={id('parentesco')} aria-invalid={!!error?.parentesco} {...register(`${ruta}.parentesco`)} />
        </Campo>
        <Campo id={id('telefono')} etiqueta="Teléfono" obligatorio error={error?.telefono?.message}>
          <input id={id('telefono')} type="tel" aria-invalid={!!error?.telefono} {...register(`${ruta}.telefono`)} />
        </Campo>
        <Campo id={id('correo')} etiqueta="Correo electrónico" obligatorio error={error?.correo?.message}>
          <input id={id('correo')} type="email" aria-invalid={!!error?.correo} {...register(`${ruta}.correo`)} />
        </Campo>
        <Campo id={id('documento')} etiqueta="Documento que acredita" obligatorio error={error?.documentoAcredita?.message}>
          <input
            id={id('documento')}
            placeholder="Acta de nacimiento del menor"
            aria-invalid={!!error?.documentoAcredita}
            {...register(`${ruta}.documentoAcredita`)}
          />
        </Campo>
      </div>

      <CampoArchivo
        descripcion="Adjunta el acta de nacimiento o la resolución judicial (PDF o foto, máx. 10 MB)"
        aceptar=".pdf,.jpg,.jpeg,.png"
        nombreActual={documentoNombre}
        alSubir={(archivo) => {
          setValue(`${ruta}.documentoArchivoId`, archivo.id)
          setValue(`${ruta}.documentoNombre`, archivo.nombre)
        }}
      />

      <div className="casilla">
        <input id={id('aviso')} type="checkbox" {...register(`${ruta}.aceptaAvisoPrivacidad`)} />
        <label htmlFor={id('aviso')}>El tutor acepta el aviso de privacidad y el tratamiento de los datos del menor.</label>
      </div>
      {error?.aceptaAvisoPrivacidad && <p className="campo__error">{error.aceptaAvisoPrivacidad.message}</p>}
    </div>
  )
}

/** Obligatoria si el paciente es menor de 18 años; se activa sola según la fecha de nacimiento. */
export function SeccionTutores({ activa }: { activa: boolean }) {
  const {
    control,
    formState: { errors },
  } = useFormContext<FormularioRegistro>()
  const { fields, append, remove, replace } = useFieldArray({ control, name: 'tutores' })

  useEffect(() => {
    if (activa && fields.length === 0) append(TUTOR_VACIO)
    if (!activa && fields.length > 0) replace([])
  }, [activa, fields.length, append, replace])

  return (
    <fieldset className="seccion">
      <legend className="seccion__titulo">Tutor o responsable legal</legend>
      <p className="seccion__nota">
        Obligatorio si el paciente tiene menos de 18 años: si la fecha de nacimiento indica que es menor, esta sección
        se activa y no se puede guardar sin ella.
      </p>

      {!activa && <p className="seccion__inactiva">No aplica: el paciente es mayor de edad o falta la fecha de nacimiento.</p>}

      {activa &&
        fields.map((campo, indice) => (
          <TutorCampos key={campo.id} indice={indice} alQuitar={indice > 0 ? () => remove(indice) : undefined} />
        ))}

      {errors.tutores?.message && <p className="campo__error">{errors.tutores.message}</p>}

      {activa && fields.length < 2 && (
        <button type="button" className="enlace" onClick={() => append(TUTOR_VACIO)}>
          + Agregar segundo tutor
        </button>
      )}
    </fieldset>
  )
}
