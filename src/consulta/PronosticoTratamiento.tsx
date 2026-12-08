import { useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Desplegable } from './Desplegable'
import { ApiError } from '../shared/api/cliente'
import { esMayaMain } from '../shared/api/backend'
import {
  PRONOSTICOS,
  VIAS,
  aPronostico,
  dePronostico,
  guardarPronostico,
  pronostico,
  type MedicamentoV1,
  type PronosticoRespuesta,
  type PronosticoV1,
} from './historiaApi'

/**
 * Historia clínica · Pronóstico e indicación terapéutica (NOM-004, etapa 5): pronóstico para la vida y para la función,
 * una fila por medicamento y medidas generales. Va en primera vez y en subsecuente; se cierra al firmar la nota.
 */
export function PronosticoTratamiento({ citaId }: { citaId: number }) {
  const consulta = useQuery({ queryKey: ['pronostico-tratamiento', citaId], queryFn: () => pronostico(citaId), enabled: esMayaMain() })
  if (!esMayaMain() || consulta.isError) return null
  if (!consulta.data) return <p className="cargando">Cargando pronóstico y tratamiento…</p>
  return <FormularioPronostico citaId={citaId} inicial={consulta.data} />
}

const VACIO: MedicamentoV1 = { medicamento: '', dosis: '', via: 'ORAL', periodicidad: '', duracion: '' }

function FormularioPronostico({ citaId, inicial }: { citaId: number; inicial: PronosticoRespuesta }) {
  const id = useId()
  const queryClient = useQueryClient()
  const [p, setP] = useState<Required<PronosticoV1>>(() => dePronostico(inicial))
  const [guardado, setGuardado] = useState(false)
  const editable = inicial.editable
  const cambiado = JSON.stringify(aPronostico(p)) !== JSON.stringify(aPronostico(dePronostico(inicial)))
  const guardar = useMutation({
    mutationFn: () => guardarPronostico(citaId, aPronostico(p)),
    onSuccess: (r) => {
      setGuardado(true)
      queryClient.setQueryData(['pronostico-tratamiento', citaId], r)
    },
  })
  const actualizar = (cambio: Partial<Required<PronosticoV1>>) => {
    setGuardado(false)
    setP((x) => ({ ...x, ...cambio }))
  }
  const setMed = (i: number, cambio: Partial<MedicamentoV1>) =>
    actualizar({ medicamentos: p.medicamentos.map((m, j) => (j === i ? { ...m, ...cambio } : m)) })

  const selectorPronostico = (campo: 'pronosticoVida' | 'pronosticoFuncion', etiqueta: string) => (
    <div className="campo">
      <label htmlFor={`${id}-${campo}`}>{etiqueta}</label>
      <select id={`${id}-${campo}`} value={p[campo] ?? ''} disabled={!editable} onChange={(e) => actualizar({ [campo]: e.target.value || null })}>
        <option value="">Sin dato</option>
        {PRONOSTICOS.map((x) => (
          <option key={x.valor} value={x.valor}>
            {x.etiqueta}
          </option>
        ))}
      </select>
    </div>
  )

  return (
    <Desplegable titulo="Pronóstico e indicación terapéutica" insignia={inicial.registrado && !cambiado ? 'Guardado' : undefined}>
    <fieldset className="interrogatorio" aria-label="Pronóstico e indicación terapéutica">
      <legend>Pronóstico e indicación terapéutica</legend>
      <div className="interrogatorio__grupo">
        {selectorPronostico('pronosticoVida', 'Pronóstico para la vida')}
        {selectorPronostico('pronosticoFuncion', 'Pronóstico para la función')}
      </div>
      <div className="campo">
        <label htmlFor={`${id}-comentario`}>Comentario del pronóstico</label>
        <input id={`${id}-comentario`} maxLength={500} value={p.comentarioPronostico ?? ''} disabled={!editable} onChange={(e) => actualizar({ comentarioPronostico: e.target.value })} />
      </div>
      <p className="interrogatorio__subtitulo">Indicación terapéutica</p>
      {p.medicamentos.map((m, i) => (
        <div key={i} className="antecedentes-completos__familiar" role="group" aria-label={`Medicamento ${i + 1}`}>
          <div className="campo">
            <label htmlFor={`${id}-med-${i}`}>Medicamento y presentación</label>
            <input id={`${id}-med-${i}`} maxLength={200} value={m.medicamento} disabled={!editable} placeholder="Paracetamol 500 mg tabletas" onChange={(e) => setMed(i, { medicamento: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor={`${id}-dos-${i}`}>Dosis</label>
            <input id={`${id}-dos-${i}`} maxLength={100} value={m.dosis} disabled={!editable} placeholder="1 tableta" onChange={(e) => setMed(i, { dosis: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor={`${id}-via-${i}`}>Vía</label>
            <select id={`${id}-via-${i}`} value={m.via ?? ''} disabled={!editable} onChange={(e) => setMed(i, { via: (e.target.value || null) as MedicamentoV1['via'] })}>
              {VIAS.map((v) => (
                <option key={v.valor} value={v.valor}>
                  {v.etiqueta}
                </option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor={`${id}-per-${i}`}>Periodicidad</label>
            <input id={`${id}-per-${i}`} maxLength={100} value={m.periodicidad} disabled={!editable} placeholder="Cada 8 horas" onChange={(e) => setMed(i, { periodicidad: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor={`${id}-dur-${i}`}>Duración</label>
            <input id={`${id}-dur-${i}`} maxLength={100} value={m.duracion ?? ''} disabled={!editable} placeholder="5 días" onChange={(e) => setMed(i, { duracion: e.target.value })} />
          </div>
          {editable && (
            <button type="button" className="enlace antecedentes-completos__quitar" onClick={() => actualizar({ medicamentos: p.medicamentos.filter((_, j) => j !== i) })}>
              Quitar
            </button>
          )}
        </div>
      ))}
      {editable && (
        <button type="button" className="boton boton--contorno" disabled={p.medicamentos.length >= 20} onClick={() => actualizar({ medicamentos: [...p.medicamentos, { ...VACIO }] })}>
          Agregar medicamento
        </button>
      )}
      <div className="campo">
        <label htmlFor={`${id}-medidas`}>Medidas generales</label>
        <textarea id={`${id}-medidas`} rows={2} maxLength={1000} value={p.medidasGenerales ?? ''} disabled={!editable} placeholder="Dieta, reposo, cuidados" onChange={(e) => actualizar({ medidasGenerales: e.target.value })} />
      </div>
      {!editable && <p className="tabla__secundario">La nota de esta consulta ya está firmada: solo se consulta.</p>}
      {guardado && <p className="aviso-exito" role="status">Pronóstico e indicación terapéutica guardados.</p>}
      {guardar.isError && (
        <p className="aviso-error" role="alert">
          {guardar.error instanceof ApiError && guardar.error.errores.length > 0 ? guardar.error.errores.map((x) => x.mensaje).join(' ') : guardar.error.message}
        </p>
      )}
      {editable && (
        <button type="button" className="boton boton--secundario" disabled={!cambiado || guardar.isPending} onClick={() => guardar.mutate()}>
          {guardar.isPending ? 'Guardando…' : 'Guardar pronóstico y tratamiento'}
        </button>
      )}
    </fieldset>
    </Desplegable>
  )
}
