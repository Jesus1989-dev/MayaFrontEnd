import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import { ApiError } from '../shared/api/cliente'
import { PantallaAcceso } from '../shared/acceso/PantallaAcceso'
import { rutaTrasIniciarSesion, useIniciarSesion, useInstituciones } from './sesion'

const esquema = z.object({
  usuario: z.string().trim().min(1, 'Escribe tu usuario o correo'),
  contrasena: z.string().min(1, 'Escribe tu contraseña'),
  institucionId: z.string().min(1, 'Elige una institución'),
})

type Formulario = z.infer<typeof esquema>

function AvisoDeError({ error }: { error: Error }) {
  const bloqueada = error instanceof ApiError && error.codigo === 'CUENTA_BLOQUEADA'
  const credenciales = error instanceof ApiError && error.codigo === 'CREDENCIALES_INVALIDAS'

  let titulo = 'No se pudo iniciar sesión'
  let texto = error.message
  if (bloqueada) {
    titulo = 'Cuenta bloqueada temporalmente'
  } else if (credenciales) {
    titulo = 'Usuario o contraseña incorrectos'
    texto = 'Revisa tus datos. Después de varios intentos fallidos la cuenta se bloquea temporalmente.'
  }

  return (
    <div className="login__aviso" role="alert">
      <p className="login__aviso-titulo">{titulo}</p>
      <p className="login__aviso-texto">{texto}</p>
    </div>
  )
}

/** Pantalla 01 · Inicio de sesión para personal clínico y administrativo. */
export function PaginaLogin() {
  const navigate = useNavigate()
  const location = useLocation()
  const instituciones = useInstituciones()
  const iniciar = useIniciarSesion()
  const [mostrarAyuda, setMostrarAyuda] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<Formulario>({
    resolver: zodResolver(esquema),
    defaultValues: { usuario: '', contrasena: '', institucionId: '' },
  })

  const lista = instituciones.data ?? []
  useEffect(() => {
    const datos = instituciones.data
    // Si la institución llega después del primer submit, se selecciona y se limpia el error para que el
    // usuario no vea «Elige una institución» con el combo ya mostrando «Hospital General MAYA».
    if (datos?.length === 1) {
      setValue('institucionId', String(datos[0].id), { shouldValidate: true })
      clearErrors('institucionId')
    }
  }, [instituciones.data, setValue, clearErrors])

  const enviar = handleSubmit((datos) =>
    iniciar.mutate(
      { usuario: datos.usuario, contrasena: datos.contrasena, institucionId: Number(datos.institucionId) },
      {
        onSuccess: (sesion) => {
          const desde = (location.state as { desde?: string } | null)?.desde
          navigate(rutaTrasIniciarSesion(sesion.rol, desde), { replace: true })
        },
      },
    ),
  )

  const errorCredenciales = iniciar.error instanceof ApiError && iniciar.error.status !== 400

  return (
    <PantallaAcceso descripcion="Expediente clínico integrado: registro, laboratorio e imagenología en un solo lugar.">
        <form className="login__formulario" onSubmit={enviar} noValidate>
          <h1 className="login__titulo">Iniciar sesión</h1>
          <p className="login__subtitulo">Acceso para personal clínico y administrativo.</p>

          {iniciar.error && <AvisoDeError error={iniciar.error} />}

          <div className="campo">
            <label htmlFor="usuario">Usuario o correo</label>
            <input
              id="usuario"
              autoComplete="username"
              aria-invalid={!!errors.usuario || errorCredenciales}
              {...register('usuario')}
            />
            {errors.usuario && <p className="campo__error">{errors.usuario.message}</p>}
          </div>

          <div className="campo">
            <label htmlFor="contrasena">Contraseña</label>
            <input
              id="contrasena"
              type="password"
              autoComplete="current-password"
              aria-invalid={!!errors.contrasena || errorCredenciales}
              {...register('contrasena')}
            />
            {errors.contrasena && <p className="campo__error">{errors.contrasena.message}</p>}
          </div>

          <div className="campo">
            <label htmlFor="institucionId">Institución</label>
            <select id="institucionId" aria-invalid={!!errors.institucionId} {...register('institucionId')}>
              <option value="">{instituciones.isPending ? 'Cargando…' : 'Elige tu institución'}</option>
              {lista.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nombre}
                </option>
              ))}
            </select>
            {errors.institucionId && <p className="campo__error">{errors.institucionId.message}</p>}
            {instituciones.isError && (
              <p className="campo__error" role="alert">
                No se pudo cargar la lista de instituciones: el servidor no responde.{' '}
                <button type="button" className="enlace" onClick={() => void instituciones.refetch()}>
                  Reintentar
                </button>
              </p>
            )}
          </div>

          <button type="button" className="login__olvido" onClick={() => setMostrarAyuda((v) => !v)}>
            ¿Olvidaste tu contraseña?
          </button>
          {mostrarAyuda && (
            <p className="login__ayuda">
              Pide al administrador de tu institución que restablezca tu contraseña.
            </p>
          )}

          <button type="submit" className="boton boton--primario login__ingresar" disabled={iniciar.isPending}>
            {iniciar.isPending ? 'Ingresando…' : 'Ingresar'}
          </button>

          <p className="login__pie">
            Cada acceso queda registrado en la bitácora (NOM-024-SSA3-2012). Sesión cifrada.
          </p>
        </form>
    </PantallaAcceso>
  )
}
