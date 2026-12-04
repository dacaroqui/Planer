import { describe, expect, it } from "vitest"
import { calendarioEspecial, expandirFechas, festivosColombia, pascua } from "@/lib/fechas-especiales"

function dia(anio: number, nombre: string) {
  return festivosColombia(anio).find((fila) => fila.nombre === nombre)?.fecha
}

describe("fechas especiales de Colombia", () => {
  it("aplica la Ley Emiliani en 2026 y 2027", () => {
    expect(pascua(2026)).toBe("2026-04-05")
    expect(pascua(2027)).toBe("2027-03-28")
    expect(dia(2026, "Día de los Reyes Magos")).toBe("2026-01-12")
    expect(dia(2026, "Día de San José")).toBe("2026-03-23")
    expect(dia(2026, "Jueves Santo")).toBe("2026-04-02")
    expect(dia(2026, "Viernes Santo")).toBe("2026-04-03")
    expect(dia(2026, "Ascensión del Señor")).toBe("2026-05-18")
    expect(dia(2026, "Corpus Christi")).toBe("2026-06-08")
    expect(dia(2026, "Sagrado Corazón de Jesús")).toBe("2026-06-15")
    expect(dia(2026, "San Pedro y San Pablo")).toBe("2026-06-29")
    expect(dia(2026, "Asunción de la Virgen")).toBe("2026-08-17")
    expect(dia(2026, "Todos los Santos")).toBe("2026-11-02")
    expect(dia(2026, "Independencia de Cartagena")).toBe("2026-11-16")
    expect(dia(2026, "Inmaculada Concepción")).toBe("2026-12-08")
    expect(dia(2027, "Día de los Reyes Magos")).toBe("2027-01-11")
    expect(dia(2027, "San Pedro y San Pablo")).toBe("2027-07-05")
    expect(dia(2027, "Día de la Raza")).toBe("2027-10-18")
    expect(dia(2027, "Todos los Santos")).toBe("2027-11-01")
    expect(dia(2027, "Independencia de Cartagena")).toBe("2027-11-15")
  })

  it("repite las fechas fijas y deja Amor y Amistad en septiembre", () => {
    const calendario = calendarioEspecial([2026, 2027])
    expect(calendario.find((fila) => fila.nombre === "Amor y Amistad" && fila.fecha.startsWith("2026"))?.fecha).toBe("2026-09-19")
    expect(calendario.find((fila) => fila.nombre === "Día de la Madre" && fila.fecha.startsWith("2026"))?.fecha).toBe("2026-05-10")
    expect(calendario.find((fila) => fila.nombre === "Black Friday" && fila.fecha.startsWith("2026"))?.fecha).toBe("2026-11-27")
    const vistas = expandirFechas(calendario, "2027-02-01", "2027-02-28")
    expect(vistas.some((fila) => fila.nombre === "San Valentín" && fila.fecha === "2027-02-14")).toBe(true)
    expect(calendario.filter((fila) => fila.nombre === "San Valentín")).toHaveLength(1)
  })
})
