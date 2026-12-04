import { useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../shared/api/cliente'
import { codigoDelBuzon, useRegistro, useReenviar, useVerificar } from './api'
import { MarcaMaya } from './LayoutPaciente'
import './paciente.css'

const errorDe = (error: unknown, campo: string) =>
  error instanceof ApiError ? error.errores.find((e) => e.campo === campo)?.mensaje : undefined

/**
 * Portal · Registro y verificación (mockup 10). Paso 1: CURP, correo, contraseña y aviso de privacidad. Paso 2: el
 * código de 6 dígitos enviado al correo que el hospital tiene registrado.
 */
export function PaginaRegistro() {
  const registro = useRegistro()
  const verificar = useVerificar()
  const reenviar = useReenviar()
  const navigate = useNavigate()
  const [curp, setCurp] = useState('')
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [acepta, setAcepta] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [enviadoA, setEnviadoA] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const ids = { curp: useId(), correo: useId(), contrasena: useId(), acepta: useId(), codigo: useId() }

  const paso1 = (e: FormEvent) => {
    e.preventDefault()
    registro.mutate(
      { curp: curp.trim().toUpperCase(), correo, contrasena, aceptaAviso: acepta },
      { onSuccess: (r) => setEnviadoA(r.correoOculto) },
    )
  }
  const paso2 = (e: FormEvent) => {
    e.preventDefault()
    verificar.mutate({ curp: curp.trim().toUpperCase(), codigo }, { onSuccess: () => navigate('/inicio', { replace: true }) })
  }

  // Errores de la CURP (no existe, menor de edad, sin correo) se muestran bajo el campo, como el mockup.
  const errorRegistro = registro.error
  const errorCurp =
    errorDe(errorRegistro, 'curp') ??
    (errorRegistro instanceof ApiError && errorRegistro.errores.length === 0 ? errorRegistro.message : undefined)

  return (
    <main className="portal portal--acceso">
      <MarcaMaya />
      <h1 className="portal__titulo">Crea tu cuenta</h1>
      <p className="portal__subtitulo">Consulta tus citas y resultados sin ir a ventanilla.</p>

      <form className="portal__formulario" onSubmit={paso1} noValidate>
        <div className="campo">
          <label htmlFor={ids.curp}>CURP</label>
          <input
            id={ids.curp}
            value={curp}
            maxLength={18}
            autoCapitalize="characters"
            aria-invalid={!!errorCurp}
            disabled={!!enviadoA}
            onChange={(e) => setCurp(e.target.value)}
          />
          {errorCurp && <p className="campo__error">{errorCurp}</p>}
        </div>
        <div className="campo">
          <label htmlFor={ids.correo}>Correo electrónico</label>
          <input
            id={ids.correo}
            type="email"
            autoComplete="email"
            value={correo}
            aria-invalid={!!errorDe(errorRegistro, 'correo')}
            disabled={!!enviadoA}
            onChange={(e) => setCorreo(e.target.value)}
          />
          {errorDe(errorRegistro, 'correo') && <p className="campo__error">{errorDe(errorRegistro, 'correo')}</p>}
        </div>
        <div className="campo">
          <label htmlFor={ids.contrasena}>Contraseña</label>
          <input
            id={ids.contrasena}
            type="password"
            autoComplete="new-password"
            value={contrasena}
            aria-invalid={!!errorDe(errorRegistro, 'contrasena')}
            disabled={!!enviadoA}
            onChange={(e) => setContrasena(e.target.value)}
          />
          {errorDe(errorRegistro, 'contrasena') && <p className="campo__error">{errorDe(errorRegistro, 'contrasena')}</p>}
        </div>
        <label className="casilla portal__casilla" htmlFor={ids.acepta}>
          <input id={ids.acepta} type="checkbox" checked={acepta} disabled={!!enviadoA} onChange={(e) => setAcepta(e.target.checked)} />
          Acepto el aviso de privacidad y el uso de mis datos de salud.
        </label>
        {errorDe(errorRegistro, 'aceptaAviso') && <p className="campo__error">{errorDe(errorRegistro, 'aceptaAviso')}</p>}
        {!enviadoA && (
          <button type="submit" className="boton boton--primario portal__boton" disabled={registro.isPending}>
            Crear cuenta
          </button>
        )}
      </form>

      {enviadoA && (
        <form className="portal__formulario" onSubmit={paso2} noValidate aria-label="Paso 2 · Verificación">
          <p className="portal__exito" role="status">
            <strong>Paso 2.</strong> Enviamos un código de 6 dígitos al correo registrado en el hospital ({enviadoA}).
          </p>
          <div className="campo">
            <label htmlFor={ids.codigo}>Código de 6 dígitos</label>
            <input
              id={ids.codigo}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          {verificar.isError && (
            <div className="portal__alerta" role="alert">
              <p className="portal__alerta-titulo">Paso 2 · El código no es válido o ya venció</p>
              <p>Enviamos un código de 6 dígitos al correo registrado en el hospital.</p>
            </div>
          )}
          {aviso && <p className="portal__exito" role="status">{aviso}</p>}
          <button type="submit" className="boton boton--primario portal__boton" disabled={codigo.length !== 6 || verificar.isPending}>
            Verificar y entrar
          </button>
          <button
            type="button"
            className="boton boton--secundario portal__boton"
            disabled={reenviar.isPending}
            onClick={() => reenviar.mutate(curp.trim().toUpperCase(), { onSuccess: () => setAviso('Te enviamos un código nuevo.') })}
          >
            Reenviar código
          </button>
          {import.meta.env.DEV && (
            <button
              type="button"
              className="enlace"
              onClick={async () => setCodigo((await codigoDelBuzon(curp.trim().toUpperCase())) ?? '')}
            >
              Solo en desarrollo: leer el código del buzón de prueba
            </button>
          )}
        </form>
      )}

      <p className="portal__pie">
        ¿Ya tienes cuenta? <Link to="/entrar">Inicia sesión</Link>
      </p>
    </main>
  )
}
