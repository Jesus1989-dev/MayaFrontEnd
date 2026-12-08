/** Fecha local aaaa-mm-dd, n días después de {@code base}. */
export function sumarDias(base: string, n: number) {
  const [a, m, d] = base.split('-').map(Number)
  const f = new Date(a, m - 1, d + n)
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
}

/** «Lunes, 7 de diciembre». */
export function fechaLarga(iso: string) {
  const [a, m, d] = iso.split('-').map(Number)
  const texto = new Date(a, m - 1, d).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}
