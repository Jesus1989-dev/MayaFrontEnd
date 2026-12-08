import { api, urlApi } from '../shared/api/cliente'
import type { components } from '../shared/api/v1/mvp3'
import type { Serie } from './api'

/**
 * Imágenes de ejemplo del visor (pedido del cliente: adquisición simulada, PACS después). Están en la base de datos de
 * maya-main (tabla `imagenes_ejemplo`, `GET /api/v1/imagenes-ejemplo`): una radiografía sintética y tomografías y
 * ultrasonidos de archivos DICOM públicos de prueba, sin textos del equipo. No son diagnósticas.
 */
type ImagenEjemplo = components['schemas']['ImagenEjemplo']
type Modalidad = ImagenEjemplo['modalidad']

/** maya-main manda la modalidad DICOM (US, DX, CT); el backend actual, US, RX o TC. */
function modalidadDicom(modalidad: string): Modalidad {
  if (modalidad === 'DX' || modalidad === 'RX' || modalidad === 'CR') return 'DX'
  if (modalidad === 'CT' || modalidad === 'TC') return 'CT'
  return 'US'
}

export async function seriesDeEjemplo(modalidad: string): Promise<Serie[]> {
  const lista = await api.get<ImagenEjemplo[]>(`/api/v1/imagenes-ejemplo?modalidad=${modalidadDicom(modalidad)}`)
  return lista.map((i) => ({ numero: i.serie, descripcion: i.descripcion, imagenes: 1, mmPorPixel: i.mmPorPixel }))
}

export const urlDeEjemplo = (modalidad: string) => (serie: number, _numero: number) =>
  urlApi(`/api/v1/imagenes-ejemplo/${modalidadDicom(modalidad)}/${serie}`)
