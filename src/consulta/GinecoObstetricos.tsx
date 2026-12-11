import { useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../shared/api/cliente'
import { esMayaMain } from '../shared/api/backend'
import {
  CAMPOS_GINECO,
  aTextos,
  ginecoObstetricos,
  guardarGinecoObstetricos,
  type CampoGineco,
  type GinecoV1,
  type TextosGineco,
} from './ginecoApi'
import { Desplegable } from './Desplegable'

/**
 * Antecedentes gineco-obstétricos (NOM-004, propuesta de Angie): no aplican a todos los pacientes, así que van detrás
 * de una casilla que el médico marca (embarazo, consulta ginecológica…). Si ya se capturaron, aparecen abiertos.
 */
/** Desde esta edad, en mujeres, el apartado va abierto y marcado como obligatorio (Angie, 08/12). */
export const EDAD_GINECO_OBLIGATORIO = 12

export function GinecoObstetricos({ pacienteId, obligatorio = false }: { pacienteId: number; obligatorio?: boolean }) {
  const consulta = useQuery({
    queryKey: ['gineco-obstetricos', pacienteId],
    queryFn: () => ginecoObstetricos(pacienteId),
    enabled: esMayaMain(),
  })
  if (!esMayaMain() || consulta.isError) return null
  if (!consulta.data) return <p className="cargando">Cargando antecedentes gineco-obstétricos…</p>
  return <FormularioGineco pacienteId={pacienteId} inicial={consulta.data} obligatorio={obligatorio} />
}

function FormularioGineco({ pacienteId, inicial, obligatorio }: { pacienteId: number; inicial: GinecoV1; obligatorio: boolean }) {
  const queryClient = useQueryClient()
  const id = useId()
  const [abierto, setAbierto] = useState(inicial.registrados)
  const [textos, setTextos] = useState<TextosGineco>(() => aTextos(inicial))
  const [guardado, setGuardado] = useState(false)
  const cambiado = CAMPOS_GINECO.some((c) => textos[c] !== aTextos(inicial)[c])
  const guardar = useMutation({
    mutationFn: () => guardarGinecoObstetricos(pacienteId, textos),
    onSuccess: (g) => {
      setGuardado(true)
      queryClient.setQueryData(['gineco-obstetricos', pacienteId], g)
    },
  })
  const cambiar = (c: CampoGineco) => (e: { target: { value: string } }) => {
    setGuardado(false)
    setTextos((t) => ({ ...t, [c]: e.target.value }))
  }
  const [hoy] = useState(() => new Date().toISOString().slice(0, 10))
  const numero = (c: CampoGineco, etiqueta: string, min: number, max: number) => (
    <div className="campo">
      <label htmlFor={`${id}-${c}`}>{etiqueta}</label>
      <input id={`${id}-${c}`} type="number" inputMode="numeric" min={min} max={max} value={textos[c]} onChange={cambiar(c)} />
    </div>
  )
  const texto = (c: CampoGineco, etiqueta: string, max: number, ancho = false) => (
    <div className={ancho ? 'campo gineco__ancho' : 'campo'}>
      <label htmlFor={`${id}-${c}`}>{etiqueta}</label>
      <input id={`${id}-${c}`} type="text" maxLength={max} value={textos[c]} onChange={cambiar(c)} />
    </div>
  )
  const fecha = (c: CampoGineco, etiqueta: string) => (
    <div className="campo">
      <label htmlFor={`${id}-${c}`}>{etiqueta}</label>
      <input id={`${id}-${c}`} type="date" max={hoy} value={textos[c]} onChange={cambiar(c)} />
    </div>
  )

  const formulario = (
    <div className="gineco__cuerpo">
      <div className="gineco__grupo">
        {numero('menarcaEdad', 'Menarca (edad)', 5, 25)}
        {texto('ritmoMenstrual', 'Ritmo menstrual', 60)}
        {fecha('fechaUltimaMenstruacion', 'Fecha de última menstruación (FUM)')}
        {numero('inicioVidaSexualEdad', 'Inicio de vida sexual (edad)', 8, 80)}
      </div>
      <div className="gineco__grupo">
        {numero('gestas', 'Gestas', 0, 30)}
        {numero('partos', 'Partos', 0, 30)}
        {numero('cesareas', 'Cesáreas', 0, 30)}
        {numero('abortos', 'Abortos', 0, 30)}
      </div>
      <div className="gineco__grupo">
        {texto('anticoncepcion', 'Método anticonceptivo', 120)}
        {fecha('citologiaFecha', 'Última citología (fecha)')}
        {texto('citologiaResultado', 'Resultado de la citología', 200)}
        {fecha('mastografiaFecha', 'Última mastografía (fecha)')}
        {texto('mastografiaResultado', 'Resultado de la mastografía', 200)}
      </div>
      <div className="campo">
        <label htmlFor={`${id}-observaciones`}>Observaciones</label>
        <textarea id={`${id}-observaciones`} rows={2} maxLength={1000} value={textos.observaciones} onChange={cambiar('observaciones')} />
      </div>
      {guardado && <p className="aviso-exito" role="status">Antecedentes gineco-obstétricos guardados.</p>}
      {guardar.isError && (
        <p className="aviso-error" role="alert">
          {guardar.error instanceof ApiError && guardar.error.errores.length > 0
            ? guardar.error.errores.map((x) => x.mensaje).join(' ')
            : guardar.error.message}
        </p>
      )}
      <button type="button" className="boton boton--secundario" disabled={!cambiado || guardar.isPending} onClick={() => guardar.mutate()}>
        {guardar.isPending ? 'Guardando…' : 'Guardar antecedentes gineco-obstétricos'}
      </button>
    </div>
  )

  if (obligatorio) {
    // Mujeres de 12 años o más: va abierto y marcado como obligatorio, sin bloquear la firma (puede quedar pendiente si
    // no da tiempo, comentario de Gil del 08/12). Se contrae y se expande como los demás apartados (Angie, 10/12).
    return (
      <section className="gineco" aria-label="Antecedentes gineco-obstétricos">
        <Desplegable
          titulo="Antecedentes gineco-obstétricos · obligatorios en mujeres"
          insignia={inicial.registrados ? 'Registrados' : 'Pendientes'}
          tono={inicial.registrados ? 'exito' : 'aviso'}
        >
          {formulario}
        </Desplegable>
      </section>
    )
  }

  return (
    <section className="gineco" aria-label="Antecedentes gineco-obstétricos">
      <label className="casilla">
        <input type="checkbox" checked={abierto} onChange={(e) => setAbierto(e.target.checked)} />
        Antecedentes gineco-obstétricos
        {inicial.registrados && <span className="insignia insignia--exito">Registrados</span>}
      </label>
      {abierto && formulario}
    </section>
  )
}
