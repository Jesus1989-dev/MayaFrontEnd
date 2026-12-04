import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from './cliente'

function respuesta(status: number, cuerpo: unknown, tipo = 'application/json') {
  return new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': tipo },
  })
}

describe('cliente de la API', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
  })

  it('devuelve el JSON cuando la respuesta es correcta', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(200, { ok: true })))

    await expect(api.get('/api/algo')).resolves.toEqual({ ok: true })
  })

  it('convierte un problem+json en ApiError con su código', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        respuesta(
          409,
          { status: 409, codigo: 'DOCUMENTO_FIRMADO', detail: 'Esta nota ya está firmada' },
          'application/problem+json',
        ),
      ),
    )

    const error = await api.get('/api/nota').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 409,
      codigo: 'DOCUMENTO_FIRMADO',
      message: 'Esta nota ya está firmada',
    })
  })

  it('conserva los errores por campo de una validación', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        respuesta(
          400,
          {
            status: 400,
            codigo: 'VALIDACION',
            detail: 'Revisa los campos marcados.',
            errores: [{ campo: 'curp', mensaje: 'CURP no válida' }],
          },
          'application/problem+json',
        ),
      ),
    )

    const error = (await api.post('/api/pacientes', {}).catch((e: unknown) => e)) as ApiError

    expect(error.errores).toEqual([{ campo: 'curp', mensaje: 'CURP no válida' }])
  })

  it('usa SERVICIO_EXTERNO cuando no hay conexión con el servidor', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(api.get('/api/algo')).rejects.toMatchObject({ codigo: 'SIN_CONEXION' })
  })

  it('pide el token CSRF antes del primer POST si todavía no hay cookie', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/auth/csrf') document.cookie = 'XSRF-TOKEN=nuevo'
      return respuesta(200, {})
    })
    vi.stubGlobal('fetch', fetchMock)

    await api.post('/api/auth/login', {})

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/auth/csrf', '/api/auth/login'])
    const [, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit]
    expect(new Headers(init.headers).get('X-XSRF-TOKEN')).toBe('nuevo')
  })

  it('envía el token CSRF de la cookie en las peticiones que modifican datos', async () => {
    document.cookie = 'XSRF-TOKEN=abc123'
    const fetchMock = vi.fn().mockResolvedValue(respuesta(200, {}))
    vi.stubGlobal('fetch', fetchMock)

    await api.post('/api/pacientes', { nombre: 'María' })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(new Headers(init.headers).get('X-XSRF-TOKEN')).toBe('abc123')
    expect(init.credentials).toBe('same-origin')
    expect(init.body).toBe(JSON.stringify({ nombre: 'María' }))
  })
})
