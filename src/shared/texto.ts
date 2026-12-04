/** Minúsculas, sin acentos y sin espacios extra: para comparar al buscar. */
export function normalizarBusqueda(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** "María Fernanda Ruiz Salgado" → "María F. Ruiz Salgado", como en los mockups (los dos apellidos al final). */
export function nombreAbreviado(nombre: string): string {
  const partes = nombre.split(' ')
  if (partes.length <= 3) return nombre
  return [partes[0], ...partes.slice(1, -2).map((p) => `${p[0]}.`), ...partes.slice(-2)].join(' ')
}

/** "Dr. Luis Méndez" → "Dr. Méndez", como la columna Médico del mockup de laboratorio. */
export function medicoCorto(nombre: string): string {
  const partes = nombre.split(' ')
  return partes.length > 2 && /^Dra?\.$/.test(partes[0]) ? `${partes[0]} ${partes[partes.length - 1]}` : nombre
}

/** "Química sanguínea (6 elementos)" → "Química sanguínea". */
export function estudioCorto(estudio: string): string {
  return estudio.replace(/\s*\(.*\)$/, '')
}
