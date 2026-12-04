import { BuscadorPacientes } from './BuscadorPacientes'

/** Recepción · Buscar paciente. */
export function PaginaBuscarPaciente() {
  return (
    <div className="registro">
      <header className="encabezado">
        <p className="encabezado__ruta">Recepción › Pacientes</p>
        <h1>Buscar paciente</h1>
        <p className="encabezado__subtitulo">Un solo expediente por persona. Busca antes de registrar.</p>
      </header>
      <BuscadorPacientes />
    </div>
  )
}
