import type { Prisma, PrismaClient } from "@prisma/client"

type Cliente = PrismaClient | Prisma.TransactionClient

export function correoPendiente(email: string) {
  return email.trim().toLowerCase()
}

export async function asignarTareasPendientesDeCorreo(
  tx: Cliente,
  user: { id: string; email: string },
) {
  const email = correoPendiente(user.email)
  const tareas = await tx.tarea.updateMany({
    where: { responsablePendienteEmail: email, assigneeId: null },
    data: { assigneeId: user.id, responsablePendienteEmail: null, responsablePendienteNombre: null },
  })
  const metas = await tx.metaContenido.updateMany({
    where: { pendienteEmail: email, userId: null },
    data: { userId: user.id, pendienteEmail: null },
  })
  return { tareas: tareas.count, metas: metas.count }
}
