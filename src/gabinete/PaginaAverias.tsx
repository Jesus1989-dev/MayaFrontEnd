import { useState, type FormEvent } from 'react'
import { ApiError } from '../shared/api/cliente'
import { MOTIVOS, type MotivoFueraDeServicio } from '../shared/equipos/motivos'
import { EstadoError } from '../shared/errores/EstadoError'
import { fechaHora } from '../laboratorio/api'
import { useCambiarSala, useSalas } from './api'
import '../enfermeria/enfermeria.css'
import './gabinete.css'

const TIPOS: { motivo: MotivoFueraDeServicio; texto: string; ayuda: string }[] = [
  { motivo: 'DESCOMPUESTO', texto: 'Avería del equipo', ayuda: 'El equipo no enciende, falla o da imágenes con error.' },
  { motivo: 'SIN_INSUMOS', texto: 'Falta de insumos', ayuda: 'No hay gel, placas, contraste, papel u otro insumo.' },
]

/**
 * Especialista en imagen · Aviso de avería o falta de insumos (pedido del cliente). Pone la sala fuera de servicio con
 * ese motivo: la recepción lo ve en «Salas y equipos» y la sala deja de recibir estudios nuevos hasta que se resuelva.
 */
export function PaginaAverias() {
  const salas = useSalas()
  const cambiar = useCambiarSala()
  const [sala, setSala] = useState('')
  const [motivo, setMotivo] = useState<MotivoFueraDeServicio | ''>('')
  const [detalle, setDetalle] = useState('')
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [mensaje, setMensaje] = useState<string | null>(null)

  if (salas.isError) {
    return <EstadoError codigo={salas.error instanceof ApiError ? salas.error.codigo : 'ERROR_INTERNO'} />
  }
  const lista = salas.data ?? []
  const elegibles = lista.filter((s) => !s.fija && s.estado === 'DISPONIBLE')
  const activos = lista.filter((s) => s.estado === 'FUERA_DE_SERVICIO')

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    setMensaje(null)
    const faltan: Record<string, string> = {}
    if (!sala) faltan.sala = 'Elige la sala o el equipo.'
    if (!motivo) faltan.motivo = 'Elige si es una avería o falta de insumos.'
    setErrores(faltan)
    if (!motivo || Object.keys(faltan).length > 0) return
    const elegida = lista.find((s) => String(s.id) === sala)
    cambiar.mutate(
      { id: Number(sala), estado: 'FUERA_DE_SERVICIO', motivo, observaciones: detalle.trim() || undefined },
      {
        onSuccess: () => {
          setMensaje(
            `Aviso registrado: ${elegida?.clave ?? 'la sala'} quedó fuera de servicio (${MOTIVOS[motivo].toLowerCase()}). ` +
              'La recepción ya lo ve y no puede programar estudios nuevos ahí.',
          )
          setSala('')
          setMotivo('')
          setDetalle('')
        },
      },
    )
  }

  const resolver = (id: number, clave: string) => {
    setMensaje(null)
    cambiar.mutate({ id, estado: 'DISPONIBLE' }, { onSuccess: () => setMensaje(`${clave} vuelve a estar disponible.`) })
  }

  return (
    <div className="enfermeria">
      <header className="encabezado">
        <p className="encabezado__ruta">Imagenología · Especialista</p>
        <h1>Avería o falta de insumos</h1>
        <p className="encabezado__subtitulo">
          Avisa cuando un equipo falla o faltan insumos: la sala queda fuera de servicio y la recepción deja de programar ahí.
        </p>
      </header>
      {cambiar.isError && <p className="aviso-error" role="alert">{cambiar.error.message}</p>}
      {mensaje && (
        <p className="aviso-exito" role="status">
          {mensaje}
        </p>
      )}

      <form className="tarjeta averia" onSubmit={enviar} noValidate aria-label="Nuevo aviso">
        <h2 className="tarjeta__titulo">Nuevo aviso</h2>
        <div className="campo">
          <label htmlFor="averia-sala">Sala / equipo *</label>
          <select id="averia-sala" value={sala} aria-invalid={!!errores.sala} onChange={(e) => setSala(e.target.value)}>
            <option value="">{salas.isPending ? 'Cargando…' : 'Elige la sala…'}</option>
            {elegibles.map((s) => (
              <option key={s.id} value={s.id}>
                {s.clave} · {s.equipo}
              </option>
            ))}
          </select>
          {errores.sala && <p className="campo__error">{errores.sala}</p>}
        </div>
        <fieldset className="campo averia__tipos" aria-invalid={!!errores.motivo}>
          <legend>¿Qué pasa? *</legend>
          {TIPOS.map((t) => (
            <label key={t.motivo} className="averia__tipo">
              <input type="radio" name="averia-tipo" value={t.motivo} checked={motivo === t.motivo} onChange={() => setMotivo(t.motivo)} />
              <span>
                <strong>{t.texto}</strong>
                <span className="tabla__secundario">{t.ayuda}</span>
              </span>
            </label>
          ))}
          {errores.motivo && <p className="campo__error">{errores.motivo}</p>}
        </fieldset>
        <div className="campo">
          <label htmlFor="averia-detalle">Detalle</label>
          <textarea
            id="averia-detalle"
            maxLength={500}
            rows={3}
            value={detalle}
            placeholder="Ej.: el transductor convexo no da imagen; se acabó el gel conductor"
            onChange={(e) => setDetalle(e.target.value)}
          />
        </div>
        <p className="tabla__secundario">Las salas fijas (como RX-2) no aparecen: nunca quedan fuera de servicio.</p>
        <button type="submit" className="boton boton--primario" disabled={cambiar.isPending}>
          Enviar aviso
        </button>
      </form>

      <section className="tarjeta tarjeta--tabla" aria-label="Avisos activos">
        <h2 className="tarjeta__titulo">Avisos activos · {activos.length}</h2>
        {salas.isSuccess && activos.length === 0 && <p className="tarjeta__vacio">Todas las salas están disponibles.</p>}
        {activos.length > 0 && (
          <table className="tabla tabla--plana">
            <thead>
              <tr>
                <th>Sala</th>
                <th>Motivo</th>
                <th>Desde</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {activos.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className="tabla__principal">{s.clave}</span>
                    <span className="tabla__secundario">{s.equipo}</span>
                  </td>
                  <td>
                    <span className="tabla__principal">{s.motivo ? MOTIVOS[s.motivo] : 'Sin motivo registrado'}</span>
                    {s.observaciones && <span className="tabla__secundario">{s.observaciones}</span>}
                  </td>
                  <td>{s.desde ? fechaHora(s.desde) : '—'}</td>
                  <td className="tabla__acciones">
                    <button type="button" className="boton boton--secundario" disabled={cambiar.isPending} onClick={() => resolver(s.id, s.clave)}>
                      Resuelto: poner disponible
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
