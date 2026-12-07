import { describe, expect, it } from "vitest"
import { horarioBase, resumenHorario, trabajaEseDia, validarHorario } from "@/lib/horario"

describe("horario semanal", () => {
  it("resume de lunes a viernes y conserva una nota", () => {
    const dias = horarioBase()
    dias[4] = { ...dias[4], notas: "medio tiempo", fin: "13:00" }
    expect(resumenHorario(dias)).toBe("Lun–Jue 8:00–17:00 · Vie 8:00–13:00 · medio tiempo")
    expect(trabajaEseDia(dias, "2026-12-16")).toBe(true)
    expect(trabajaEseDia(dias, "2026-12-13")).toBe(false)
    expect(trabajaEseDia([], "2026-12-13")).toBe(true)
  })

  it("rechaza una salida anterior a la entrada", () => {
    const dias = horarioBase().map((dia) => dia.dia === 1 ? { ...dia, inicio: "18:00", fin: "09:00" } : dia)
    expect(() => validarHorario(dias)).toThrow(/salida/)
  })
})
