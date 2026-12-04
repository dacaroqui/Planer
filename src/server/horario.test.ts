import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { PermisoDenegado } from "@/lib/domain"
import { toActor } from "@/lib/actor"
import { guardarHorario } from "@/server/horario"

const SUFIJO = ".horario@cifes.edu.co"

async function persona(nombre: string, admin = false) {
  const area = await prisma.area.create({ data: { name: `Horario ${nombre} ${Date.now()}` } })
  const user = await prisma.user.create({
    data: { name: nombre, email: `${nombre.toLowerCase()}${SUFIJO}`, role: admin ? "ADMINISTRADOR" : "SOLICITANTE", areaId: area.id },
    include: { areaRoles: true },
  })
  return { actor: toActor(user), id: user.id }
}

beforeEach(async () => {
  await prisma.horarioDia.deleteMany({ where: { user: { email: { endsWith: SUFIJO } } } })
  await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
  await prisma.area.deleteMany({ where: { name: { startsWith: "Horario " } } })
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe("horario de trabajo", () => {
  it("deja que cada quien edite el suyo y el administrador el de cualquiera", async () => {
    const ana = await persona("ana", true)
    const leo = await persona("leo")
    const dias = [
      { dia: 1, trabaja: true, inicio: "08:00", fin: "17:00", notas: "" },
      { dia: 2, trabaja: true, inicio: "08:00", fin: "17:00", notas: "" },
      { dia: 3, trabaja: true, inicio: "08:00", fin: "17:00", notas: "" },
      { dia: 4, trabaja: true, inicio: "08:00", fin: "17:00", notas: "" },
      { dia: 5, trabaja: true, inicio: "08:00", fin: "13:00", notas: "medio tiempo" },
      { dia: 6, trabaja: false, inicio: "08:00", fin: "17:00", notas: "" },
      { dia: 7, trabaja: false, inicio: "08:00", fin: "17:00", notas: "" },
    ]
    await guardarHorario(leo.actor, { userId: leo.id, dias })
    expect(await prisma.horarioDia.count({ where: { userId: leo.id, trabaja: true } })).toBe(5)
    await expect(guardarHorario(leo.actor, { userId: ana.id, dias })).rejects.toBeInstanceOf(PermisoDenegado)
    await guardarHorario(ana.actor, { userId: leo.id, dias: dias.map((dia) => dia.dia === 1 ? { ...dia, notas: "remoto" } : dia) })
    const lunes = await prisma.horarioDia.findUnique({ where: { userId_dia: { userId: leo.id, dia: 1 } } })
    expect(lunes?.notas).toBe("remoto")
  })
})
