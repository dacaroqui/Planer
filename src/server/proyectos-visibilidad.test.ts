import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { PermisoDenegado } from "@/lib/domain"
import { toActor } from "@/lib/actor"
import { detalleProyecto, listarProyectos } from "@/server/proyectos"
import { listarPlan, obtenerTareaDetalle } from "@/server/plan-trabajo"

const SUFIJO = ".verproyecto@cifes.edu.co"

async function persona(nombre: string, rol: "LIDER" | "AGENTE" | "ADMIN" | "NINGUNO", team?: "MARKETING" | "DESARROLLO") {
  const area = await prisma.area.create({ data: { name: `VerProyecto ${nombre} ${Date.now()}` } })
  const user = await prisma.user.create({
    data: {
      name: nombre,
      email: `${nombre.toLowerCase().replaceAll(" ", ".")}${SUFIJO}`,
      role: rol === "ADMIN" ? "ADMINISTRADOR" : "SOLICITANTE",
      areaId: area.id,
      ...(rol === "AGENTE" || rol === "LIDER" ? { areaRoles: { create: [{ team: team ?? "DESARROLLO", role: rol }] } } : {}),
    },
    include: { areaRoles: true },
  })
  return { actor: toActor(user), id: user.id }
}

beforeEach(async () => {
  await prisma.tarea.deleteMany({ where: { OR: [{ createdBy: { email: { endsWith: SUFIJO } } }, { project: { leader: { email: { endsWith: SUFIJO } } } }] } })
  await prisma.request.deleteMany({ where: { requester: { email: { endsWith: SUFIJO } } } })
  await prisma.proyecto.deleteMany({ where: { leader: { email: { endsWith: SUFIJO } } } })
  await prisma.requestType.deleteMany({ where: { name: { startsWith: "VerProyecto " } } })
  await prisma.areaRole.deleteMany({ where: { user: { email: { endsWith: SUFIJO } } } })
  await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
  await prisma.empresa.deleteMany({ where: { name: { startsWith: "Empresa ver proyecto" } } })
  await prisma.area.deleteMany({ where: { name: { startsWith: "VerProyecto " } } })
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe("visibilidad de proyectos sin requerimientos", () => {
  it("un agente de Producto ve los proyectos de su equipo y no los de Marketing", async () => {
    const producto = await persona("Agente Producto", "AGENTE", "DESARROLLO")
    const marketing = await persona("Agente Marketing", "AGENTE", "MARKETING")
    const liderProducto = await persona("Lider Producto", "LIDER", "DESARROLLO")
    const suelto = await persona("Sin Equipo", "NINGUNO")
    const admin = await persona("Admin Proyectos", "ADMIN")
    const marca = Date.now()
    const empresa = await prisma.empresa.create({ data: { name: `Empresa ver proyecto ${marca}` } })
    const fechas = { empresaId: empresa.id, leaderId: liderProducto.id, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-12-31") }
    const nombreProducto = `Aula de Producto ${marca}`
    const nombreMarketing = `Campaña de Marketing ${marca}`
    const nombreAsignado = `Pauta asignada ${marca}`
    const nombreCaso = `Pieza con caso ${marca}`
    const deProducto = await prisma.proyecto.create({ data: { ...fechas, name: nombreProducto, team: "DESARROLLO" } })
    const deMarketing = await prisma.proyecto.create({ data: { ...fechas, name: nombreMarketing, team: "MARKETING" } })
    const asignado = await prisma.proyecto.create({ data: { ...fechas, name: nombreAsignado, team: "MARKETING" } })
    const porRequerimiento = await prisma.proyecto.create({ data: { ...fechas, name: nombreCaso, team: null } })
    const tareaProducto = await prisma.tarea.create({ data: { title: "Grabar el módulo", projectId: deProducto.id, createdById: liderProducto.id, status: "PENDIENTE" } })
    await prisma.tarea.create({ data: { title: "Armar la campaña", projectId: deMarketing.id, createdById: liderProducto.id, status: "PENDIENTE" } })
    const tareaAsignada = await prisma.tarea.create({ data: { title: "Revisar la pauta", projectId: asignado.id, createdById: liderProducto.id, assigneeId: producto.id, status: "PENDIENTE" } })

    const nombres = async (actor: typeof producto.actor) => (await listarProyectos(actor)).map((item) => item.name)
    expect(await nombres(producto.actor)).toEqual(expect.arrayContaining([nombreProducto, nombreAsignado]))
    expect(await nombres(producto.actor)).not.toContain(nombreMarketing)
    expect(await nombres(producto.actor)).not.toContain(nombreCaso)
    expect(await nombres(marketing.actor)).toEqual(expect.arrayContaining([nombreMarketing, nombreAsignado]))
    expect(await nombres(marketing.actor)).not.toContain(nombreProducto)
    expect(await nombres(suelto.actor)).toEqual([])
    expect(await nombres(admin.actor)).toEqual(expect.arrayContaining([nombreProducto, nombreMarketing, nombreAsignado, nombreCaso]))
    expect(await nombres(liderProducto.actor)).toContain(nombreProducto)
    expect(await nombres(liderProducto.actor)).not.toContain(nombreMarketing)

    const detalle = await detalleProyecto(producto.actor, deProducto.id)
    expect(detalle?.name).toBe(nombreProducto)
    expect(detalle?.tasks.map((item) => item.id)).toContain(tareaProducto.id)
    expect(await detalleProyecto(producto.actor, deMarketing.id)).toBeNull()
    expect(await detalleProyecto(marketing.actor, deProducto.id)).toBeNull()
    const abierta = await obtenerTareaDetalle(producto.actor, tareaProducto.id)
    expect(abierta?.titulo).toBe("Grabar el módulo")
    expect(abierta?.puedeEditar).toBe(false)
    const fila = (await listarPlan(producto.actor)).find((item) => item.id === tareaProducto.id)
    expect(fila?.puedeEditar).toBe(false)
    await expect(obtenerTareaDetalle(marketing.actor, tareaProducto.id)).rejects.toBeInstanceOf(PermisoDenegado)
    expect((await obtenerTareaDetalle(producto.actor, tareaAsignada.id))?.proyecto).toBe(nombreAsignado)

    const tipo = await prisma.requestType.findFirst({ where: { team: "DESARROLLO" } })
      ?? await prisma.requestType.create({ data: { team: "DESARROLLO", name: `VerProyecto ${Date.now()}`, description: "Tipo de prueba" } })
    await prisma.request.create({
      data: {
        code: `DES-VER-${Date.now()}`,
        title: "Caso de Producto en otro proyecto",
        description: "Mantiene la regla anterior: un requerimiento del equipo abre el proyecto.",
        brand: "CIFES",
        empresaId: empresa.id,
        projectId: porRequerimiento.id,
        priority: "MEDIA",
        prioritySuggested: "MEDIA",
        team: "DESARROLLO",
        status: "NUEVO",
        typeId: tipo.id,
        areaId: producto.actor.areaId,
        requesterId: suelto.id,
        slaStartedAt: new Date(),
        slaTargetMinutes: 60,
      },
    })
    expect(await nombres(producto.actor)).toContain(nombreCaso)
    expect(await nombres(marketing.actor)).not.toContain(nombreCaso)
    expect((await detalleProyecto(producto.actor, porRequerimiento.id))?.name).toBe(nombreCaso)
  })
})
