import type { Actor, TeamName } from "@/lib/domain"
import { esAdmin } from "@/lib/permissions"

export function equiposOperativos(actor: Actor) {
  return actor.memberships
    .filter((item) => item.role === "AGENTE" || item.role === "LIDER")
    .map((item) => item.team)
}

export function proyectoDelEquipo(actor: Actor, team: string | null) {
  if (!actor.active) return false
  if (esAdmin(actor)) return true
  return Boolean(team && equiposOperativos(actor).includes(team as TeamName))
}

export function tareaDeEquipo(tarea: { assigneeId?: string | null; createdById?: string | null; asignados?: { userId?: string; id?: string }[] }, companeros: Set<string>) {
  if (tarea.createdById && companeros.has(tarea.createdById)) return true
  if (tarea.assigneeId && companeros.has(tarea.assigneeId)) return true
  return (tarea.asignados ?? []).some((item) => {
    const id = item.userId || item.id
    return Boolean(id && companeros.has(id))
  })
}
