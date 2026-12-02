import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { toActor } from "@/lib/actor"
import { PermisoDenegado } from "@/lib/domain"
import { archivarPieza, crearPiezaContenido, despublicarPieza, moverPieza, publicarPieza, renombrarPieza, restaurarPieza } from "@/server/contenidos-edicion"
import { listarContenidos } from "@/server/plan-trabajo"
import { sembrarFechasEspeciales } from "@/server/fechas-especiales"

const SUFIJO = ".pieza@cifes.edu.co"

async function persona(nombre: string, admin = false) {
  const area = await prisma.area.create({ data: { name: `Pieza ${nombre} ${Date.now()}` } })
  const user = await prisma.user.create({
    data: {
      name: nombre,
      email: `${nombre.toLowerCase().replaceAll(" ", ".")}${SUFIJO}`,
      role: admin ? "ADMINISTRADOR" : "SOLICITANTE",
      areaId: area.id,
      ...(admin ? {} : { areaRoles: { create: [{ team: "MARKETING", role: "AGENTE" }] } }),
    },
    include: { areaRoles: true },
  })
  return { actor: toActor(user), id: user.id }
}

beforeEach(async () => {
  await prisma.tareaHistorial.deleteMany({ where: { tarea: { createdBy: { email: { endsWith: SUFIJO } } } } })
  await prisma.contenidoPieza.deleteMany({ where: { tarea: { createdBy: { email: { endsWith: SUFIJO } } } } })
  await prisma.tarea.deleteMany({ where: { createdBy: { email: { endsWith: SUFIJO } } } })
  await prisma.proyecto.deleteMany({ where: { leader: { email: { endsWith: SUFIJO } } } })
  await prisma.empresa.deleteMany({ where: { name: { startsWith: "Empresa pieza" } } })
  await prisma.areaRole.deleteMany({ where: { user: { email: { endsWith: SUFIJO } } } })
  await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
  await prisma.area.deleteMany({ where: { name: { startsWith: "Pieza " } } })
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe("edición del calendario", () => {
  it("crea, renombra, mueve y archiva con historial, y otro usuario no edita", async () => {
    const ana = await persona("Ana Pieza", true)
    const leo = await persona("Leo Pieza")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa pieza ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: {
        name: "Contenidos de prueba",
        empresaId: empresa.id,
        leaderId: ana.id,
        team: "MARKETING",
        startsAt: new Date("2026-12-01T12:00:00Z"),
        targetAt: new Date("2026-12-31T12:00:00Z"),
      },
    })
    const pieza = await crearPiezaContenido(ana.actor, { proyectoId: proyecto.id, titulo: "Clase de color", fecha: "2026-12-02", responsableId: ana.id })
    expect(pieza.fechaEntrega).toBe("2026-12-02")
    await renombrarPieza(ana.actor, { tareaId: pieza.tareaId, titulo: "Clase de color lista" })
    await moverPieza(ana.actor, { tareaId: pieza.tareaId, fecha: "2026-12-04" })
    await expect(renombrarPieza(leo.actor, { tareaId: pieza.tareaId, titulo: "No puede" })).rejects.toBeInstanceOf(PermisoDenegado)
    await archivarPieza(ana.actor, pieza.tareaId)
    const visibles = await listarContenidos(ana.actor)
    expect(visibles.some((fila) => fila.tareaId === pieza.tareaId)).toBe(false)
    await restaurarPieza(ana.actor, pieza.tareaId)
    const restauradas = await listarContenidos(ana.actor)
    expect(restauradas.find((fila) => fila.tareaId === pieza.tareaId)?.titulo).toBe("Clase de color lista")
    expect(restauradas.find((fila) => fila.tareaId === pieza.tareaId)?.fechaEntrega).toBe("2026-12-04")
    const historial = await prisma.tareaHistorial.findMany({ where: { tareaId: pieza.tareaId }, orderBy: { createdAt: "asc" } })
    expect(historial.map((evento) => evento.campo)).toEqual(["creacion", "titulo", "fechaEntrega", "eliminacion", "restauracion"])
    await prisma.tarea.update({ where: { id: pieza.tareaId }, data: { status: "HECHA" } })
    await expect(publicarPieza(ana.actor, { tareaId: pieza.tareaId, url: "https://www.instagram.com/p/ejemplo" })).resolves.toMatchObject({ red: "IG" })
    const publicada = await prisma.contenidoPieza.findUnique({ where: { tareaId: pieza.tareaId } })
    expect(publicada?.publicadoEn).toBeTruthy()
    await despublicarPieza(ana.actor, pieza.tareaId)
    const limpia = await prisma.contenidoPieza.findUnique({ where: { tareaId: pieza.tareaId } })
    expect(limpia?.publicadoEn).toBeNull()
    await expect(publicarPieza(leo.actor, { tareaId: pieza.tareaId, url: "https://www.instagram.com/p/otro" })).rejects.toBeInstanceOf(PermisoDenegado)
  })
})

describe("siembra de fechas", () => {
  it("se puede correr dos veces sin duplicar", async () => {
    const primera = await sembrarFechasEspeciales()
    const segunda = await sembrarFechasEspeciales()
    expect(segunda).toBe(primera)
    const reyes = await prisma.fechaEspecial.findFirst({ where: { nombre: "Día de los Reyes Magos", fecha: new Date("2026-01-12T12:00:00.000Z") } })
    expect(reyes?.tipo).toBe("FESTIVO")
    const total = await prisma.fechaEspecial.count({ where: { nombre: "San Valentín" } })
    expect(total).toBe(1)
  })
})
