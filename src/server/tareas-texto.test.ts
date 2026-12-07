import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { prisma } from "@/lib/prisma"
import { toActor } from "@/lib/actor"
import { MENSAJE_IA_NO_CONFIGURADA, reiniciarCupos } from "@/lib/tareas-texto"

vi.mock("@/server/ia-gateway", () => ({
  iaDisponible: vi.fn(() => true),
  generarPropuesta: vi.fn(),
}))

import { iaDisponible, generarPropuesta } from "@/server/ia-gateway"
import { crearTareasDesdeTexto, proponerTareasDesdeTexto } from "@/server/tareas-texto"

const SUFIJO = ".texto@cifes.edu.co"

async function admin(nombre: string) {
  const area = await prisma.area.create({ data: { name: `Texto ${nombre} ${Date.now()}` } })
  const user = await prisma.user.create({
    data: { name: nombre, email: `${nombre.toLowerCase()}${SUFIJO}`, role: "ADMINISTRADOR", areaId: area.id },
    include: { areaRoles: true },
  })
  return { actor: toActor(user), id: user.id, areaId: area.id }
}

beforeEach(async () => {
  reiniciarCupos()
  vi.mocked(iaDisponible).mockReturnValue(true)
  await prisma.tareaHistorial.deleteMany({ where: { tarea: { createdBy: { email: { endsWith: SUFIJO } } } } })
  await prisma.tareaObservacion.deleteMany({ where: { tarea: { createdBy: { email: { endsWith: SUFIJO } } } } })
  await prisma.tarea.deleteMany({ where: { createdBy: { email: { endsWith: SUFIJO } } } })
  await prisma.entregable.deleteMany({ where: { proyecto: { leader: { email: { endsWith: SUFIJO } } } } })
  await prisma.proyecto.deleteMany({ where: { leader: { email: { endsWith: SUFIJO } } } })
  await prisma.empresa.deleteMany({ where: { name: { startsWith: "Empresa texto" } } })
  await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
  await prisma.area.deleteMany({ where: { name: { startsWith: "Texto " } } })
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe("crear tareas desde texto", () => {
  it("no llama al modelo si no hay credenciales", async () => {
    vi.mocked(iaDisponible).mockReturnValue(false)
    const ana = await admin("Ana Texto")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa texto ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: "Escuela", empresaId: empresa.id, leaderId: ana.id, team: "MARKETING", startsAt: new Date("2026-11-01"), targetAt: new Date("2026-12-31") },
    })
    await expect(proponerTareasDesdeTexto(ana.actor, { proyectoId: proyecto.id, texto: "Quiero tres piezas de video para la escuela de color." })).rejects.toThrow(MENSAJE_IA_NO_CONFIGURADA)
    expect(generarPropuesta).not.toHaveBeenCalled()
  })

  it("crea las tareas confirmadas y deja el origen en el historial", async () => {
    const ana = await admin("Ana Texto")
    const valeria = await prisma.user.create({
      data: {
        name: "Valeria Texto",
        email: `valeria${SUFIJO}`,
        role: "SOLICITANTE",
        areaId: ana.areaId,
        areaRoles: { create: [{ team: "MARKETING", role: "AGENTE" }] },
      },
    })
    const fuera = await prisma.user.create({
      data: { name: "Pedro Texto", email: `pedro${SUFIJO}`, role: "SOLICITANTE", areaId: ana.areaId },
    })
    const empresa = await prisma.empresa.create({ data: { name: `Empresa texto ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: "Escuela", empresaId: empresa.id, leaderId: ana.id, team: "MARKETING", startsAt: new Date("2026-11-01T12:00:00Z"), targetAt: new Date("2026-12-31T12:00:00Z") },
    })
    vi.mocked(generarPropuesta).mockResolvedValue({
      entregables: [{ nombre: "Piezas de la semana" }],
      tareas: [{
        titulo: "Grabar la clase de color",
        descripcion: "Una toma corta.",
        entregable: "Piezas de la semana",
        responsable: "Valeria Texto",
        fechaInicio: "2026-11-02",
        fechaFin: "2026-11-06",
        kpiExitoNombre: "Reproducciones",
        kpiExitoMeta: "1000",
        kpiExitoUnidad: "vistas",
        kpiOperacionNombre: "Publicar a tiempo",
        kpiOperacionMeta: "3",
        kpiOperacionUnidad: "piezas",
      }, {
        titulo: "Revisar el guion",
        descripcion: "",
        entregable: "",
        responsable: fuera.name,
        fechaInicio: "2020-01-01",
        fechaFin: "2030-01-01",
        kpiExitoNombre: "",
        kpiExitoMeta: "",
        kpiExitoUnidad: "",
        kpiOperacionNombre: "",
        kpiOperacionMeta: "",
        kpiOperacionUnidad: "",
      }],
    })
    const propuesta = await proponerTareasDesdeTexto(ana.actor, { proyectoId: proyecto.id, texto: "Necesitamos la clase de color y el guion de la escuela." })
    expect(propuesta.tareas[0].responsableId).toBe(valeria.id)
    expect(propuesta.tareas[1].responsableId).toBe("")
    expect(propuesta.tareas[1].fechaInicio).toBe("2026-11-01")
    const ids = await crearTareasDesdeTexto(ana.actor, { proyectoId: proyecto.id, tareas: propuesta.tareas })
    expect(ids).toHaveLength(2)
    const creada = await prisma.tarea.findUnique({ where: { id: ids[0] }, include: { historial: true, entregable: true, observaciones: true } })
    expect(creada?.kpiNombre).toBe("Reproducciones")
    expect(creada?.kpiOperacion).toBe("Publicar a tiempo")
    expect(creada?.entregable?.nombre).toBe("Piezas de la semana")
    expect(creada?.observaciones[0]?.cuerpo).toBe("Una toma corta.")
    expect(creada?.historial.some((evento) => evento.campo === "origen" && evento.valorNuevo === "Creada desde texto")).toBe(true)
  })
})
