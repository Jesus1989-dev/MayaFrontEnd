import { Link } from 'react-router'
import './EstadoError.css'

type Accion = 'inicio' | 'login' | 'reintentar' | 'adenda' | 'busqueda'

interface Contenido {
  etiqueta: string
  titulo: string
  texto: string
  tono: 'peligro' | 'aviso' | 'info' | 'neutro'
  accion?: { tipo: Accion; texto: string }
}

/** Los 8 estados del mockup 12 · "Estados de error del sistema": cada uno dice qué pasó y qué hacer. */
const CONTENIDOS: Record<string, Contenido> = {
  SIN_PERMISO: {
    etiqueta: '403 · Sin permiso',
    titulo: 'No tienes permiso para ver esta sección',
    texto: 'Tu rol no incluye esta sección. Si la necesitas, pide acceso al administrador.',
    tono: 'peligro',
    accion: { tipo: 'inicio', texto: 'Volver al inicio' },
  },
  NO_AUTENTICADO: {
    etiqueta: 'Sesión expirada',
    titulo: 'Tu sesión se cerró por inactividad',
    texto: 'Lo que escribías se guardó en este equipo. Inicia sesión de nuevo para continuar donde te quedaste.',
    tono: 'aviso',
    accion: { tipo: 'login', texto: 'Iniciar sesión' },
  },
  SIN_CONEXION: {
    etiqueta: 'Sin conexión',
    titulo: 'No hay conexión a internet',
    texto: 'Los cambios de esta pantalla no se han enviado; quedan en este equipo. Reintenta cuando vuelva la conexión.',
    tono: 'aviso',
    accion: { tipo: 'reintentar', texto: 'Reintentar' },
  },
  ERROR_INTERNO: {
    etiqueta: '500 · Error del servidor',
    titulo: 'Algo salió mal de nuestro lado',
    texto: 'No pudimos completar la acción. Intenta de nuevo; si continúa, reporta el folio a soporte.',
    tono: 'peligro',
    accion: { tipo: 'reintentar', texto: 'Intentar de nuevo' },
  },
  DOCUMENTO_FIRMADO: {
    etiqueta: 'Documento firmado',
    titulo: 'Esta nota ya está firmada',
    texto: 'Las notas e informes firmados no se editan. Agrega una adenda para corregir o completar.',
    tono: 'info',
    accion: { tipo: 'adenda', texto: 'Agregar adenda' },
  },
  SERVICIO_EXTERNO: {
    etiqueta: 'Servicio externo',
    titulo: 'El laboratorio o el PACS no responde',
    texto: 'Las órdenes se guardan y se enviarán en cuanto el servicio se reconecte. No es necesario capturarlas de nuevo.',
    tono: 'aviso',
    accion: { tipo: 'reintentar', texto: 'Reintentar' },
  },
  ESTUDIO_NO_VALIDADO: {
    etiqueta: 'Resultado no disponible',
    titulo: 'Este resultado aún no está validado',
    texto: 'Solo se muestran resultados validados o firmados. Te avisaremos cuando esté listo.',
    tono: 'info',
    accion: { tipo: 'inicio', texto: 'Ver otros resultados' },
  },
  NO_ENCONTRADO: {
    etiqueta: '404 · No encontrado',
    titulo: 'No encontramos esta página o expediente',
    texto: 'Puede que el enlace sea incorrecto o que el registro pertenezca a otra institución.',
    tono: 'neutro',
    accion: { tipo: 'busqueda', texto: 'Buscar paciente' },
  },
}

const GENERICO: Contenido = {
  etiqueta: 'Error',
  titulo: 'Algo salió mal',
  texto: 'Ocurrió un error inesperado. Intenta de nuevo en unos momentos.',
  tono: 'peligro',
}

interface Props {
  codigo: string
  /** Folio ERR-… que devuelve el servidor en un error 500, para reportarlo a soporte. */
  folio?: string
  alAgregarAdenda?: () => void
  /** Sin esta función, "Reintentar" recarga la página. */
  alReintentar?: () => void
  rutaInicio?: string
  rutaLogin?: string
  /** Sin ruta de búsqueda (p. ej. en el portal del paciente), el 404 ofrece volver al inicio. */
  rutaBusqueda?: string
}

/** Estados de error comunes a todos los módulos (mockup 12). */
export function EstadoError({
  codigo,
  folio,
  alAgregarAdenda,
  alReintentar,
  rutaInicio = '/',
  rutaLogin = '/login',
  rutaBusqueda = '/recepcion/buscar',
}: Props) {
  const c = CONTENIDOS[codigo] ?? GENERICO
  const accion = c.accion

  return (
    <section className={`estado-error estado-error--${c.tono}`} role="alert">
      <p className="estado-error__etiqueta">{c.etiqueta}</p>
      <h2 className="estado-error__titulo">{c.titulo}</h2>
      <p className="estado-error__texto">
        {c.texto}
        {folio && (
          <>
            {' '}
            Folio: <strong>{folio}</strong>
          </>
        )}
      </p>
      {accion?.tipo === 'inicio' && (
        <Link className="boton boton--secundario" to={rutaInicio}>
          {accion.texto}
        </Link>
      )}
      {accion?.tipo === 'login' && (
        <Link className="boton boton--secundario" to={rutaLogin}>
          {accion.texto}
        </Link>
      )}
      {accion?.tipo === 'busqueda' && (
        <Link className="boton boton--secundario" to={rutaBusqueda ?? rutaInicio}>
          {accion.texto}
        </Link>
      )}
      {accion?.tipo === 'reintentar' && (
        <button type="button" className="boton boton--secundario" onClick={alReintentar ?? (() => window.location.reload())}>
          {accion.texto}
        </button>
      )}
      {accion?.tipo === 'adenda' && alAgregarAdenda && (
        <button type="button" className="boton boton--secundario" onClick={alAgregarAdenda}>
          {accion.texto}
        </button>
      )}
    </section>
  )
}
