import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { toActor } from "@/lib/actor"
import { PermisoDenegado } from "@/lib/domain"
import { listarOrdenEquipos, reordenarEquipos } from "@/server/plan-trabajo"

const SUFIJO = ".ordenequipo@cifes.edu.co"

async function persona(rol: "ADMIN" | "AGENTE") {
  const area = await prisma.area.create({ data: { name: `OrdenEquipo ${rol} ${Date.now()}` } })
  const user = await prisma.user.create({
    data: {
      name: `Orden ${rol}`,
      email: `${rol.toLowerCase()}.${Date.now()}${SUFIJO}`,
      role: rol === "ADMIN" ? "ADMINISTRADOR" : "SOLICITANTE",
      areaId: area.id,
      ...(rol === "AGENTE" ? { areaRoles: { create: { team: "DESARROLLO", role: "AGENTE" } } } : {}),
    },
    include: { areaRoles: true },
  })
  return toActor(user)
}

afterAll(async () => {
  await prisma.ordenEquipo.deleteMany()
  await prisma.areaRole.deleteMany({ where: { user: { email: { endsWith: SUFIJO } } } })
  await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
  await prisma.area.deleteMany({ where: { name: { startsWith: "OrdenEquipo " } } })
  await prisma.$disconnect()
})

describe("orden de las secciones", () => {
  it("un líder o administrador guarda el orden y un agente no", async () => {
    const admin = await persona("ADMIN")
    const agente = await persona("AGENTE")
    await expect(reordenarEquipos(agente, ["MARKETING", "DESARROLLO"])).rejects.toBeInstanceOf(PermisoDenegado)
    const orden = await reordenarEquipos(admin, ["GROWTH", "DESARROLLO", "MARKETING"])
    expect(orden[0]).toBe("GROWTH")
    expect(orden).toContain("ADMINISTRACION")
    expect(await listarOrdenEquipos()).toEqual(orden)
  })
})
