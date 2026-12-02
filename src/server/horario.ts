import { DomainError, PermisoDenegado, type Actor } from "@/lib/domain"
import { validarHorario, type DiaHorario } from "@/lib/horario"
import { esAdmin } from "@/lib/permissions"
import { prisma } from "@/lib/prisma"

export async function horariosDe(userIds?: string[]) {
  const filas = await prisma.horarioDia.findMany({
    where: userIds ? { userId: { in: userIds } } : undefined,
    orderBy: { dia: "asc" },
  })
  const mapa: Record<string, DiaHorario[]> = {}
  for (const fila of filas) {
    const lista = mapa[fila.userId] || []
    lista.push({ dia: fila.dia, trabaja: fila.trabaja, inicio: fila.inicio, fin: fila.fin, notas: fila.notas })
    mapa[fila.userId] = lista
  }
  return mapa
}

export async function guardarHorario(actor: Actor, input: { userId: string; dias: DiaHorario[] }) {
  if (actor.id !== input.userId && !esAdmin(actor)) throw new PermisoDenegado("Solo puede editar su horario.")
  const persona = await prisma.user.findUnique({ where: { id: input.userId }, select: { id: true } })
  if (!persona) throw new DomainError("No se encontró a la persona.")
  let dias: DiaHorario[]
  try {
    dias = validarHorario(input.dias)
  } catch (error) {
    throw new DomainError(error instanceof Error ? error.message : "El horario no es válido.")
  }
  await prisma.$transaction([
    prisma.horarioDia.deleteMany({ where: { userId: input.userId } }),
    prisma.horarioDia.createMany({ data: dias.map((dia) => ({ userId: input.userId, ...dia })) }),
  ])
  return dias
}
