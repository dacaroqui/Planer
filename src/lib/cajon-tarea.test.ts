import { describe, expect, it } from "vitest"
import { aplicarEnPlan, hrefVolver, idTarea, urlConTarea, vecino } from "@/lib/cajon-tarea"

describe("cajón de la tarea", () => {
  it("pone y quita la tarea de la url sin perder los filtros", () => {
    expect(urlConTarea("/plan?q=color&vista=contenidos", "t1")).toBe("/plan?q=color&vista=contenidos&tarea=t1")
    expect(urlConTarea("/plan?q=color&tarea=t1", null)).toBe("/plan?q=color")
    expect(idTarea("?q=color&tarea=t1")).toBe("t1")
    expect(idTarea("")).toBeNull()
  })

  it("avanza y retrocede dentro de la lista filtrada", () => {
    expect(vecino(["a", "b", "c"], "b", 1)).toBe("c")
    expect(vecino(["a", "b", "c"], "b", -1)).toBe("a")
    expect(vecino(["a", "b"], "b", 1)).toBeNull()
    expect(vecino(["a"], "z", 1)).toBeNull()
  })

  it("volver usa la lista guardada y, si no hay, el proyecto", () => {
    expect(hrefVolver("p1", { href: "/plan?persona=Ana", scroll: 120 })).toBe("/plan?persona=Ana")
    expect(hrefVolver("p1", null)).toBe("/proyectos/p1")
  })

  it("refresca la fila con el cambio del cajón", () => {
    const fila = { id: "t1", actividad: "Antes", estado: "PENDIENTE", inicio: null, fin: null, responsableId: null, responsable: "Sin asignar" }
    expect(aplicarEnPlan(fila, { id: "t1", title: "Después", status: "EN_CURSO" })).toMatchObject({ actividad: "Después", estado: "EN_CURSO" })
    expect(aplicarEnPlan(fila, { id: "otra", title: "No" }).actividad).toBe("Antes")
  })
})
