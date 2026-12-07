import type { SlaState } from "@/lib/domain"
import { rangoUrgencia } from "@/lib/urgencia"

export type PiezaParaTi = {
  code: string
  title: string
  tipo: string
  espacio: string
  asignado: string | null
  marca: string
  actualizado: string
  assigneeId: string | null
  estado: string
  estadoEtiqueta: string
  sla: SlaState | null
  href: string
  urgencia?: string | null
  tareaId?: string
}

const ESTADO_TAREA: Record<string, string> = {
  PENDIENTE: "Pendiente",
  EN_CURSO: "En curso",
  HECHA: "Hecha",
}

export function etiquetaTarea(estado: string) {
  return ESTADO_TAREA[estado] ?? estado
}

export function combinarAsignaciones(requerimientos: PiezaParaTi[], tareas: PiezaParaTi[]) {
  return [...requerimientos, ...tareas].sort((a, b) => rangoUrgencia(a.urgencia) - rangoUrgencia(b.urgencia) || b.actualizado.localeCompare(a.actualizado))
}

export function ordenarParaTi<T extends { urgencia?: string | null; actualizado: string }>(items: T[]) {
  return [...items].sort((a, b) => rangoUrgencia(a.urgencia) - rangoUrgencia(b.urgencia) || b.actualizado.localeCompare(a.actualizado))
}
