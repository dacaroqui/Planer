import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { PermisoDenegado } from "@/lib/domain"
import { toActor } from "@/lib/actor"
import { editarFilaPlan, eliminarActividadPlan, obtenerTareaDetalle, restaurarActividadPlan } from "@/server/plan-trabajo"

const SUFIJO = ".urgencia@cifes.edu.co"

async function persona(nombre: string, rol: "LIDER" | "AGENTE") {
  const area = await prisma.area.create({ data: { name: `Urgencia ${nombre} ${Date.now()}` } })
  const user = await prisma.user.create({
    data: {
      name: nombre,
      email: `${nombre.toLowerCase().replaceAll(" ", ".")}${SUFIJO}`,
      role: "SOLICITANTE",
      areaId: area.id,
      areaRoles: { create: [{ team: "MARKETING", role: rol }] },
    },
    include: { areaRoles: true },
  })
  return { actor: toActor(user), id: user.id }
}

beforeEach(async () => {
  await prisma.tareaHistorial.deleteMany({ where: { tarea: { createdBy: { email: { endsWith: SUFIJO } } } } })
  await prisma.tarea.deleteMany({ where: { createdBy: { email: { endsWith: SUFIJO } } } })
  await prisma.proyecto.deleteMany({ where: { leader: { email: { endsWith: SUFIJO } } } })
  await prisma.areaRole.deleteMany({ where: { user: { email: { endsWith: SUFIJO } } } })
  await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
  await prisma.empresa.deleteMany({ where: { name: { startsWith: "Empresa urgencia" } } })
  await prisma.area.deleteMany({ where: { name: { startsWith: "Urgencia " } } })
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe("urgencia en la tarea", () => {
  it("la edita quien puede editar la tarea, queda en el historial y sobrevive al deshacer", async () => {
    const lider = await persona("Líder Urgencia", "LIDER")
    const agente = await persona("Agente Urgencia", "AGENTE")
    const companero = await persona("Compañero Urgencia", "AGENTE")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa urgencia ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: "Escuela de urgencias", team: "MARKETING", empresaId: empresa.id, leaderId: lider.id, startsAt: new Date("2026-12-01"), targetAt: new Date("2026-12-31") },
    })
    const tarea = await prisma.tarea.create({
      data: { title: "Publicar la pieza", projectId: proyecto.id, createdById: agente.id, assigneeId: agente.id, status: "PENDIENTE" },
    })
    await expect(editarFilaPlan(companero.actor, { id: tarea.id, urgencia: "URGENTE" })).rejects.toBeInstanceOf(PermisoDenegado)
    await editarFilaPlan(agente.actor, { id: tarea.id, urgencia: "URGENTE" })
    await editarFilaPlan(lider.actor, { id: tarea.id, urgencia: "SIGUIENTE" })
    const detalle = await obtenerTareaDetalle(agente.actor, tarea.id)
    expect(detalle?.urgencia).toBe("SIGUIENTE")
    expect(detalle?.historial.some((evento) => evento.campo === "urgencia" && evento.valorNuevo === "Siguiente")).toBe(true)
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: tarea.id } })).urgencia).toBe("SIGUIENTE")
    const borrada = await eliminarActividadPlan(lider.actor, { id: tarea.id, subtareas: "borrar" })
    expect(borrada.foto.urgencia).toBe("SIGUIENTE")
    await restaurarActividadPlan(lider.actor, borrada)
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: tarea.id } })).urgencia).toBe("SIGUIENTE")
    await editarFilaPlan(agente.actor, { id: tarea.id, urgencia: null })
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: tarea.id } })).urgencia).toBeNull()
    await expect(editarFilaPlan(agente.actor, { id: tarea.id, urgencia: "CRITICA" })).rejects.toThrow(/urgencia/)
  })
})
