/**
 * Consulta y nota SOAP contra maya-main (/api/v1/notas-soap, mvp1.yaml). Traduce a los tipos de consulta/api.ts.
 *
 * Diferencias que se resuelven aquí:
 * - No hay un "contexto de consulta": se arma con la cita (citas de hoy del médico), el paciente, la somatometría y
 *   la nota de la cita (se busca por `citaId` en las notas del paciente).
 * - La nota se crea vacía (POST /notas-soap) y luego se edita (PUT) y se firma (POST /firma).
 * - **No hay adendas** (respuesta de producto del 03/12): lo firmado se corrige con una **nota de corrección**
 *   (POST /correccion), que copia la nota, se edita y se firma; la original queda como reemplazada.
 * - El diagnóstico final después de firmar se registra una vez con POST /diagnostico-final.
 */
import { ApiError, api } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp1'
import * as citasV1 from '../agenda/apiV1'
import * as pacientesV1 from '../pacientes/apiV1'
import { deRegistro } from '../enfermeria/apiV1'
import { hoyIso } from '../agenda/api'
import { claveDiagnostico } from './api'
import type { Antecedentes, AntecedentesDetalle, ClaveDiagnostico, ContextoConsulta, Diagnostico, SistemaCie, SolicitudNota, VistaNota } from './api'

type NotaV1 = components['schemas']['NotaSoap']
type ResumenV1 = components['schemas']['NotaSoapResumen']
type PaginaNotasV1 = components['schemas']['PaginaNotasSoap']
type DiagnosticoV1 = components['schemas']['Diagnostico']
type PaginaDiagnosticosV1 = components['schemas']['PaginaDiagnosticos']
type RegistroSomatometriaV1 = components['schemas']['RegistroSomatometria']

const equivalencia = (d: DiagnosticoV1): Diagnostico['equivalencia'] =>
  d.equivalencia
    ? {
        sistema: d.equivalencia.sistema,
        codigo: d.equivalencia.codigo ?? null,
        descripcion: d.equivalencia.descripcion ?? null,
        exactitud: d.equivalencia.exactitud,
      }
    : null

const diagnostico = (d: DiagnosticoV1 | null | undefined): Diagnostico | null =>
  d ? { sistema: d.sistema, codigo: d.codigo, descripcion: d.descripcion, equivalencia: equivalencia(d) } : null

export function deNota(n: NotaV1): VistaNota {
  return {
    id: n.id,
    citaId: n.citaId,
    pacienteId: n.pacienteId,
    medicoId: n.medico.id,
    medico: n.medico.nombre,
    subjetivo: n.subjetivo ?? null,
    objetivo: n.objetivo ?? null,
    diagnosticoPresuntivo: diagnostico(n.diagnosticoPresuntivo),
    diagnosticoFinal: diagnostico(n.diagnosticoFinal),
    plan: n.plan ?? null,
    notaEvolucion: n.notaEvolucion ?? null,
    estado: n.estado === 'FIRMADA' ? 'FIRMADA' : 'BORRADOR',
    actualizadaEn: n.actualizadaEn,
    firmadaEn: n.firmadaEn ?? null,
    adendas: [],
    corrigeANotaId: n.corrigeANotaId ?? null,
    motivoCorreccion: n.motivoCorreccion ?? null,
    reemplazadaPorNotaId: n.reemplazadaPorNotaId ?? null,
    diagnosticoFinalRegistrado: n.diagnosticoFinalRegistro
      ? { fecha: n.diagnosticoFinalRegistro.registradoEn, medico: n.diagnosticoFinalRegistro.medico.nombre }
      : null,
  }
}

async function resumenes(pacienteId: number): Promise<ResumenV1[]> {
  const pagina = await api.get<PaginaNotasV1>(`/api/v1/pacientes/${pacienteId}/notas-soap?tamano=100`)
  return pagina.contenido ?? []
}

const leer = async (id: number) => deNota(await api.get<NotaV1>(`/api/v1/notas-soap/${id}`))

/**
 * Nota vigente de la cita: la corrección en borrador si la hay (es la que se edita), si no la firmada que no fue
 * reemplazada, si no el borrador. Las canceladas no cuentan.
 */
async function notaDeCita(citaId: number, pacienteId: number): Promise<VistaNota | null> {
  const deLaCita = (await resumenes(pacienteId)).filter((n) => n.citaId === citaId && n.estado !== 'CANCELADA')
  const elegida =
    deLaCita.find((n) => n.estado === 'BORRADOR' && n.corrigeANotaId) ??
    deLaCita.find((n) => n.estado === 'FIRMADA' && !n.reemplazadaPorNotaId) ??
    deLaCita.find((n) => n.estado === 'BORRADOR')
  return elegida ? leer(elegida.id) : null
}

function textoSomatometria(r: RegistroSomatometriaV1): string {
  return deRegistro(r).resumen
}

export async function contexto(citaId: number): Promise<ContextoConsulta> {
  const cita = (await citasV1.citasDeHoy()).find((c) => c.id === citaId)
  if (!cita) throw new ApiError(404, 'NO_ENCONTRADO', 'Esa cita no está entre tus citas de hoy.')
  const [paciente, somatometria, nota] = await Promise.all([
    pacientesV1.obtener(cita.pacienteId),
    api.get<RegistroSomatometriaV1>(`/api/v1/citas/${citaId}/somatometria`).then(textoSomatometria, () => null),
    notaDeCita(citaId, cita.pacienteId),
  ])
  return {
    cita: {
      id: cita.id,
      hora: cita.hora,
      fecha: hoyIso(),
      tipo: cita.tipo,
      motivo: cita.motivo,
      estado: cita.estado,
      medicoId: cita.medicoId,
    },
    paciente,
    somatometria,
    nota,
  }
}

const vacio = (texto: string) => (texto.trim() ? texto : undefined)
const clave = (d: ClaveDiagnostico | null) =>
  d ? { sistema: d.sistema, codigo: d.codigo, codigoEquivalente: d.codigoEquivalente } : undefined

/** Guarda el borrador (creándolo si la cita aún no tiene nota) y, si se pide, lo firma. */
export async function guardar(citaId: number, notaId: number | null, s: SolicitudNota, firmar: boolean): Promise<VistaNota> {
  const id = notaId ?? (await api.post<NotaV1>('/api/v1/notas-soap', { citaId })).id
  await api.put<NotaV1>(`/api/v1/notas-soap/${id}`, {
    subjetivo: vacio(s.subjetivo),
    objetivo: vacio(s.objetivo),
    diagnosticoPresuntivo: clave(s.diagnosticoPresuntivo),
    diagnosticoFinal: clave(s.diagnosticoFinal),
    plan: vacio(s.plan),
    notaEvolucion: vacio(s.notaEvolucion),
  })
  if (!firmar) return leer(id)
  return deNota(await api.post<NotaV1>(`/api/v1/notas-soap/${id}/firma`))
}

/** Notas firmadas del paciente, completas y de la más reciente a la más antigua. */
export async function notasDePaciente(pacienteId: number): Promise<VistaNota[]> {
  const firmadas = (await resumenes(pacienteId)).filter((n) => n.estado === 'FIRMADA')
  return Promise.all(firmadas.map((n) => leer(n.id)))
}

/** Crea la nota de corrección (borrador con el contenido copiado) de una nota firmada. */
export async function corregir(notaId: number, motivo: string): Promise<VistaNota> {
  return deNota(await api.post<NotaV1>(`/api/v1/notas-soap/${notaId}/correccion`, { motivo }))
}

/** Registra una sola vez el diagnóstico final de una nota firmada que no lo traía. */
export async function registrarDiagnosticoFinal(notaId: number, d: Diagnostico): Promise<VistaNota> {
  return deNota(
    await api.post<NotaV1>(`/api/v1/notas-soap/${notaId}/diagnostico-final`, claveDiagnostico(d)),
  )
}

export async function buscarDiagnosticos(sistema: SistemaCie, q: string): Promise<Diagnostico[]> {
  const pagina = await api.get<PaginaDiagnosticosV1>(
    `/api/v1/catalogos/diagnosticos?sistema=${sistema}&q=${encodeURIComponent(q)}&tamano=20`,
  )
  const lista = (pagina.contenido ?? []) as DiagnosticoV1[]
  return lista.map((d) => diagnostico(d)!)
}

type AntecedentesV1 = components['schemas']['Antecedentes']

const deAntecedentes = (a: AntecedentesV1): Antecedentes => ({
  heredofamiliares: a.heredofamiliares ?? '',
  personalesPatologicos: a.personalesPatologicos ?? '',
  personalesNoPatologicos: a.personalesNoPatologicos ?? '',
  completos: a.completos,
  detalle: a.detalle ?? null,
  actualizadosPor: a.actualizadosPor ?? null,
  actualizadosEn: a.actualizadosEn ?? null,
})

/** Antecedentes del paciente (NOM-024); sin captura previa llegan vacíos. */
export async function antecedentes(pacienteId: number): Promise<Antecedentes> {
  return deAntecedentes(await api.get<AntecedentesV1>(`/api/v1/pacientes/${pacienteId}/antecedentes`))
}

export async function guardarAntecedentes(
  pacienteId: number,
  a: Pick<Antecedentes, 'heredofamiliares' | 'personalesPatologicos' | 'personalesNoPatologicos'>,
): Promise<Antecedentes> {
  return deAntecedentes(
    await api.put<AntecedentesV1>(`/api/v1/pacientes/${pacienteId}/antecedentes`, {
      heredofamiliares: vacio(a.heredofamiliares) ?? null,
      personalesPatologicos: vacio(a.personalesPatologicos) ?? null,
      personalesNoPatologicos: vacio(a.personalesNoPatologicos) ?? null,
    }),
  )
}

/** Antecedentes completos (etapa 3): el backend arma los tres textos a partir del detalle. */
export async function guardarAntecedentesDetalle(pacienteId: number, detalle: AntecedentesDetalle): Promise<Antecedentes> {
  return deAntecedentes(await api.put<AntecedentesV1>(`/api/v1/pacientes/${pacienteId}/antecedentes`, { detalle }))
}
