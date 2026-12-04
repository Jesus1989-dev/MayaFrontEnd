import '../enfermeria/enfermeria.css'

export function Insignia({ texto, tono }: { texto: string; tono: string }) {
  return <span className={`insignia insignia--${tono}`}>{texto}</span>
}
