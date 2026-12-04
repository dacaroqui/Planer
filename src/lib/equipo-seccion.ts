import type { TeamName } from "@/lib/domain"

export const ORDEN_INICIAL = ["DESARROLLO", "MARKETING", "GROWTH", "ADMINISTRACION", "COMERCIAL", "INNOVACION"] as const satisfies readonly TeamName[]

const BASE = new Set<string>(ORDEN_INICIAL)

export function ordenDeEquipos(guardado: string[] = []): TeamName[] {
  const pedidos = [...new Set(guardado.filter((team): team is TeamName => BASE.has(team)))]
  const faltan = ORDEN_INICIAL.filter((team) => !pedidos.includes(team))
  return pedidos.length ? [...pedidos, ...faltan] : [...ORDEN_INICIAL]
}

export function agruparPorEquipo<T extends { team: string | null }>(proyectos: T[], guardado: string[] = []) {
  const orden = ordenDeEquipos(guardado)
  const secciones: { clave: string; team: string | null; proyectos: T[] }[] = []
  for (const team of orden) {
    const delEquipo = proyectos.filter((item) => item.team === team)
    if (delEquipo.length) secciones.push({ clave: team, team, proyectos: delEquipo })
  }
  const desconocidos = [...new Set(proyectos.flatMap((item) => (item.team && !orden.includes(item.team as TeamName) ? [item.team] : [])))].sort()
  for (const team of desconocidos) {
    secciones.push({ clave: team, team, proyectos: proyectos.filter((item) => item.team === team) })
  }
  const sinEquipo = proyectos.filter((item) => !item.team)
  if (sinEquipo.length) secciones.push({ clave: "sin", team: null, proyectos: sinEquipo })
  return secciones
}

export function moverEnOrden(ids: string[], id: string, delta: number) {
  const indice = ids.indexOf(id)
  const destino = indice + delta
  if (indice < 0 || destino < 0 || destino >= ids.length) return ids
  const copia = [...ids]
  const [item] = copia.splice(indice, 1)
  copia.splice(destino, 0, item)
  return copia
}

export function reordenarDentro(ids: string[], id: string, destinoId: string, equipoDe: (id: string) => string | null) {
  if (!destinoId || id === destinoId || equipoDe(id) !== equipoDe(destinoId)) return null
  const desde = ids.indexOf(id)
  const hacia = ids.indexOf(destinoId)
  if (desde < 0 || hacia < 0) return null
  const copia = ids.filter((item) => item !== id)
  const puesto = copia.indexOf(destinoId)
  copia.splice(hacia > desde ? puesto + 1 : puesto, 0, id)
  return copia
}
