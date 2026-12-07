export const URGENCIAS = ["URGENTE", "SIGUIENTE", "DESPUES"] as const
export type Urgencia = (typeof URGENCIAS)[number]

export const ETIQUETA_URGENCIA: Record<Urgencia, string> = {
  URGENTE: "Urgente",
  SIGUIENTE: "Siguiente",
  DESPUES: "Después",
}

export const CLASE_URGENCIA: Record<Urgencia, string> = {
  URGENTE: "bg-red-50 text-red-700",
  SIGUIENTE: "bg-amber-50 text-amber-800",
  DESPUES: "bg-[#F3F4F6] text-[#667085]",
}

const RANGO: Record<Urgencia, number> = {
  URGENTE: 0,
  SIGUIENTE: 1,
  DESPUES: 2,
}

export function esUrgencia(valor: string | null | undefined): valor is Urgencia {
  return URGENCIAS.includes(valor as Urgencia)
}

export function urgenciaDeTexto(texto: string | null | undefined): Urgencia | null {
  const limpio = (texto ?? "").trim().toLowerCase()
  if (!limpio || limpio === "sin urgencia" || limpio === "ninguna") return null
  if (limpio === "urgente") return "URGENTE"
  if (limpio === "siguiente") return "SIGUIENTE"
  if (limpio === "despues" || limpio === "después") return "DESPUES"
  if (esUrgencia(texto?.trim().toUpperCase())) return texto!.trim().toUpperCase() as Urgencia
  return null
}

export function etiquetaUrgencia(valor: string | null | undefined) {
  return esUrgencia(valor) ? ETIQUETA_URGENCIA[valor] : ""
}

export function rangoUrgencia(valor: string | null | undefined) {
  return esUrgencia(valor) ? RANGO[valor] : 3
}

export function compararUrgencia<T extends { urgencia?: string | null; orden?: number }>(a: T, b: T) {
  const rango = rangoUrgencia(a.urgencia) - rangoUrgencia(b.urgencia)
  if (rango !== 0) return rango
  return (a.orden ?? 0) - (b.orden ?? 0)
}

export function ordenarPorUrgencia<T extends { urgencia?: string | null; orden?: number }>(lista: T[]) {
  return [...lista].sort(compararUrgencia)
}

export function coincideUrgencia(valor: string | null | undefined, filtro: string | null | undefined) {
  if (!filtro) return true
  if (filtro === "SIN") return !esUrgencia(valor)
  return valor === filtro
}
