import { useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Desplegable } from './Desplegable'
import { ApiError } from '../shared/api/cliente'
import { esMayaMain } from '../shared/api/backend'
import { SEGMENTOS, aExploracion, deExploracion, exploracion, guardarExploracion, type ExploracionRespuesta, type TextosExploracion } from './historiaApi'

/**
 * Historia clínica · Exploración física (NOM-004, etapa 4): habitus exterior y exploración por segmentos, cada uno
 * «Normal» de inicio (genitales, opcional). Los signos vitales van en la somatometría. Se cierra al firmar la nota.
 */
export function ExploracionFisica({ citaId }: { citaId: number }) {
  const consulta = useQuery({ queryKey: ['exploracion-fisica', citaId], queryFn: () => exploracion(citaId), enabled: esMayaMain() })
  if (!esMayaMain() || consulta.isError) return null
  if (!consulta.data) return <p className="cargando">Cargando exploración física…</p>
  return <FormularioExploracion citaId={citaId} inicial={consulta.data} />
}

function FormularioExploracion({ citaId, inicial }: { citaId: number; inicial: ExploracionRespuesta }) {
  const id = useId()
  const queryClient = useQueryClient()
  const [t, setT] = useState<TextosExploracion>(() => deExploracion(inicial))
  const [guardada, setGuardada] = useState(false)
  const editable = inicial.editable
  const cambiado = JSON.stringify(aExploracion(t)) !== JSON.stringify(aExploracion(deExploracion(inicial)))
  const guardar = useMutation({
    mutationFn: () => guardarExploracion(citaId, aExploracion(t)),
    onSuccess: (r) => {
      setGuardada(true)
      queryClient.setQueryData(['exploracion-fisica', citaId], r)
    },
  })
  const actualizar = (f: (x: TextosExploracion) => TextosExploracion) => {
    setGuardada(false)
    setT(f)
  }

  return (
    <Desplegable titulo="Exploración física" insignia={inicial.registrada && !cambiado ? 'Guardada' : undefined}>
    <fieldset className="interrogatorio" aria-label="Exploración física">
      <legend>Exploración física</legend>
      <p className="tabla__secundario">Los signos vitales se registran en la somatometría y aparecen en «O · Objetivo».</p>
      <div className="campo">
        <label htmlFor={`${id}-habitus`}>Habitus exterior</label>
        <textarea
          id={`${id}-habitus`}
          rows={2}
          maxLength={1000}
          value={t.habitus}
          disabled={!editable}
          placeholder="Edad aparente, constitución, estado de conciencia, hidratación, marcha…"
          onChange={(e) => {
            const v = e.target.value
            actualizar((x) => ({ ...x, habitus: v }))
          }}
        />
      </div>
      <p className="interrogatorio__subtitulo">Exploración por segmentos</p>
      <ul className="interrogatorio__sistemas">
        {SEGMENTOS.map((s) => {
          const genitales = s.valor === 'GENITALES'
          const conHallazgo = t.hallazgos[s.valor] !== undefined
          if (genitales && !t.genitalesExplorados) {
            return (
              <li key={s.valor}>
                <span className="interrogatorio__sistema">{s.etiqueta}</span>
                <label className="casilla">
                  <input type="checkbox" checked={false} disabled={!editable} onChange={() => actualizar((x) => ({ ...x, genitalesExplorados: true }))} />
                  Explorados (opcional)
                </label>
              </li>
            )
          }
          return (
            <li key={s.valor}>
              <span className="interrogatorio__sistema">{s.etiqueta}</span>
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={!conHallazgo}
                  disabled={!editable}
                  aria-label={`${s.etiqueta}: normal`}
                  onChange={(e) =>
                    actualizar((x) => {
                      const hallazgos = { ...x.hallazgos }
                      if (e.target.checked) delete hallazgos[s.valor]
                      else hallazgos[s.valor] = ''
                      return { ...x, hallazgos }
                    })
                  }
                />
                Normal
              </label>
              {conHallazgo && (
                <textarea
                  aria-label={`Hallazgos de ${s.etiqueta}`}
                  placeholder="Describe lo que encontraste"
                  rows={1}
                  maxLength={1000}
                  value={t.hallazgos[s.valor]}
                  disabled={!editable}
                  onChange={(e) => {
                    const v = e.target.value
                    actualizar((x) => ({ ...x, hallazgos: { ...x.hallazgos, [s.valor]: v } }))
                  }}
                />
              )}
            </li>
          )
        })}
      </ul>
      {!editable && <p className="tabla__secundario">La nota de esta consulta ya está firmada: la exploración solo se consulta.</p>}
      {guardada && <p className="aviso-exito" role="status">Exploración física guardada.</p>}
      {guardar.isError && (
        <p className="aviso-error" role="alert">
          {guardar.error instanceof ApiError && guardar.error.errores.length > 0 ? guardar.error.errores.map((x) => x.mensaje).join(' ') : guardar.error.message}
        </p>
      )}
      {editable && (
        <button type="button" className="boton boton--secundario" disabled={!cambiado || guardar.isPending} onClick={() => guardar.mutate()}>
          {guardar.isPending ? 'Guardando…' : 'Guardar exploración física'}
        </button>
      )}
    </fieldset>
    </Desplegable>
  )
}
