import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { toActor } from "@/lib/actor"
import { marcaDeNombre } from "@/lib/domain"
import { textoLlegada } from "@/lib/ruteo-empresa"
import { radicar } from "@/server/requests"
import { guardarRuteoEmpresa } from "@/server/ruteo-empresa"

const SUFIJO = ".ruteo@cifes.edu.co"

describe("aviso de llegada", () => {
  it("nombra a las personas configuradas y, si no hay, al líder", () => {
    expect(textoLlegada(["Edwin Lizcano", "Johanna Ejemplo"], "Producto", ["Helena"])).toBe("Llegará a Edwin Lizcano, Johanna Ejemplo para asignar.")
    expect(textoLlegada([], "Producto", ["Helena Ejemplo"])).toBe("Llegará al líder de Producto para asignar: Helena Ejemplo.")
    expect(marcaDeNombre("Escuela")).toBe("ESCUELA")
    expect(marcaDeNombre("CIFES")).toBe("CIFES")
    expect(marcaDeNombre("Luvania")).toBe("LUVANIA")
    expect(marcaDeNombre("Ambas/Transversal")).toBe("AMBAS")
  })
})

describe("ruteo al radicar", () => {
  afterAll(async () => {
    await prisma.$disconnect()
  })

  it("Escuela con dos personas asigna a ambas, sin configuración sigue al líder y las demás empresas no cambian", async () => {
    const marca = Date.now()
    const area = await prisma.area.create({ data: { name: `Ruteo ${marca}` } })
    const tipo = await prisma.requestType.create({ data: { team: "DESARROLLO", name: `Ruteo ${marca}`, description: "Tipo de prueba", extra: "" } })
    const solicitante = await prisma.user.create({
      data: { name: "Ana Ruteo", email: `ana${SUFIJO}`, areaId: area.id, role: "SOLICITANTE" },
      include: { areaRoles: true },
    })
    const primero = await prisma.user.create({
      data: { name: "Edwin Ejemplo", email: `edwin${SUFIJO}`, areaId: area.id, areaRoles: { create: { team: "DESARROLLO", role: "AGENTE" } } },
    })
    const segundo = await prisma.user.create({
      data: { name: "Camila Ejemplo", email: `camila${SUFIJO}`, areaId: area.id, areaRoles: { create: { team: "DESARROLLO", role: "AGENTE" } } },
    })
    const lider = await prisma.user.create({
      data: { name: "Helena Ruteo", email: `helena${SUFIJO}`, areaId: area.id, areaRoles: { create: { team: "DESARROLLO", role: "LIDER" } } },
    })
    const admin = await prisma.user.create({
      data: { name: "Admin Ruteo", email: `admin${SUFIJO}`, role: "ADMINISTRADOR", areaId: area.id },
      include: { areaRoles: true },
    })
    const escuela = await prisma.empresa.upsert({ where: { name: "Escuela" }, update: { active: true }, create: { name: "Escuela" } })
    const cifes = await prisma.empresa.upsert({ where: { name: "CIFES" }, update: { active: true }, create: { name: "CIFES" } })
    const previo = await prisma.ruteoEmpresa.findMany({ where: { empresaId: escuela.id } })
    const base = {
      description: "Caso de prueba del ruteo, sin datos de personas reales.",
      team: "DESARROLLO" as const,
      typeId: tipo.id,
      priority: "MEDIA",
      declares: true,
    }
    try {
      await prisma.ruteoEmpresa.deleteMany({ where: { empresaId: escuela.id } })
      const sinConfig = await radicar(toActor(solicitante), { ...base, title: `Escuela sin ruta ${marca}`, brand: "ESCUELA", empresaId: escuela.id })
      expect(sinConfig.assigneeId).toBeNull()
      expect(await prisma.tarea.count({ where: { requestId: sinConfig.id } })).toBe(0)
      expect(await prisma.notification.findFirst({ where: { requestId: sinConfig.id, userId: lider.id } })).toBeTruthy()

      await guardarRuteoEmpresa(toActor(admin), { empresaId: escuela.id, userIds: [primero.id, segundo.id] })
      const conRuta = await radicar(toActor(solicitante), { ...base, title: `Escuela con ruta ${marca}`, brand: "ESCUELA", empresaId: escuela.id })
      expect(conRuta.assigneeId).toBe(primero.id)
      const tarea = await prisma.tarea.findFirstOrThrow({ where: { requestId: conRuta.id }, include: { asignados: { orderBy: { orden: "asc" } } } })
      expect(tarea.assigneeId).toBe(primero.id)
      expect(tarea.asignados.map((item) => item.userId)).toEqual([primero.id, segundo.id])
      expect(await prisma.notification.findFirst({ where: { requestId: conRuta.id, userId: primero.id } })).toBeTruthy()
      expect(await prisma.notification.findFirst({ where: { requestId: conRuta.id, userId: segundo.id } })).toBeTruthy()

      const otra = await radicar(toActor(solicitante), { ...base, title: `CIFES sin ruta ${marca}`, brand: "CIFES", empresaId: cifes.id })
      expect(otra.assigneeId).toBeNull()
      expect(await prisma.tarea.count({ where: { requestId: otra.id } })).toBe(0)
      expect(await prisma.notification.findFirst({ where: { requestId: otra.id, userId: lider.id } })).toBeTruthy()
    } finally {
      await prisma.notification.deleteMany({ where: { request: { requesterId: solicitante.id } } })
      await prisma.tareaAsignacion.deleteMany({ where: { tarea: { request: { requesterId: solicitante.id } } } })
      await prisma.tarea.deleteMany({ where: { request: { requesterId: solicitante.id } } })
      await prisma.activity.deleteMany({ where: { request: { requesterId: solicitante.id } } })
      await prisma.request.deleteMany({ where: { requesterId: solicitante.id } })
      await prisma.ruteoEmpresa.deleteMany({ where: { empresaId: escuela.id } })
      if (previo.length > 0) {
        await prisma.ruteoEmpresa.createMany({ data: previo.map((fila) => ({ empresaId: fila.empresaId, userId: fila.userId, orden: fila.orden })) })
      }
      await prisma.areaRole.deleteMany({ where: { user: { email: { endsWith: SUFIJO } } } })
      await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
      await prisma.requestType.deleteMany({ where: { id: tipo.id } })
      await prisma.area.deleteMany({ where: { id: area.id } })
    }
  })
})
