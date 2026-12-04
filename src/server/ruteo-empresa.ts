import type { PrismaClient } from "@prisma/client"
import { DomainError, PermisoDenegado, type Actor } from "@/lib/domain"
import { puedeAdministrar } from "@/lib/permissions"
import { prisma } from "@/lib/prisma"

export async function asegurarEscuela(client: PrismaClient = prisma) {
  await client.empresa.upsert({
    where: { name: "Escuela" },
    update: { active: true },
    create: { name: "Escuela" },
  })
  const edwin = await client.user.findUnique({ where: { email: "edwinlizcano@cifes.edu.co" }, select: { id: true } })
  if (!edwin) return
  const escuela = await client.empresa.findUnique({ where: { name: "Escuela" }, select: { id: true } })
  if (!escuela) return
  const ya = await client.ruteoEmpresa.findFirst({ where: { empresaId: escuela.id, userId: edwin.id }, select: { id: true } })
  if (ya) return
  const tope = await client.ruteoEmpresa.aggregate({ where: { empresaId: escuela.id }, _max: { orden: true } })
  await client.ruteoEmpresa.create({
    data: { empresaId: escuela.id, userId: edwin.id, orden: (tope._max.orden ?? -1) + 1 },
  })
}

export async function destinatariosDeEmpresa(empresaId: string) {
  return prisma.ruteoEmpresa.findMany({
    where: { empresaId, user: { active: true, deactivatedAt: null } },
    orderBy: { orden: "asc" },
    select: { userId: true, orden: true, user: { select: { id: true, name: true } } },
  })
}

export async function avisosDeRuteo() {
  const filas = await prisma.ruteoEmpresa.findMany({
    where: { user: { active: true, deactivatedAt: null } },
    orderBy: [{ empresaId: "asc" }, { orden: "asc" }],
    select: { empresaId: true, user: { select: { name: true } } },
  })
  const mapa = new Map<string, string[]>()
  for (const fila of filas) {
    const lista = mapa.get(fila.empresaId) ?? []
    lista.push(fila.user.name)
    mapa.set(fila.empresaId, lista)
  }
  return [...mapa.entries()].map(([empresaId, nombres]) => ({ empresaId, nombres }))
}

export async function listarRuteoAdmin() {
  const [empresas, personas, filas] = await Promise.all([
    prisma.empresa.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.user.findMany({
      where: { active: true, deactivatedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
    prisma.ruteoEmpresa.findMany({ orderBy: [{ empresaId: "asc" }, { orden: "asc" }], select: { empresaId: true, userId: true } }),
  ])
  const inicial = new Map<string, string[]>()
  for (const fila of filas) {
    const lista = inicial.get(fila.empresaId) ?? []
    lista.push(fila.userId)
    inicial.set(fila.empresaId, lista)
  }
  return {
    empresas,
    personas,
    inicial: [...inicial.entries()].map(([empresaId, userIds]) => ({ empresaId, userIds })),
  }
}

export async function guardarRuteoEmpresa(actor: Actor, input: { empresaId: string; userIds: string[] }) {
  if (!puedeAdministrar(actor)) throw new PermisoDenegado("Solo un administrador configura el ruteo.")
  const empresa = await prisma.empresa.findFirst({ where: { id: input.empresaId, active: true } })
  if (!empresa) throw new DomainError("Elija una empresa activa.")
  const ids = [...new Set(input.userIds.map((id) => id.trim()).filter(Boolean))]
  if (ids.length > 0) {
    const activos = await prisma.user.findMany({ where: { id: { in: ids }, active: true, deactivatedAt: null }, select: { id: true } })
    if (activos.length !== ids.length) throw new DomainError("Hay una persona que no está activa.")
  }
  await prisma.$transaction([
    prisma.ruteoEmpresa.deleteMany({ where: { empresaId: empresa.id } }),
    ...ids.map((userId, orden) => prisma.ruteoEmpresa.create({ data: { empresaId: empresa.id, userId, orden } })),
  ])
}
