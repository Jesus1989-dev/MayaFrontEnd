import { esMayaMain } from '../shared/api/backend'
import { useId, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { PantallaAcceso } from '../shared/acceso/PantallaAcceso'
import { ApiError } from '../shared/api/cliente'
import { useEntrar } from './api'

/** Acceso al portal con correo y contraseña; mismo diseño de acceso que la app del personal. */
export function PaginaEntrar() {
  const entrar = useEntrar()
  const navigate = useNavigate()
  const location = useLocation()
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const ids = { correo: useId(), contrasena: useId() }
  const desde = (location.state as { desde?: string } | null)?.desde

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    entrar.mutate({ correo, contrasena }, { onSuccess: () => navigate(desde ?? '/inicio', { replace: true }) })
  }

  const error = entrar.error
  const sinVerificar = error instanceof ApiError && error.codigo === 'CUENTA_SIN_VERIFICAR'
  return (
    <PantallaAcceso descripcion="Portal del paciente: tus citas y resultados en un solo lugar, sin ir a ventanilla.">
      <form className="login__formulario" onSubmit={enviar} noValidate>
        <h1 className="login__titulo">Entra a tu portal</h1>
        <p className="login__subtitulo">Consulta tus citas y resultados sin ir a ventanilla.</p>

        {error && (
          <div className="login__aviso" role="alert">
            <p className="login__aviso-titulo">{sinVerificar ? 'Falta verificar tu cuenta' : 'No pudimos iniciar tu sesión'}</p>
            <p className="login__aviso-texto">
              {error.message}
              {sinVerificar && (
                <>
                  {' '}
                  <Link to="/registro">Escribir el código de verificación</Link>
                </>
              )}
            </p>
          </div>
        )}

        <div className="campo">
          {/* maya-main: el paciente entra con su CURP (mismo campo). */}
          <label htmlFor={ids.correo}>{esMayaMain() ? 'CURP' : 'Correo electrónico'}</label>
          <input
            id={ids.correo}
            type={esMayaMain() ? 'text' : 'email'}
            autoComplete={esMayaMain() ? 'username' : 'email'}
            value={correo}
            aria-invalid={!!error && !sinVerificar}
            onChange={(e) => setCorreo(e.target.value)}
          />
        </div>
        <div className="campo">
          <label htmlFor={ids.contrasena}>Contraseña</label>
          <input
            id={ids.contrasena}
            type="password"
            autoComplete="current-password"
            value={contrasena}
            aria-invalid={!!error && !sinVerificar}
            onChange={(e) => setContrasena(e.target.value)}
          />
        </div>

        <button type="submit" className="boton boton--primario login__ingresar" disabled={entrar.isPending}>
          {entrar.isPending ? 'Entrando…' : 'Entrar'}
        </button>

        <p className="login__pie">
          ¿Aún no tienes cuenta? <Link to="/registro">Crea tu cuenta</Link>
        </p>
      </form>
    </PantallaAcceso>
  )
}
