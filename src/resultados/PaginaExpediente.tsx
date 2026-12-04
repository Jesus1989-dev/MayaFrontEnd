import { useNavigate } from 'react-router'
import { BuscadorPacientes } from '../pacientes/BuscadorPacientes'

/** Médico · Consultar expediente (pantalla 09): buscar al paciente y abrir sus resultados. */
export function PaginaExpediente() {
  const navegar = useNavigate()
  return (
    <div className="registro">
      <header className="encabezado">
        <p className="encabezado__ruta">Consulta de expediente</p>
        <h1>Paciente</h1>
      </header>
      <section className="tarjeta">
        <BuscadorPacientes
          textoAccion="Consultar expediente"
          alSeleccionar={(p) => navegar(`/medico/resultados?paciente=${p.id}`)}
        />
      </section>
    </div>
  )
}
