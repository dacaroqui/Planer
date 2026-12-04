import type { Actor } from "@/lib/domain"
import { esAdmin } from "@/lib/permissions"
import { prisma } from "@/lib/prisma"
import { equiposOperativos } from "@/lib/equipo-vista"

export async function idsDelEquipo(actor: Actor) {
  const propios = new Set<string>([actor.id])
  if (!actor.active || esAdmin(actor)) return propios
  const equipos = equiposOperativos(actor)
  if (equipos.length === 0) return propios
  const usuarios = await prisma.user.findMany({
    where: {
      OR: [
        { areaRoles: { some: { team: { in: equipos }, role: { in: ["AGENTE", "LIDER"] } } } },
        { role: "ADMINISTRADOR", areaRoles: { some: { team: { in: equipos } } } },
      ],
    },
    select: { id: true },
  })
  for (const usuario of usuarios) propios.add(usuario.id)
  return propios
}
