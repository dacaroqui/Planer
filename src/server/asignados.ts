import { prisma } from "@/lib/prisma"

export async function sincronizarAsignados(tareaId: string, ids: string[]) {
  const unicos = [...new Set(ids.filter(Boolean))]
  await prisma.$transaction([
    prisma.tareaAsignacion.deleteMany({ where: { tareaId } }),
    ...(unicos.length
      ? [prisma.tareaAsignacion.createMany({ data: unicos.map((userId, orden) => ({ tareaId, userId, orden })) })]
      : []),
    prisma.tarea.update({ where: { id: tareaId }, data: { assigneeId: unicos[0] ?? null } }),
  ])
  return unicos
}
