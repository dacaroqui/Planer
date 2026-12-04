import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { toActor } from "@/lib/actor"
import { MENSAJE_SIN_ALMACEN } from "@/lib/mensajes-almacen"
import { crearEnlaceProyecto, guardarArchivoProyecto, guardarNotasProyecto } from "@/server/documentacion"

const SUFIJO = ".docs@cifes.edu.co"

async function lider() {
  const area = await prisma.area.create({ data: { name: `Docs ${Date.now()}` } })
  const user = await prisma.user.create({
    data: { name: "Líder Docs", email: `lider${Date.now()}${SUFIJO}`, role: "SOLICITANTE", areaId: area.id, areaRoles: { create: [{ team: "MARKETING", role: "LIDER" }] } },
    include: { areaRoles: true },
  })
  const empresa = await prisma.empresa.create({ data: { name: `Empresa docs ${Date.now()}` } })
  const proyecto = await prisma.proyecto.create({
    data: { name: "Proyecto docs", description: "Área: Marketing", team: "MARKETING", empresaId: empresa.id, leaderId: user.id, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-12-31") },
  })
  return { actor: toActor(user), proyectoId: proyecto.id }
}

afterAll(async () => {
  await prisma.proyecto.deleteMany({ where: { leader: { email: { endsWith: SUFIJO } } } })
  await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
  await prisma.$disconnect()
})

describe("documentación del proyecto", () => {
  it("guarda notas y un enlace y lo anota en el historial", async () => {
    const { actor, proyectoId } = await lider()
    await guardarNotasProyecto(actor, { proyectoId, notas: "# Guion\n\n**Marca**" })
    const enlace = await crearEnlaceProyecto(actor, { proyectoId, url: "https://www.figma.com/file/abc", titulo: "Tablero" })
    expect(enlace.titulo).toBe("Tablero")
    const historial = await prisma.proyectoHistorial.findMany({ where: { proyectoId }, orderBy: { createdAt: "asc" } })
    expect(historial.map((item) => item.campo)).toEqual(["notas", "enlace"])
    expect(historial[1]?.valorNuevo).toContain("Tablero")
  })

  it("en Vercel sin almacén no crea la carpeta al subir", async () => {
    const { actor, proyectoId } = await lider()
    const previo = process.env.VERCEL
    process.env.VERCEL = "1"
    try {
      await expect(guardarArchivoProyecto(actor, { proyectoId, nombre: "nota.txt", mime: "text/plain", bytes: Buffer.from("hola") })).rejects.toThrow(MENSAJE_SIN_ALMACEN)
      expect(await prisma.proyectoAdjunto.count({ where: { proyectoId } })).toBe(0)
    } finally {
      if (previo === undefined) delete process.env.VERCEL
      else process.env.VERCEL = previo
    }
  })
})
