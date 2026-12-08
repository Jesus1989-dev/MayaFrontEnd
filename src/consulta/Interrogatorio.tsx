import { useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../shared/api/cliente'
import { esMayaMain } from '../shared/api/backend'
import { Desplegable } from './Desplegable'
import { SISTEMAS, aEntrada, deRespuesta, guardarInterrogatorio, interrogatorio, type InterrogatorioRespuesta, type Textos } from './historiaApi'

/**
 * Historia clínica · Interrogatorio (NOM-004, etapa 2): fuente, padecimiento actual por partes y aparatos y sistemas
 * («Sin alteraciones» marcado de inicio). Es de la consulta; se cierra al firmar la nota.
 */
export function Interrogatorio({ citaId, motivo }: { citaId: number; motivo: string }) {
  const consulta = useQuery({ queryKey: ['interrogatorio', citaId], queryFn: () => interrogatorio(citaId), enabled: esMayaMain() })
  if (!esMayaMain() || consulta.isError) return null
  if (!consulta.data) return <p className="cargando">Cargando interrogatorio…</p>
  return <FormularioInterrogatorio citaId={citaId} motivo={motivo} inicial={consulta.data} />
}

function FormularioInterrogatorio({ citaId, motivo, inicial }: { citaId: number; motivo: string; inicial: InterrogatorioRespuesta }) {
  const id = useId()
  const queryClient = useQueryClient()
  const [t, setT] = useState<Textos>(() => deRespuesta(inicial))
  const [guardado, setGuardado] = useState(false)
  const editable = inicial.editable
  const cambiado = JSON.stringify(aEntrada(t)) !== JSON.stringify(aEntrada(deRespuesta(inicial)))
  const guardar = useMutation({
    mutationFn: () => guardarInterrogatorio(citaId, aEntrada(t)),
    onSuccess: (r) => {
      setGuardado(true)
      queryClient.setQueryData(['interrogatorio', citaId], r)
    },
  })
  const cambiar = (c: keyof Omit<Textos, 'hallazgos'>, v: string) => {
    setGuardado(false)
    setT((x) => ({ ...x, [c]: v }))
  }
  const area = (c: 'inicio' | 'evolucion' | 'sintomas' | 'tratamientosPrevios' | 'estadoActual', etiqueta: string) => (
    <div className="campo">
      <label htmlFor={`${id}-${c}`}>{etiqueta}</label>
      <textarea id={`${id}-${c}`} rows={2} maxLength={2000} value={t[c]} disabled={!editable} onChange={(e) => cambiar(c, e.target.value)} />
    </div>
  )
  const indirecto = t.fuente === 'INDIRECTO' || t.fuente === 'MIXTO'

  return (
    <Desplegable titulo="Interrogatorio" insignia={inicial.registrado && !cambiado ? 'Guardado' : undefined}>
    <fieldset className="interrogatorio" aria-label="Interrogatorio">
      <legend>Interrogatorio</legend>
      <div className="interrogatorio__fuente" role="radiogroup" aria-label="Fuente del interrogatorio">
        <span className="interrogatorio__etiqueta">Fuente</span>
        {(['DIRECTO', 'INDIRECTO', 'MIXTO'] as const).map((f) => (
          <label key={f} className="casilla">
            <input type="radio" name={`${id}-fuente`} checked={t.fuente === f} disabled={!editable} onChange={() => cambiar('fuente', f)} />
            {f === 'DIRECTO' ? 'Directo' : f === 'INDIRECTO' ? 'Indirecto' : 'Mixto'}
          </label>
        ))}
      </div>
      {indirecto && (
        <div className="interrogatorio__grupo">
          <div className="campo">
            <label htmlFor={`${id}-informante`}>Quién informa</label>
            <input id={`${id}-informante`} maxLength={120} value={t.informanteNombre} disabled={!editable} onChange={(e) => cambiar('informanteNombre', e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor={`${id}-parentesco`}>Parentesco</label>
            <input id={`${id}-parentesco`} maxLength={60} value={t.informanteParentesco} disabled={!editable} onChange={(e) => cambiar('informanteParentesco', e.target.value)} />
          </div>
        </div>
      )}
      <p className="interrogatorio__subtitulo">
        Padecimiento actual <span className="tabla__secundario">· Motivo: {motivo || 'sin motivo en la cita'}</span>
      </p>
      {area('inicio', 'Inicio')}
      {area('evolucion', 'Evolución')}
      {area('sintomas', 'Síntomas')}
      {area('tratamientosPrevios', 'Tratamientos previos')}
      {area('estadoActual', 'Estado actual')}
      <p className="interrogatorio__subtitulo">Interrogatorio por aparatos y sistemas</p>
      <p className="tabla__secundario">Marca solo los que tengan alteraciones y descríbelas; los demás quedan «sin alteraciones».</p>
      <ul className="casillas-con-campo">
        {SISTEMAS.map((s) => {
          const conHallazgo = t.hallazgos[s.valor] !== undefined
          return (
            <li key={s.valor}>
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={conHallazgo}
                  disabled={!editable}
                  onChange={(e) => {
                    setGuardado(false)
                    setT((x) => {
                      const hallazgos = { ...x.hallazgos }
                      if (e.target.checked) hallazgos[s.valor] = ''
                      else delete hallazgos[s.valor]
                      return { ...x, hallazgos }
                    })
                  }}
                />
                {s.etiqueta}
              </label>
              {conHallazgo && (
                <textarea
                  aria-label={`Hallazgos de ${s.etiqueta}`}
                  placeholder="Describe lo que refiere el paciente"
                  rows={1}
                  maxLength={1000}
                  value={t.hallazgos[s.valor]}
                  disabled={!editable}
                  onChange={(e) => {
                    setGuardado(false)
                    const v = e.target.value
                    setT((x) => ({ ...x, hallazgos: { ...x.hallazgos, [s.valor]: v } }))
                  }}
                />
              )}
            </li>
          )
        })}
      </ul>
      {inicial.actualizadoPor && inicial.actualizadoEn && (
        <p className="tabla__secundario">Guardado por {inicial.actualizadoPor}</p>
      )}
      {!editable && <p className="tabla__secundario">La nota de esta consulta ya está firmada: el interrogatorio solo se consulta.</p>}
      {guardado && <p className="aviso-exito" role="status">Interrogatorio guardado.</p>}
      {guardar.isError && (
        <p className="aviso-error" role="alert">
          {guardar.error instanceof ApiError && guardar.error.errores.length > 0 ? guardar.error.errores.map((x) => x.mensaje).join(' ') : guardar.error.message}
        </p>
      )}
      {editable && (
        <button type="button" className="boton boton--secundario" disabled={!cambiado || guardar.isPending} onClick={() => guardar.mutate()}>
          {guardar.isPending ? 'Guardando…' : 'Guardar interrogatorio'}
        </button>
      )}
    </fieldset>
    </Desplegable>
  )
}
