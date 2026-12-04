import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useDefinirContrasena } from '../administracion/api'
import { ApiError } from '../shared/api/cliente'
import { PantallaAcceso } from '../shared/acceso/PantallaAcceso'

/** Enlace del correo de alta (Módulo 5): la persona nueva define su contraseña y ya puede entrar. */
export function PaginaDefinirContrasena() {
  const [parametros] = useSearchParams()
  const token = parametros.get('token') ?? ''
  const definir = useDefinirContrasena()
  const [contrasena, setContrasena] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const distintas = confirmacion.length > 0 && confirmacion !== contrasena
  const error = definir.error instanceof ApiError ? definir.error : null

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (!distintas) definir.mutate({ token, contrasena })
  }

  return (
    <PantallaAcceso descripcion="Te damos la bienvenida al equipo. Define tu contraseña para entrar por primera vez.">
        {definir.isSuccess ? (
          <div className="login__formulario">
            <h1 className="login__titulo">Contraseña guardada</h1>
            <p className="login__subtitulo" role="status">
              Listo: ya puedes iniciar sesión con tu usuario o tu correo.
            </p>
            <Link className="boton boton--primario login__ingresar" to="/login">
              Iniciar sesión
            </Link>
          </div>
        ) : !token ? (
          <div className="login__formulario">
            <h1 className="login__titulo">Define tu contraseña</h1>
            <p className="login__subtitulo" role="alert">
              El enlace está incompleto. Ábrelo de nuevo desde el correo que te enviamos.
            </p>
          </div>
        ) : (
          <form className="login__formulario" onSubmit={enviar} noValidate>
            <h1 className="login__titulo">Define tu contraseña</h1>
            <p className="login__subtitulo">Al menos 8 caracteres, con letras y números.</p>
            {error && (
              <div className="login__aviso" role="alert">
                <p className="login__aviso-titulo">No pudimos guardar tu contraseña</p>
                <p className="login__aviso-texto">{error.errores[0]?.mensaje ?? error.message}</p>
              </div>
            )}
            <div className="campo">
              <label htmlFor="nueva">Nueva contraseña</label>
              <input id="nueva" type="password" autoComplete="new-password" value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="confirmacion">Confirma la contraseña</label>
              <input
                id="confirmacion"
                type="password"
                autoComplete="new-password"
                value={confirmacion}
                aria-invalid={distintas}
                onChange={(e) => setConfirmacion(e.target.value)}
              />
              {distintas && <p className="campo__error">Las contraseñas no coinciden.</p>}
            </div>
            <button
              type="submit"
              className="boton boton--primario login__ingresar"
              disabled={!contrasena || contrasena !== confirmacion || definir.isPending}
            >
              Guardar contraseña
            </button>
          </form>
        )}
    </PantallaAcceso>
  )
}
