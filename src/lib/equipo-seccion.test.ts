import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { agruparPorEquipo, moverEnOrden, ordenDeEquipos, reordenarDentro } from "@/lib/equipo-seccion"

const proyectos = [
  { id: "m", team: "MARKETING" as const },
  { id: "d", team: "DESARROLLO" as const },
  { id: "g", team: "GROWTH" as const },
  { id: "s", team: null },
]

describe("secciones de equipo", () => {
  it("agrupa en el orden Producto, Marketing, Growth y deja Sin equipo al final", () => {
    expect(agruparPorEquipo(proyectos).map((item) => item.clave)).toEqual(["DESARROLLO", "MARKETING", "GROWTH", "sin"])
    expect(agruparPorEquipo(proyectos, ["GROWTH", "MARKETING"]).map((item) => item.clave)).toEqual(["GROWTH", "MARKETING", "DESARROLLO", "sin"])
    expect(agruparPorEquipo(proyectos.filter((item) => item.team === "MARKETING")).map((item) => item.clave)).toEqual(["MARKETING"])
    expect(agruparPorEquipo([{ id: "a", team: "DESARROLLO" }]).map((item) => item.clave)).toEqual(["DESARROLLO"])
  })

  it("mueve un equipo y un proyecto solo dentro de su sección", () => {
    expect(moverEnOrden(ordenDeEquipos(), "MARKETING", -1)[0]).toBe("MARKETING")
    expect(reordenarDentro(["d", "m", "g"], "m", "d", (id) => (id === "d" ? "DESARROLLO" : "MARKETING"))).toBeNull()
    expect(reordenarDentro(["a", "b", "c"], "c", "a", () => "MARKETING")).toEqual(["c", "a", "b"])
  })

  it("solo crea la tabla de orden y no borra datos", () => {
    const sql = readFileSync("prisma/migrations/20261204210000_orden_equipo/migration.sql", "utf8")
    expect(sql).toContain('CREATE TABLE "OrdenEquipo"')
    expect(sql.toLowerCase()).not.toContain("drop ")
    expect(sql.toLowerCase()).not.toContain("delete from")
  })
})
