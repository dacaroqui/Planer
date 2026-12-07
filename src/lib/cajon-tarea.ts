export const EVENTO_TAREA = "planer-tarea"
export const CLAVE_ORIGEN = "planer-origen-tarea"
export const MARCA_HISTORIAL = "planerTarea"

export type OrigenTarea = { href: string; scroll: number }

export function urlConTarea(href: string, id: string | null) {
  const url = new URL(href, "http://local")
  if (id) url.searchParams.set("tarea", id)
  else url.searchParams.delete("tarea")
  return `${url.pathname}${url.search}`
}

export function idTarea(search: string) {
  return new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("tarea")
}

export function vecino(ids: string[], id: string, delta: -1 | 1) {
  const indice = ids.indexOf(id)
  if (indice < 0) return null
  return ids[indice + delta] ?? null
}

export function guardarOrigen(origen: OrigenTarea) {
  sessionStorage.setItem(CLAVE_ORIGEN, JSON.stringify(origen))
}

export function leerOrigen(): OrigenTarea | null {
  try {
    const valor = JSON.parse(sessionStorage.getItem(CLAVE_ORIGEN) || "null") as OrigenTarea | null
    if (!valor || typeof valor.href !== "string" || typeof valor.scroll !== "number") return null
    return valor
  } catch {
    return null
  }
}

export function olvidarOrigen() {
  sessionStorage.removeItem(CLAVE_ORIGEN)
}

export function hrefVolver(proyectoId: string, origen: OrigenTarea | null) {
  return origen?.href || `/proyectos/${proyectoId}`
}

export function aplicarEnPlan<T extends { id: string; actividad?: string; estado?: string; inicio?: string | null; fin?: string | null; responsableId?: string | null; responsable?: string; asignados?: { id: string; name: string }[] }>(fila: T, cambio: Record<string, unknown>) {
  if (cambio.id !== fila.id) return fila
  const ids = Array.isArray(cambio.assigneeIds) ? cambio.assigneeIds.filter((id): id is string => typeof id === "string") : null
  return {
    ...fila,
    ...(typeof cambio.title === "string" ? { actividad: cambio.title } : {}),
    ...(typeof cambio.status === "string" ? { estado: cambio.status } : {}),
    ...(cambio.fechaInicio !== undefined ? { inicio: (cambio.fechaInicio as string | null) || null } : {}),
    ...(cambio.fechaFin !== undefined ? { fin: (cambio.fechaFin as string | null) || null } : {}),
    ...(cambio.assigneeId !== undefined ? { responsableId: (cambio.assigneeId as string | null) || null } : {}),
    ...(ids ? { responsableId: ids[0] ?? null } : {}),
    ...(typeof cambio.responsable === "string" ? { responsable: cambio.responsable } : {}),
    ...(Array.isArray(cambio.asignados) ? { asignados: cambio.asignados as { id: string; name: string }[] } : {}),
    ...(cambio.urgencia !== undefined ? { urgencia: (cambio.urgencia as string | null) || null } : {}),
  }
}
