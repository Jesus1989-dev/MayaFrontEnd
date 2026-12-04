import { useMutation } from '@tanstack/react-query'
import { guardarArchivoLocal } from '../../pacientes/apiV1'
import { esMayaMain } from './backend'
import { api } from './cliente'

export interface ArchivoSubido {
  id: string
  nombre: string
  tipoContenido: string
  tamano: number
}

/** PDF, JPG o PNG de hasta 10 MB; el backend revisa el contenido real del archivo. */
export function useSubirArchivo() {
  return useMutation({
    // maya-main no tiene /archivos: el archivo se guarda en memoria y viaja con el alta del paciente (pacientes/apiV1).
    mutationFn: async (archivo: File) =>
      esMayaMain() ? guardarArchivoLocal(archivo) : api.subir<ArchivoSubido>('/api/archivos', 'archivo', archivo),
  })
}
