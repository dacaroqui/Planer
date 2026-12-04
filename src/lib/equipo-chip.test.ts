import { describe, expect, it } from "vitest"
import { COLOR_EQUIPO_FALLBACK, colorEquipo, nombreEquipo } from "@/lib/equipo-chip"
import { TEAMS, TEAM_LABEL } from "@/lib/domain"

function contraste(fondo: string, texto: string) {
  const luz = (hex: string) => {
    const n = Number.parseInt(hex.slice(1), 16)
    const canal = (c: number) => {
      const s = c / 255
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255)
  }
  const a = luz(fondo)
  const b = luz(texto)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

describe("color del equipo", () => {
  it("da el mismo color al mismo equipo y un color de reserva al resto", () => {
    expect(colorEquipo("MARKETING")).toEqual(colorEquipo("MARKETING"))
    expect(colorEquipo("DESARROLLO")).not.toEqual(colorEquipo("MARKETING"))
    expect(colorEquipo("OTRO")).toEqual(COLOR_EQUIPO_FALLBACK)
    expect(colorEquipo(null)).toEqual(COLOR_EQUIPO_FALLBACK)
    expect(nombreEquipo("DESARROLLO")).toBe("Producto")
    expect(nombreEquipo(null)).toBe("Sin equipo")
    for (const team of TEAMS) {
      expect(nombreEquipo(team)).toBe(TEAM_LABEL[team])
      expect(contraste(colorEquipo(team).fondo, colorEquipo(team).texto)).toBeGreaterThanOrEqual(4.5)
    }
  })
})
