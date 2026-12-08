import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, api } from '../shared/api/cliente'
import { EstadoError } from '../shared/errores/EstadoError'
import '../enfermeria/enfermeria.css'
import './laboratorio.css'

interface ConfiguracionLaboratorio {
  pacientesPorHorario: number
  minutosEntreHorarios: number
}

const URL = '/api/v1/laboratorio/configuracion'
const CLAVE = ['laboratorio', 'configuracion']

/**
 * Administración · Configuración de laboratorio (pedido de Angie, 07/12): cuántos pacientes se atienden por horario de
 * toma (10 por omisión) y si los horarios son cada 15 o cada 20 minutos. Aplica a lo que se programe desde ahora.
 */
export function PaginaConfiguracionLaboratorio() {
  const queryClient = useQueryClient()
  const configuracion = useQuery({ queryKey: CLAVE, queryFn: () => api.get<ConfiguracionLaboratorio>(URL) })
  const guardar = useMutation({
    mutationFn: (c: ConfiguracionLaboratorio) => api.put<ConfiguracionLaboratorio>(URL, c),
    onSuccess: (c) => queryClient.setQueryData(CLAVE, c),
  })
  const [cambios, setCambios] = useState<Partial<ConfiguracionLaboratorio>>({})

  if (configuracion.isError) {
    return <EstadoError codigo={configuracion.error instanceof ApiError ? configuracion.error.codigo : 'ERROR_INTERNO'} />
  }
  const actual = configuracion.data
  const pacientes = cambios.pacientesPorHorario ?? actual?.pacientesPorHorario ?? 10
  const minutos = cambios.minutosEntreHorarios ?? actual?.minutosEntreHorarios ?? 20
  const valido = Number.isInteger(pacientes) && pacientes >= 1 && pacientes <= 100

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (!valido) return
    guardar.mutate({ pacientesPorHorario: pacientes, minutosEntreHorarios: minutos }, { onSuccess: () => setCambios({}) })
  }

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Administración</p>
        <h1>Configuración de laboratorio</h1>
        <p className="encabezado__subtitulo">
          Horarios de toma de muestras: cuántos pacientes caben en cada horario y cada cuántos minutos hay uno.
        </p>
      </header>
      <form className="tarjeta laboratorio__configuracion" onSubmit={enviar} noValidate aria-label="Configuración de laboratorio">
        {configuracion.isPending ? (
          <p className="cargando">Cargando…</p>
        ) : (
          <>
            <div className="campo">
              <label htmlFor="config-pacientes">Pacientes por horario</label>
              <input
                id="config-pacientes"
                type="number"
                min={1}
                max={100}
                value={Number.isNaN(pacientes) ? '' : pacientes}
                aria-invalid={!valido}
                onChange={(e) => setCambios((c) => ({ ...c, pacientesPorHorario: e.target.valueAsNumber }))}
              />
              {!valido && <p className="campo__error">Escribe un número de 1 a 100.</p>}
            </div>
            <div className="campo">
              <label htmlFor="config-minutos">Horarios cada</label>
              <select
                id="config-minutos"
                value={minutos}
                onChange={(e) => setCambios((c) => ({ ...c, minutosEntreHorarios: Number(e.target.value) }))}
              >
                <option value={15}>15 minutos</option>
                <option value={20}>20 minutos</option>
              </select>
            </div>
            <p className="tabla__secundario">
              Ejemplo: con {minutos} minutos los horarios son 07:00, 07:{String(minutos).padStart(2, '0')},{' '}
              07:{String(minutos * 2).padStart(2, '0')}… y en cada uno caben {valido ? pacientes : '…'} pacientes. Los
              estudios ya programados no se mueven.
            </p>
            <button type="submit" className="boton boton--primario" disabled={!valido || guardar.isPending}>
              {guardar.isPending ? 'Guardando…' : 'Guardar'}
            </button>
          </>
        )}
      </form>
      {guardar.isSuccess && <p className="aviso-exito" role="status">Configuración guardada.</p>}
      {guardar.isError && <p className="aviso-error" role="alert">{guardar.error.message}</p>}
    </div>
  )
}
