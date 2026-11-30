import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { asignarTareasPendientesDeCorreo } from "@/server/asignacion-pendiente"

const SUFIJO = ".pendiente@cifes.edu.co"

afterAll(async () => {
  await prisma.tarea.deleteMany({ where: { createdBy: { email: { endsWith: SUFIJO } } } })
  await prisma.proyecto.deleteMany({ where: { leader: { email: { endsWith: SUFIJO } } } })
  await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
  await prisma.area.deleteMany({ where: { name: { startsWith: "Pendiente " } } })
  await prisma.empresa.deleteMany({ where: { name: { startsWith: "Empresa pendiente" } } })
  await prisma.$disconnect()
})

describe("asignación pendiente", () => {
  it("al existir la cuenta asigna la tarea y la meta en la misma transacción", async () => {
    const area = await prisma.area.create({ data: { name: `Pendiente ${Date.now()}` } })
    const lider = await prisma.user.create({
      data: { name: "Líder Pendiente", email: `lider${SUFIJO}`, role: "SOLICITANTE", areaId: area.id },
    })
    const empresa = await prisma.empresa.create({ data: { name: `Empresa pendiente ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: {
        name: "Contenidos de prueba",
        description: "Área: Marketing",
        team: "MARKETING",
        empresaId: empresa.id,
        leaderId: lider.id,
        startsAt: new Date("2026-12-01"),
        targetAt: new Date("2026-12-31"),
      },
    })
    const correo = `valeria${SUFIJO}`
    const tarea = await prisma.tarea.create({
      data: {
        title: "Pieza de Valeria",
        projectId: proyecto.id,
        createdById: lider.id,
        responsablePendienteEmail: correo,
        responsablePendienteNombre: "Valeria",
      },
    })
    await prisma.metaContenido.create({ data: { proyectoId: proyecto.id, pendienteEmail: correo, videosPorDia: 2 } })
    const persona = await prisma.user.create({
      data: { name: "Valeria Ejemplo", email: correo, role: "SOLICITANTE", areaId: area.id },
    })
    const resultado = await prisma.$transaction((tx) => asignarTareasPendientesDeCorreo(tx, persona))
    expect(resultado).toEqual({ tareas: 1, metas: 1 })
    const guardada = await prisma.tarea.findUniqueOrThrow({ where: { id: tarea.id } })
    expect(guardada.assigneeId).toBe(persona.id)
    expect(guardada.responsablePendienteEmail).toBeNull()
    const meta = await prisma.metaContenido.findFirstOrThrow({ where: { proyectoId: proyecto.id, userId: persona.id } })
    expect(meta.pendienteEmail).toBeNull()
    expect(meta.videosPorDia).toBe(2)
  })
})
