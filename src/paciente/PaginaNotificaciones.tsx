import { esMayaMain } from '../shared/api/backend'
import { useEffect, useState } from 'react'
import { SelectorApariencia } from '../shared/apariencia/SelectorApariencia'
import { Link } from 'react-router'
import { api } from '../shared/api/cliente'
import { Interruptor } from '../shared/formulario/Interruptor'
import {
  useCambiarPreferencias,
  useMarcarLeidas,
  useNotificaciones,
  usePreferencias,
  type Notificacion,
} from './api'
import { pedirPermisoNotificaciones, permisoNotificaciones } from './nativo'

function hace(iso: string) {
  const minutos = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutos < 1) return 'ahora'
  if (minutos < 60) return `hace ${minutos} min`
  const horas = Math.round(minutos / 60)
  if (horas < 24) return `hace ${horas} h`
  return `hace ${Math.round(horas / 24)} d`
}

/** Avisos con fecha (cita programada y recordatorios): solo "Ver cita", sin "Confirmar asistencia" (03/12). */
const CON_CITA = new Set<Notificacion['tipo']>(['RECORDATORIO_CITA', 'RECORDATORIO_ESTUDIO', 'CONFIRMACION_ESTUDIO'])

function Aviso({ n }: { n: Notificacion }) {
  return (
    <article className={n.leida ? 'aviso-portal' : 'aviso-portal aviso-portal--nuevo'} aria-label={n.titulo}>
      <div className="aviso-portal__cabecera">
        <span className="aviso-portal__app">
          <span className="aviso-portal__icono" aria-hidden="true">
            M
          </span>
          MAYA · Portal del paciente
        </span>
        <span className="portal__subtitulo">{hace(n.creadaEn)}</span>
      </div>
      <h3>{n.titulo}</h3>
      <p>{n.cuerpo}</p>
      {CON_CITA.has(n.tipo) && (
        <div className="aviso-portal__acciones">
          <Link className="boton boton--secundario" to={`/inicio?expediente=${n.pacienteId}`}>
            Ver cita
          </Link>
        </div>
      )}
      {n.tipo === 'RESULTADO_LISTO' && (
        <Link className="enlace" to={`/inicio?expediente=${n.pacienteId}`}>
          Ver resultados
        </Link>
      )}
    </article>
  )
}

/** Portal · Notificaciones y recordatorios (mockup 19) con las preferencias de la campana. */
export function PaginaNotificaciones() {
  const notificaciones = useNotificaciones()
  const marcar = useMarcarLeidas()
  const preferencias = usePreferencias()
  const cambiar = useCambiarPreferencias()
  const [permiso, setPermiso] = useState(permisoNotificaciones())
  const sinLeer = (notificaciones.data ?? []).some((n) => !n.leida)

  // Al abrir la campana, los avisos quedan leídos (se siguen viendo en la lista).
  useEffect(() => {
    if (sinLeer && !marcar.isPending) marcar.mutate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sinLeer])

  const activar = async () => {
    const resultado = await pedirPermisoNotificaciones()
    setPermiso(resultado)
    if (resultado === 'granted') {
      let id = localStorage.getItem('maya:portal:dispositivo')
      if (!id) {
        id = crypto.randomUUID()
        localStorage.setItem('maya:portal:dispositivo', id)
      }
      // maya-main todavía no recibe suscripciones push (pendiente: respuesta de producto 9).
      if (!esMayaMain()) await api.post('/api/paciente/suscripciones', { canal: 'WEB', destino: `navegador:${id}` })
    }
  }

  const p = preferencias.data
  return (
    <div className="portal__pila">
      <h1 className="portal__seccion">Notificaciones</h1>

      <section className="portal-tarjeta" aria-label="Recordatorios">
        <h2 className="portal__etiqueta">Recibir avisos de</h2>
        {p && (
          <>
            <div className="preferencia">
              <span>Citas y estudios (un día antes)</span>
              <Interruptor etiqueta="Avisos de citas y estudios" activo={p.citas} alCambiar={(v) => cambiar.mutate({ ...p, citas: v })} />
            </div>
            {p.dosHorasAntes !== undefined && (
              <div className="preferencia">
                <span>Citas y estudios (dos horas antes)</span>
                <Interruptor
                  etiqueta="Avisos dos horas antes"
                  activo={p.dosHorasAntes}
                  alCambiar={(v) => cambiar.mutate({ ...p, dosHorasAntes: v })}
                />
              </div>
            )}
            <div className="preferencia">
              <span>Resultados listos</span>
              <Interruptor etiqueta="Avisos de resultados" activo={p.resultados} alCambiar={(v) => cambiar.mutate({ ...p, resultados: v })} />
            </div>
          </>
        )}
        {permiso === 'granted' ? (
          <p className="portal__subtitulo">✓ Este dispositivo muestra las notificaciones.</p>
        ) : permiso === 'denied' ? (
          <p className="portal__subtitulo">Bloqueaste las notificaciones en este dispositivo; actívalas en la configuración del navegador.</p>
        ) : permiso === 'no-disponible' ? (
          <p className="portal__subtitulo">Este navegador no muestra notificaciones. Instala el portal en tu pantalla de inicio.</p>
        ) : (
          <button type="button" className="boton boton--secundario portal__boton" onClick={() => void activar()}>
            Activar notificaciones en este dispositivo
          </button>
        )}
      </section>

      <section className="portal-tarjeta" aria-label="Apariencia">
        <SelectorApariencia className="campo" />
      </section>

      {notificaciones.isSuccess && notificaciones.data.length === 0 && <p className="portal__subtitulo">No tienes avisos.</p>}
      {(notificaciones.data ?? []).map((n) => (
        <Aviso key={n.id} n={n} />
      ))}
    </div>
  )
}
