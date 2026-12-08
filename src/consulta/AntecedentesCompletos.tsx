import { useId, useState } from 'react'
import { ApiError } from '../shared/api/cliente'
import { useGuardarAntecedentesDetalle, type Antecedentes, type AntecedentesDetalle } from './api'
import { detalleInicial, NO_PATOLOGICOS, PADECIMIENTOS, PATOLOGICOS, type Padecimiento } from './antecedentesDetalle'
import { Desplegable } from './Desplegable'

/**
 * Antecedentes completos (plan de historia clínica, etapa 3; casillas pedidas por Angie el 08/12): cada padecimiento
 * heredofamiliar, cada antecedente patológico y no patológico es una casilla que, al marcarla, abre su campo para la
 * explicación del médico. Con esto el backend arma los textos de siempre (la firma de primera vez sigue pidiendo los tres
 * grupos). Las alergias se editan en la cabecera del paciente.
 */
export function AntecedentesCompletos({
  pacienteId,
  inicial,
  primeraVez,
  error,
  alGuardar,
}: {
  pacienteId: number
  inicial: Antecedentes
  primeraVez: boolean
  error?: string
  alGuardar: () => void
}) {
  const id = useId()
  const guardar = useGuardarAntecedentesDetalle(pacienteId)
  const [d, setD] = useState<AntecedentesDetalle>(() => detalleInicial(inicial))
  const cambiado = JSON.stringify(d) !== JSON.stringify(detalleInicial(inicial))
  const her = d.heredofamiliares ?? {}
  const pat = (d.patologicos ?? {}) as Record<string, string | boolean | null | undefined>
  const nop = (d.noPatologicos ?? {}) as Record<string, string | null | undefined>
  const padecimientos = her.padecimientos ?? []

  const setHer = (cambio: Partial<typeof her>) => setD((x) => ({ ...x, heredofamiliares: { ...x.heredofamiliares, ...cambio } }))
  const setPat = (cambio: Record<string, unknown>) => setD((x) => ({ ...x, patologicos: { ...x.patologicos, ...cambio } }))
  const setNop = (cambio: Record<string, unknown>) => setD((x) => ({ ...x, noPatologicos: { ...x.noPatologicos, ...cambio } }))

  const marcado = (p: Padecimiento) => padecimientos.find((x) => x.padecimiento === p)
  const alternar = (p: Padecimiento, si: boolean) =>
    setHer({ padecimientos: si ? [...padecimientos, { padecimiento: p, detalle: '' }] : padecimientos.filter((x) => x.padecimiento !== p) })

  /** Casilla que, marcada, abre su campo (valor no nulo = marcada; '' = marcada sin escribir). */
  const casillaConCampo = (
    clave: string,
    etiqueta: string,
    valor: string | null | undefined,
    cambiar: (v: string | null) => void,
    sugerencia: string,
  ) => (
    <li key={clave}>
      <label className="casilla">
        <input type="checkbox" checked={valor !== null && valor !== undefined} onChange={(e) => cambiar(e.target.checked ? '' : null)} />
        {etiqueta}
      </label>
      {valor !== null && valor !== undefined && (
        <textarea
          aria-label={`Explicación de ${etiqueta}`}
          rows={1}
          maxLength={500}
          value={valor}
          placeholder={sugerencia}
          onChange={(e) => cambiar(e.target.value)}
        />
      )}
    </li>
  )
  const notas = (valor: string | null | undefined, cambiar: (v: string) => void, etiqueta: string) => (
    <div className="campo antecedentes-completos__ancho">
      <label htmlFor={`${id}-${etiqueta}`}>{etiqueta}</label>
      <textarea id={`${id}-${etiqueta}`} rows={2} maxLength={1000} value={valor ?? ''} onChange={(e) => cambiar(e.target.value)} />
    </div>
  )

  return (
    <Desplegable
      titulo={`Antecedentes (NOM-024)${primeraVez ? ' · obligatorios en primera vez' : ''}`}
      insignia={inicial.completos && !cambiado ? 'Completos' : undefined}
      abierto={primeraVez}
    >
      <fieldset className="antecedentes antecedentes-completos" aria-label="Antecedentes">
        <section className="antecedentes-completos__grupo" aria-label="Heredofamiliares">
          <div className="antecedentes-completos__cabecera">
            <h3>Heredofamiliares</h3>
            <label className="casilla">
              <input type="checkbox" checked={!!her.negados} onChange={(e) => setHer({ negados: e.target.checked })} />
              Heredofamiliares negados
            </label>
          </div>
          <ul className="casillas-con-campo">
            {PADECIMIENTOS.map((p) =>
              casillaConCampo(
                p.valor,
                p.etiqueta,
                marcado(p.valor) ? (marcado(p.valor)!.detalle ?? '') : null,
                (v) =>
                  v === null
                    ? alternar(p.valor, false)
                    : marcado(p.valor)
                      ? setHer({ padecimientos: padecimientos.map((x) => (x.padecimiento === p.valor ? { ...x, detalle: v } : x)) })
                      : alternar(p.valor, true),
                p.valor === 'OTRO' ? 'Cuál y en qué familiar' : 'Quién lo tiene (madre, padre, abuelos…) y desde cuándo',
              ),
            )}
          </ul>
          {(her.familiares ?? []).length > 0 && (
            <p className="tabla__secundario">
              Capturados antes: {(her.familiares ?? []).map((f) => `${f.parentesco}: ${f.padecimiento}`).join(' · ')}
            </p>
          )}
          {notas(her.notas, (v) => setHer({ notas: v }), 'Notas heredofamiliares')}
        </section>

        <section className="antecedentes-completos__grupo" aria-label="Personales patológicos">
          <div className="antecedentes-completos__cabecera">
            <h3>Personales patológicos</h3>
            <label className="casilla">
              <input type="checkbox" checked={!!pat.negados} onChange={(e) => setPat({ negados: e.target.checked })} />
              Patológicos negados
            </label>
          </div>
          <ul className="casillas-con-campo">
            {PATOLOGICOS.map((c) =>
              casillaConCampo(c.campo, c.etiqueta, pat[c.campo] as string | null | undefined, (v) => setPat({ [c.campo]: v }), 'Cuál, cuándo y tratamiento'),
            )}
          </ul>
          <p className="tabla__secundario">Las alergias se editan arriba, junto a los datos del paciente.</p>
          {notas(pat.notas as string | null, (v) => setPat({ notas: v }), 'Notas patológicas')}
        </section>

        <section className="antecedentes-completos__grupo" aria-label="Personales no patológicos">
          <h3>Personales no patológicos</h3>
          <ul className="casillas-con-campo">
            {NO_PATOLOGICOS.map((c) => casillaConCampo(c.campo, c.etiqueta, nop[c.campo], (v) => setNop({ [c.campo]: v }), 'Describe (cantidad, frecuencia, tiempo)'))}
          </ul>
          {notas(nop.notas, (v) => setNop({ notas: v }), 'Notas no patológicas')}
        </section>

        {inicial.actualizadosPor && <p className="tabla__secundario">Actualizados por {inicial.actualizadosPor}</p>}
        {error && <p className="campo__error">{error}</p>}
        {guardar.isError && (
          <p className="aviso-error" role="alert">
            {guardar.error instanceof ApiError && guardar.error.errores.length > 0 ? guardar.error.errores.map((x) => x.mensaje).join(' ') : guardar.error.message}
          </p>
        )}
        <button type="button" className="boton boton--secundario" disabled={!cambiado || guardar.isPending} onClick={() => guardar.mutate(d, { onSuccess: alGuardar })}>
          {guardar.isPending ? 'Guardando…' : 'Guardar antecedentes'}
        </button>
      </fieldset>
    </Desplegable>
  )
}
