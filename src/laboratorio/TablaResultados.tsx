import type { VistaResultado } from './api'
import { Insignia } from './Insignia'

/** Tabla de resultados por analito, con las filas fuera de rango resaltadas. */
export function TablaResultados({ resultados }: { resultados: VistaResultado[] }) {
  return (
    <table className="tabla tabla--plana">
      <thead>
        <tr>
          <th>Estudio</th>
          <th>Resultado</th>
          <th>Unidad</th>
          <th>Referencia</th>
          <th>Estado</th>
        </tr>
      </thead>
      <tbody>
        {resultados.map((r) => {
          const fuera = r.estado !== 'NORMAL'
          return (
            <tr key={r.codigo} className={fuera ? 'fila--fuera' : undefined}>
              <td>{r.nombre}</td>
              <td className={fuera ? 'valor--fuera' : undefined}>
                {r.valor}
                {r.estado === 'ALTO' && ' ↑'}
                {r.estado === 'BAJO' && ' ↓'}
              </td>
              <td>{r.unidad}</td>
              <td>{r.referencia}</td>
              <td>{fuera ? <Insignia texto="Fuera de rango" tono="peligro" /> : <Insignia texto="Normal" tono="exito" />}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
