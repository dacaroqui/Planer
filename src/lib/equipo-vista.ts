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

export function tareaDeEquipo(tarea: { assigneeId?: string | null; createdById?: string | null }, companeros: Set<string>) {
  return Boolean((tarea.assigneeId && companeros.has(tarea.assigneeId)) || (tarea.createdById && companeros.has(tarea.createdById)))
}
