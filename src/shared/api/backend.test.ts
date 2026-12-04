import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from './cliente'
import { backend, borrarToken, codigoDeProblema, guardarToken, tokenVigente } from './backend'

function respuesta(status: number, cuerpo: unknown, tipo = 'application/json') {
  return new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': tipo } })
}

describe('Códigos de error de maya-main (problem+json)', () => {
  it('traduce el URN a los códigos del frontend', () => {
    expect(codigoDeProblema({ type: 'urn:maya:error:credenciales-incorrectas' }, 401)).toBe('CREDENCIALES_INVALIDAS')
    expect(codigoDeProblema({ type: 'urn:maya:error:cuenta-bloqueada' }, 403)).toBe('CUENTA_BLOQUEADA')
    expect(codigoDeProblema({ type: 'urn:maya:error:sin-permiso' }, 403)).toBe('SIN_PERMISO')
    expect(codigoDeProblema({ type: 'urn:maya:error:horario-ocupado' }, 409)).toBe('HORARIO_OCUPADO')
    expect(codigoDeProblema({ type: 'urn:maya:error:error-servidor' }, 500)).toBe('ERROR_INTERNO')
  })

  it('sin URN, decide por el estado', () => {
    expect(codigoDeProblema({}, 503)).toBe('ERROR_INTERNO')
    expect(codigoDeProblema({ type: 'about:blank' }, 400)).toBe('VALIDACION')
  })
})

describe('Token del personal en memoria', () => {
  afterEach(() => borrarToken())

  it('se usa mientras está vigente y se olvida al vencer', () => {
    guardarToken('abc', '2026-12-03T11:00:00-06:00')
    expect(tokenVigente(new Date('2026-12-03T10:59:00-06:00').getTime())).toBe('abc')
    expect(tokenVigente(new Date('2026-12-03T11:00:00-06:00').getTime())).toBeNull()
    expect(tokenVigente(new Date('2026-12-03T10:00:00-06:00').getTime())).toBeNull()
  })
})

describe('Backend por defecto', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('es maya-main si no se pide el viejo, y el viejo solo con VITE_BACKEND=actual', () => {
    vi.stubEnv('VITE_BACKEND', '')
    expect(backend()).toBe('maya-main')
    vi.stubEnv('VITE_BACKEND', 'maya-main')
    expect(backend()).toBe('maya-main')
    vi.stubEnv('VITE_BACKEND', 'actual')
    expect(backend()).toBe('actual')
  })
})

describe('Cliente con VITE_BACKEND=maya-main', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    borrarToken()
  })

  it('manda el JWT en Authorization y no pide CSRF', async () => {
    vi.stubEnv('VITE_BACKEND', 'maya-main')
    guardarToken('jwt-de-prueba', new Date(Date.now() + 60_000).toISOString())
    const fetch = vi.fn().mockResolvedValue(respuesta(200, { id: 1 }))
    vi.stubGlobal('fetch', fetch)

    await api.post('/api/v1/citas', { pacienteId: 1 })

    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/v1/citas')
    const headers = init.headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer jwt-de-prueba')
    expect(headers.get('X-XSRF-TOKEN')).toBeNull()
  })

  it('convierte el ProblemDetail en ApiError y olvida el token ante un 401', async () => {
    vi.stubEnv('VITE_BACKEND', 'maya-main')
    guardarToken('vencido-en-el-servidor', new Date(Date.now() + 60_000).toISOString())
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        respuesta(401, { type: 'urn:maya:error:no-autenticado', title: 'No autenticado', status: 401, detail: 'Inicia sesión.' }, 'application/problem+json'),
      ),
    )

    const error = await api.get('/api/v1/auth/sesion').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 401, codigo: 'NO_AUTENTICADO', message: 'Inicia sesión.' })
    expect(tokenVigente()).toBeNull()
  })
})
