import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { api } from '../api/cliente'
import './FotoPaciente.css'

/**
 * URL de la foto. Backend actual: /api/archivos/{id} (la cookie viaja sola). maya-main: el id es "paciente:{id}" y la
 * foto se descarga con el JWT desde /api/v1/pacientes/{id}/foto, porque un <img> no puede mandar el encabezado.
 */
function useUrlFoto(archivoId: string | null): string | null {
  const pacienteId = archivoId?.startsWith('paciente:') ? archivoId.slice('paciente:'.length) : null
  const foto = useQuery({
    queryKey: ['foto-paciente', pacienteId],
    queryFn: () => api.blob(`/api/v1/pacientes/${pacienteId}/foto`),
    enabled: pacienteId !== null,
    staleTime: Infinity,
  })
  const urlBlob = useMemo(() => (foto.data ? URL.createObjectURL(foto.data) : null), [foto.data])
  useEffect(() => () => (urlBlob ? URL.revokeObjectURL(urlBlob) : undefined), [urlBlob])
  if (!archivoId) return null
  return pacienteId === null ? `/api/archivos/${archivoId}` : urlBlob
}

/** Recuadro de la foto del paciente (mockups 04, 05 y 06). Sin foto muestra el texto "FOTO", como el maquetado. */
export function FotoPaciente({ archivoId, nombre }: { archivoId: string | null; nombre: string }) {
  const url = useUrlFoto(archivoId)
  return (
    <div className={url ? 'foto-paciente foto-paciente--con-imagen' : 'foto-paciente'}>
      {url ? <img src={url} alt={`Foto de ${nombre}`} /> : <span aria-label="Sin foto">FOTO</span>}
    </div>
  )
}
