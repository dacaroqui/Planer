import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { toActor } from "@/lib/actor"
import { armarInformePersona } from "@/server/informe"

const SUFIJO = ".informe55@cifes.edu.co"

async function persona(nombre: string, email: string, rol: "LIDER" | "AGENTE" | "ADMIN") {
  const area = await prisma.area.create({ data: { name: `Informe ${nombre} ${Date.now()}` } })
  const user = await prisma.user.create({
    data: {
      name: nombre,
      email,
      role: rol === "ADMIN" ? "ADMINISTRADOR" : "SOLICITANTE",
      areaId: area.id,
      ...(rol === "ADMIN" ? {} : { areaRoles: { create: [{ team: rol === "LIDER" ? "MARKETING" : nombre.includes("Otto") ? "DESARROLLO" : "MARKETING", role: rol === "LIDER" ? "LIDER" : "AGENTE" }] } }),
    },
    include: { areaRoles: true },
  })
  return { actor: toActor(user), id: user.id }
}

describe("informe semanal por persona", () => {
  afterAll(async () => {
    await prisma.tareaHistorial.deleteMany({ where: { tarea: { createdBy: { email: { endsWith: SUFIJO } } } } })
    await prisma.contenidoPieza.deleteMany({ where: { tarea: { createdBy: { email: { endsWith: SUFIJO } } } } })
    await prisma.tarea.deleteMany({ where: { createdBy: { email: { endsWith: SUFIJO } } } })
    await prisma.proyecto.deleteMany({ where: { leader: { email: { endsWith: SUFIJO } } } })
    await prisma.kpi.deleteMany({ where: { objetivo: { dueno: { email: { endsWith: SUFIJO } } } } })
    await prisma.objetivo.deleteMany({ where: { dueno: { email: { endsWith: SUFIJO } } } })
    await prisma.empresa.deleteMany({ where: { name: { startsWith: "Empresa informe 55" } } })
    await prisma.areaRole.deleteMany({ where: { user: { email: { endsWith: SUFIJO } } } })
    await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
    await prisma.area.deleteMany({ where: { name: { startsWith: "Informe " } } })
    await prisma.$disconnect()
  })

  it("el líder ve a su equipo, el agente solo lo suyo y el otro equipo no se cuela", async () => {
    const lider = await persona("Lina Informe", `lina${SUFIJO}`, "LIDER")
    const agente = await persona("Ana Informe", `ana${SUFIJO}`, "AGENTE")
    const otto = await persona("Otto Informe", `otto${SUFIJO}`, "AGENTE")
    const admin = await persona("Admin Informe", `admin${SUFIJO}`, "ADMIN")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa informe 55 ${Date.now()}` } })
    const objetivo = await prisma.objetivo.create({
      data: {
        marca: "CIFES",
        titulo: "Más piezas de ejemplo",
        area: "MARKETING",
        duenoId: lider.id,
        periodoInicio: new Date("2026-12-01"),
        periodoFin: new Date("2026-12-31"),
        kpis: { create: [{ nombre: "Piezas publicadas", unidad: "piezas", actual: 2, meta: 5, estadoMeta: "APROBADA" }] },
      },
    })
    const campana = await prisma.proyecto.create({
      data: { name: "Campaña de ejemplo", team: "MARKETING", empresaId: empresa.id, leaderId: lider.id, objetivoId: objetivo.id, startsAt: new Date("2026-12-01"), targetAt: new Date("2026-12-31") },
    })
    const otro = await prisma.proyecto.create({
      data: { name: "Producto de ejemplo", team: "DESARROLLO", empresaId: empresa.id, leaderId: lider.id, startsAt: new Date("2026-12-01"), targetAt: new Date("2026-12-31") },
    })
    const entregable = await prisma.entregable.create({ data: { nombre: "Piezas de la semana", proyectoId: campana.id, orden: 0 } })
    await prisma.tarea.create({
      data: {
        title: "Publicar la pieza de ejemplo",
        projectId: campana.id,
        entregableId: entregable.id,
        createdById: agente.id,
        assigneeId: agente.id,
        status: "HECHA",
        completedAt: new Date("2026-12-08T15:00:00.000Z"),
        dueDate: new Date("2026-12-08T15:00:00.000Z"),
        urgencia: "URGENTE",
        contenido: { create: { codigo: `INF55-${Date.now()}`, frente: "ESCUELA_CIFES", tipo: "Video", canal: "Instagram", fechaEntrega: new Date("2026-12-08T15:00:00.000Z") } },
      },
    })
    await prisma.tarea.create({
      data: { title: "Guion pendiente", projectId: campana.id, createdById: agente.id, assigneeId: agente.id, status: "EN_CURSO", dueDate: new Date("2026-12-20T15:00:00.000Z") },
    })
    await prisma.tarea.create({
      data: { title: "Tarea de otro equipo", projectId: otro.id, createdById: otto.id, assigneeId: otto.id, status: "PENDIENTE", dueDate: new Date("2026-12-01T15:00:00.000Z") },
    })

    const propio = await armarInformePersona(agente.actor, { semana: "2026-W50", personaId: agente.id })
    expect(propio?.nombre).toBe("Ana Informe")
    expect(propio?.termino.map((item) => item.titulo)).toEqual(["Publicar la pieza de ejemplo"])
    expect(propio?.curso.map((item) => item.titulo)).toEqual(["Guion pendiente"])
    expect(propio?.objetivos[0]?.titulo).toBe("Más piezas de ejemplo")
    expect(propio?.objetivos[0]?.kpis[0]?.avance).toBe(40)
    expect(propio?.piezas).toHaveLength(1)
    expect(propio?.termino[0]?.sinUrgencia).toBe(false)
    expect(propio?.curso[0]?.sinKpi).toBe(true)
    expect(await armarInformePersona(agente.actor, { semana: "2026-W50", personaId: otto.id })).toBeNull()

    const delLider = await armarInformePersona(lider.actor, { semana: "2026-W50", personaId: agente.id })
    expect(delLider?.termino).toHaveLength(1)
    expect(await armarInformePersona(lider.actor, { semana: "2026-W50", personaId: otto.id })).toBeNull()

    const delAdmin = await armarInformePersona(admin.actor, { semana: "2026-W50", personaId: otto.id })
    expect(delAdmin?.vencido.map((item) => item.titulo)).toEqual(["Tarea de otro equipo"])
  })
})
