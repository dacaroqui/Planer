import { TEAM_LABEL, esTeam } from "@/lib/domain"

export type ColorEquipo = { fondo: string; texto: string }

const COLORES: Record<string, ColorEquipo> = {
  DESARROLLO: { fondo: "#E7F0FB", texto: "#0E3A78" },
  MARKETING: { fondo: "#F3E8FF", texto: "#5B21B6" },
  GROWTH: { fondo: "#E7F6EE", texto: "#166534" },
  ADMINISTRACION: { fondo: "#F8F1E7", texto: "#6B3E0A" },
  COMERCIAL: { fondo: "#FDECEC", texto: "#9F1239" },
  INNOVACION: { fondo: "#EEF2FF", texto: "#3730A3" },
}

export const COLOR_EQUIPO_FALLBACK: ColorEquipo = { fondo: "#F3F4F6", texto: "#3D4A63" }

export function colorEquipo(team: string | null | undefined): ColorEquipo {
  if (!team) return COLOR_EQUIPO_FALLBACK
  return COLORES[team] ?? COLOR_EQUIPO_FALLBACK
}

export function nombreEquipo(team: string | null | undefined) {
  if (!team) return "Sin equipo"
  if (esTeam(team)) return TEAM_LABEL[team]
  return team
}
