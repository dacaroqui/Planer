import { afterAll, describe, expect, it } from "vitest"
import { prisma, prismaBase } from "@/lib/prisma"
import { toActor } from "@/lib/actor"
import { PermisoDenegado } from "@/lib/domain"
import { eliminarEnPapelera, purgarDePapelera, restaurarDePapelera } from "@/server/papelera"
import { listarEntregables, listarPlan } from "@/server/plan-trabajo"

const SUFIJO = ".papelera@cifes.edu.co"

async function persona(rol: "ADMIN" | "LIDER") {
  const area = await prisma.area.create({ data: { name: `Papelera ${rol} ${Date.now()}` } })
  const user = await prisma.user.create({
    data: {
      name: `Papelera ${rol}`,
      email: `${rol.toLowerCase()}.${Date.now()}${SUFIJO}`,
      role: rol === "ADMIN" ? "ADMINISTRADOR" : "SOLICITANTE",
      areaId: area.id,
      ...(rol === "LIDER" ? { areaRoles: { create: { team: "DESARROLLO", role: "LIDER" } } } : {}),
    },
    include: { areaRoles: true },
  })
  return { actor: toActor(user), id: user.id }
}

afterAll(async () => {
  await prismaBase.tarea.deleteMany({ where: { createdBy: { email: { endsWith: SUFIJO } } } })
  await prismaBase.entregable.deleteMany({ where: { proyecto: { leader: { email: { endsWith: SUFIJO } } } } })
  await prismaBase.proyecto.deleteMany({ where: { leader: { email: { endsWith: SUFIJO } } } })
  await prisma.areaRole.deleteMany({ where: { user: { email: { endsWith: SUFIJO } } } })
  await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
  await prisma.empresa.deleteMany({ where: { name: { startsWith: "Empresa papelera" } } })
  await prisma.area.deleteMany({ where: { name: { startsWith: "Papelera " } } })
  await prisma.$disconnect()
})

describe("papelera", () => {
  it("oculta el proyecto y el entregable, y rechaza a quien no es administrador", async () => {
    const admin = await persona("ADMIN")
    const lider = await persona("LIDER")
    const marca = Date.now()
    const empresa = await prisma.empresa.create({ data: { name: `Empresa papelera ${marca}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: `Aula papelera ${marca}`, empresaId: empresa.id, leaderId: admin.id, team: "DESARROLLO", startsAt: new Date("2026-11-01"), targetAt: new Date("2026-12-31") },
    })
    const entregable = await prisma.entregable.create({ data: { proyectoId: proyecto.id, nombre: `Módulo ${marca}` } })
    await prisma.tarea.create({ data: { title: `Grabar ${marca}`, projectId: proyecto.id, entregableId: entregable.id, createdById: admin.id, status: "PENDIENTE" } })

    await expect(eliminarEnPapelera(lider.actor, "proyecto", proyecto.id)).rejects.toBeInstanceOf(PermisoDenegado)
    await expect(eliminarEnPapelera(lider.actor, "proyecto", proyecto.id)).rejects.toMatchObject({ status: 403 })
    await expect(purgarDePapelera(lider.actor, "proyecto", proyecto.id, proyecto.name)).rejects.toMatchObject({ status: 403 })

    await eliminarEnPapelera(admin.actor, "entregable", entregable.id)
    expect(await prisma.entregable.findUnique({ where: { id: entregable.id } })).toBeNull()
    expect((await listarPlan(admin.actor)).map((fila) => fila.actividad)).not.toContain(`Grabar ${marca}`)
    await restaurarDePapelera(admin.actor, "entregable", entregable.id)
    expect((await listarEntregables(admin.actor)).map((item) => item.id)).toContain(entregable.id)

    await eliminarEnPapelera(admin.actor, "proyecto", proyecto.id)
    expect(await prisma.proyecto.findUnique({ where: { id: proyecto.id } })).toBeNull()
    expect((await listarPlan(admin.actor)).some((fila) => fila.proyectoId === proyecto.id)).toBe(false)
    await restaurarDePapelera(admin.actor, "proyecto", proyecto.id)
    expect(await prisma.proyecto.findUnique({ where: { id: proyecto.id } })).toMatchObject({ name: proyecto.name })

    await eliminarEnPapelera(admin.actor, "proyecto", proyecto.id)
    await expect(purgarDePapelera(admin.actor, "proyecto", proyecto.id, "otro nombre")).rejects.toThrow(/nombre exacto/)
    await purgarDePapelera(admin.actor, "proyecto", proyecto.id, proyecto.name)
    expect(await prismaBase.proyecto.findUnique({ where: { id: proyecto.id } })).toBeNull()
  })
})
