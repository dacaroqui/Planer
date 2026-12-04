import { describe, expect, it } from "vitest"
import { coincidirPersona, normalizarPropuesta, propuestaDemostracion, reiniciarCupos, tomarCupo } from "@/lib/tareas-texto"
import { textoHistorial } from "@/lib/tarea-historial"

const personas = [
  { id: "ana", name: "Ana Ejemplo" },
  { id: "valeria", name: "Valeria Gómez" },
]

describe("tareas desde texto", () => {
  it("acepta solo una persona del área y encaja las fechas en el proyecto", () => {
    const lista = normalizarPropuesta(propuestaDemostracion(personas, "2026-11-01", "2026-12-31"), {
      inicio: "2026-11-01",
      fin: "2026-12-31",
      personas,
    })
    expect(lista[0]).toMatchObject({ titulo: "Grabar la clase de color", responsableId: "ana", fechaInicio: "2026-11-01", kpiExitoMeta: "1000" })
    expect(lista[1]).toMatchObject({ responsableId: "", fechaInicio: "2026-11-01", fechaFin: "2026-12-31" })
    expect(coincidirPersona("Valeria", personas)).toBe("valeria")
    expect(coincidirPersona("Pedro", personas)).toBe("")
    expect(textoHistorial("origen", "", "Creada desde texto")).toBe("Creada desde texto")
  })

  it("limita las generaciones seguidas", () => {
    reiniciarCupos()
    for (let i = 0; i < 8; i += 1) expect(tomarCupo("u1", 1_000 + i)).toBe(true)
    expect(tomarCupo("u1", 2_000)).toBe(false)
    expect(tomarCupo("u1", 1_000 + 10 * 60 * 1000 + 1)).toBe(true)
  })
})
