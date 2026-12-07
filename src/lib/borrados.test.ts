import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { esAdministrador, ocultarBorrados, tareaVisible } from "@/lib/borrados"

describe("borrado suave", () => {
  it("solo el administrador elimina y lo borrado no se lista", () => {
    const admin = { active: true, isAdmin: true }
    const lider = { active: true, isAdmin: false }
    expect(esAdministrador(admin)).toBe(true)
    expect(esAdministrador(lider)).toBe(false)
    expect(esAdministrador({ active: false, isAdmin: true })).toBe(false)
    const vivos = ocultarBorrados([
      { id: "a", deletedAt: null },
      { id: "b", deletedAt: new Date("2026-12-04") },
    ])
    expect(vivos.map((item) => item.id)).toEqual(["a"])
    expect(tareaVisible({ proyectoBorrado: true })).toBe(false)
    expect(tareaVisible({ entregableBorrado: true })).toBe(false)
    expect(tareaVisible({})).toBe(true)
  })

  it("la migración solo agrega columnas", () => {
    const sql = readFileSync("prisma/migrations/20261204220000_borrado_suave/migration.sql", "utf8")
    expect(sql).toContain('ADD COLUMN "deletedAt"')
    expect(sql).toContain('ADD COLUMN "deletedById"')
    expect(sql.toLowerCase()).not.toContain("drop ")
    expect(sql.toLowerCase()).not.toContain("delete from")
  })
})
