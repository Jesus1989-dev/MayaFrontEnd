import { useNavigate } from 'react-router'
import { BuscadorPacientes } from './BuscadorPacientes'

/** Recepción · Buscar paciente. «Ir» al final de cada fila abre su agenda de citas (revisión del 03/12). */
export function PaginaBuscarPaciente() {
  const navegar = useNavigate()
  return (
    <div className="registro">
      <header className="encabezado">
        <p className="encabezado__ruta">Recepción › Pacientes</p>
        <h1>Buscar paciente</h1>
        <p className="encabezado__subtitulo">Un solo expediente por persona. Busca antes de registrar.</p>
      </header>
      <BuscadorPacientes textoAccion="Ir" alSeleccionar={(p) => navegar(`/recepcion/agenda?paciente=${p.id}`)} />
    </div>
  )
}
