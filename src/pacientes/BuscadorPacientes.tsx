import { useId, useState } from 'react'
import { EstadoError } from '../shared/errores/EstadoError'
import { ApiError } from '../shared/api/cliente'
import { SEXOS, useBuscarPacientes, type PacienteResumen } from './api'
import './BuscadorPacientes.css'

interface Props {
  /** Si se pasa, cada resultado tiene un botón "Elegir" (p. ej. para tomar a un paciente como tutor). */
  alSeleccionar?: (paciente: PacienteResumen) => void
  /** Texto del botón de cada resultado (por defecto "Elegir"). */
  textoAccion?: string
}

/**
 * Búsqueda única de pacientes: identificador, CURP, RFC o nombre.
 * No usa <form> para poder vivir dentro de otros formularios.
 */
export function BuscadorPacientes({ alSeleccionar, textoAccion = 'Elegir' }: Props) {
  const id = useId()
  const [texto, setTexto] = useState('')
  const [consulta, setConsulta] = useState('')
  const resultado = useBuscarPacientes(consulta)

  const buscar = () => setConsulta(texto.trim())

  return (
    <div className="buscador">
      <div className="buscador__barra">
        <div className="campo buscador__campo">
          <label htmlFor={id}>Buscar por identificador único o CURP o RFC o nombre</label>
          <input
            id={id}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                buscar()
              }
            }}
          />
        </div>
        <button type="button" className="boton boton--primario" onClick={buscar}>
          Buscar
        </button>
      </div>

      {consulta !== '' && consulta.length < 2 && <p className="buscador__nota">Escribe al menos 2 caracteres.</p>}

      {resultado.isError && (
        <EstadoError codigo={resultado.error instanceof ApiError ? resultado.error.codigo : 'ERROR_INTERNO'} />
      )}

      {resultado.isSuccess && resultado.data.length === 0 && (
        <p className="buscador__nota">No encontramos pacientes con "{consulta}".</p>
      )}

      {resultado.isSuccess && resultado.data.length > 0 && (
        <table className="tabla">
          <thead>
            <tr>
              <th>Exp.</th>
              <th>Paciente</th>
              <th>CURP</th>
              <th>Edad</th>
              <th>Sexo</th>
              {alSeleccionar && <th aria-label="Acciones" />}
            </tr>
          </thead>
          <tbody>
            {resultado.data.map((p) => (
              <tr key={p.id}>
                <td>{p.numeroExpediente}</td>
                <td>{p.nombreCompleto}</td>
                <td className="tabla__mono">{p.curp}</td>
                <td>{p.edad} años</td>
                <td>{SEXOS[p.sexo]}</td>
                {alSeleccionar && (
                  <td>
                    <button type="button" className="boton boton--secundario" onClick={() => alSeleccionar(p)}>
                      {textoAccion}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
