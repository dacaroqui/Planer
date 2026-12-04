import { DomainError, PermisoDenegado, type Actor } from "@/lib/domain"
import { esAdmin } from "@/lib/permissions"
import { prisma, prismaBase } from "@/lib/prisma"

export type TipoPapelera = "proyecto" | "entregable"

function exigirAdmin(actor: Actor) {
  if (!esAdmin(actor)) throw new PermisoDenegado("Solo un administrador puede eliminar proyectos y entregables.")
}

export async function prepararBorrado(actor: Actor, tipo: TipoPapelera, id: string) {
  exigirAdmin(actor)
  if (tipo === "proyecto") {
    const proyecto = await prisma.proyecto.findUnique({
      where: { id },
      include: { _count: { select: { tasks: true, entregables: true } } },
    })
    if (!proyecto) throw new DomainError("El proyecto no existe.")
    return { nombre: proyecto.name, tareas: proyecto._count.tasks, entregables: proyecto._count.entregables }
  }
  const entregable = await prisma.entregable.findUnique({
    where: { id },
    include: { _count: { select: { tareas: true } } },
  })
  if (!entregable) throw new DomainError("El entregable no existe.")
  return { nombre: entregable.nombre, tareas: entregable._count.tareas, entregables: 0 }
}

export async function eliminarEnPapelera(actor: Actor, tipo: TipoPapelera, id: string) {
  exigirAdmin(actor)
  const ahora = new Date()
  if (tipo === "proyecto") {
    const proyecto = await prisma.proyecto.findUnique({ where: { id }, select: { id: true, name: true } })
    if (!proyecto) throw new DomainError("El proyecto no existe.")
    await prisma.proyecto.update({ where: { id }, data: { deletedAt: ahora, deletedById: actor.id } })
    return { mensaje: "Proyecto eliminado", nombre: proyecto.name }
  }
  const entregable = await prisma.entregable.findUnique({ where: { id }, select: { id: true, nombre: true } })
  if (!entregable) throw new DomainError("El entregable no existe.")
  await prisma.entregable.update({ where: { id }, data: { deletedAt: ahora, deletedById: actor.id } })
  return { mensaje: "Entregable eliminado", nombre: entregable.nombre }
}

export async function restaurarDePapelera(actor: Actor, tipo: TipoPapelera, id: string) {
  exigirAdmin(actor)
  if (tipo === "proyecto") {
    const proyecto = await prismaBase.proyecto.findUnique({ where: { id }, select: { id: true, deletedAt: true } })
    if (!proyecto?.deletedAt) throw new DomainError("El proyecto no está en la papelera.")
    await prismaBase.proyecto.update({ where: { id }, data: { deletedAt: null, deletedById: null } })
    return
  }
  const entregable = await prismaBase.entregable.findUnique({ where: { id }, select: { id: true, deletedAt: true } })
  if (!entregable?.deletedAt) throw new DomainError("El entregable no está en la papelera.")
  await prismaBase.entregable.update({ where: { id }, data: { deletedAt: null, deletedById: null } })
}

export async function purgarDePapelera(actor: Actor, tipo: TipoPapelera, id: string, nombre: string) {
  exigirAdmin(actor)
  const escrito = nombre.trim()
  if (tipo === "proyecto") {
    const proyecto = await prismaBase.proyecto.findUnique({ where: { id }, select: { id: true, name: true, deletedAt: true } })
    if (!proyecto?.deletedAt) throw new DomainError("El proyecto no está en la papelera.")
    if (escrito !== proyecto.name) throw new DomainError("Escriba el nombre exacto para eliminar definitivamente.")
    await prismaBase.proyecto.delete({ where: { id } })
    return
  }
  const entregable = await prismaBase.entregable.findUnique({ where: { id }, select: { id: true, nombre: true, deletedAt: true } })
  if (!entregable?.deletedAt) throw new DomainError("El entregable no está en la papelera.")
  if (escrito !== entregable.nombre) throw new DomainError("Escriba el nombre exacto para eliminar definitivamente.")
  await prismaBase.entregable.delete({ where: { id } })
}

export async function listarPapelera(actor: Actor) {
  exigirAdmin(actor)
  const [proyectos, entregables] = await Promise.all([
    prismaBase.proyecto.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
      select: { id: true, name: true, deletedAt: true, deletedBy: { select: { name: true } } },
    }),
    prismaBase.entregable.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
      select: { id: true, nombre: true, deletedAt: true, deletedBy: { select: { name: true } }, proyecto: { select: { name: true } } },
    }),
  ])
  return [
    ...proyectos.map((item) => ({
      tipo: "proyecto" as const,
      id: item.id,
      nombre: item.name,
      detalle: "Proyecto",
      deletedAt: item.deletedAt?.toISOString() ?? "",
      deletedBy: item.deletedBy?.name ?? "Alguien",
    })),
    ...entregables.map((item) => ({
      tipo: "entregable" as const,
      id: item.id,
      nombre: item.nombre,
      detalle: `Entregable · ${item.proyecto.name}`,
      deletedAt: item.deletedAt?.toISOString() ?? "",
      deletedBy: item.deletedBy?.name ?? "Alguien",
    })),
  ]
}

export async function responderPapelera(actor: Actor, input: { accion: "eliminar" | "restaurar" | "purgar"; tipo: TipoPapelera; id: string; nombre?: string }) {
  if (input.accion === "eliminar") {
    const resultado = await eliminarEnPapelera(actor, input.tipo, input.id)
    return { status: 200, cuerpo: resultado }
  }
  if (input.accion === "restaurar") {
    await restaurarDePapelera(actor, input.tipo, input.id)
    return { status: 200, cuerpo: { ok: true } }
  }
  await purgarDePapelera(actor, input.tipo, input.id, input.nombre ?? "")
  return { status: 200, cuerpo: { ok: true } }
}
