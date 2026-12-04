import { colorEquipo, nombreEquipo } from "@/lib/equipo-chip"

export function ChipEquipo({ team, admin = false }: { team: string | null | undefined; admin?: boolean }) {
  if (!team && !admin) return null
  const color = colorEquipo(team)
  const nombre = nombreEquipo(team)
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-4"
      style={{ backgroundColor: color.fondo, color: color.texto }}
    >
      {nombre}
    </span>
  )
}
