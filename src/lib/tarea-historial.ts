import { DateTime } from "luxon"
import { ZONE } from "@/lib/time"
import { ESTADO_TAREA_LABEL, type EstadoTareaPlan } from "@/lib/plan-trabajo"
import { etiquetaUrgencia } from "@/lib/urgencia"

export const CAMPOS_HISTORIAL = ["creacion", "titulo", "estado", "responsable", "fechaInicio", "dueDate", "entregable", "criterio", "linkVideo", "kpiExito", "kpiOperacion", "urgencia"] as const
export type CampoHistorial = (typeof CAMPOS_HISTORIAL)[number]

export const ETIQUETA_HISTORIAL: Record<CampoHistorial, string> = {
  creacion: "Creación",
  titulo: "Título",
  estado: "Estado",
  responsable: "Responsable",
  fechaInicio: "Inicio",
  dueDate: "Fin",
  entregable: "Entregable",
  criterio: "Criterio de aceptación",
  linkVideo: "Link del video",
  kpiExito: "KPI de éxito",
  kpiOperacion: "KPI de operación",
  urgencia: "Urgencia",
}

export type FotoTarea = {
  titulo: string
  estado: string
  responsable: string
  fechaInicio: string
  dueDate: string
  entregable: string
  criterio: string
  kpiExito: string
  kpiOperacion: string
  urgencia: string
}

export function diaVisible(valor: Date | null | undefined) {
  if (!valor) return ""
  return DateTime.fromJSDate(valor, { zone: ZONE }).toISODate() ?? ""
}

export function fotoTarea(input: {
  title: string
  status: string
  responsable?: string | null
  fechaInicio?: Date | null
  dueDate?: Date | null
  entregable?: string | null
  criterioAceptacion?: string | null
  kpiExito?: string | null
  kpiOperacion?: string | null
  urgencia?: string | null
}): FotoTarea {
  const estado = ESTADO_TAREA_LABEL[input.status as EstadoTareaPlan] || input.status
  return {
    titulo: input.title,
    estado,
    responsable: input.responsable?.trim() || "Sin asignar",
    fechaInicio: diaVisible(input.fechaInicio),
    dueDate: diaVisible(input.dueDate),
    entregable: input.entregable?.trim() || "Sin entregable",
    criterio: input.criterioAceptacion?.trim() || "",
    kpiExito: input.kpiExito?.trim() || "",
    kpiOperacion: input.kpiOperacion?.trim() || "",
    urgencia: etiquetaUrgencia(input.urgencia),
  }
}

export function diferenciasTarea(antes: FotoTarea, despues: FotoTarea) {
  const campos = ["titulo", "estado", "responsable", "fechaInicio", "dueDate", "entregable", "criterio", "kpiExito", "kpiOperacion", "urgencia"] as const
  return campos.filter((campo) => antes[campo] !== despues[campo]).map((campo) => ({
    campo,
    valorAnterior: antes[campo],
    valorNuevo: despues[campo],
  }))
}

export function textoHistorial(campo: string, anterior: string, nuevo: string) {
  if (campo === "creacion") return `Creó la tarea${nuevo ? `: ${nuevo}` : ""}`
  if (campo === "origen") return nuevo || "Creada desde texto"
  if (campo === "linkVideo") return nuevo ? `Agregó el link del video: ${nuevo}` : "Quitó el link del video"
  if (campo === "fechaEntrega") return `Movió la pieza del ${anterior} al ${nuevo}`
  if (campo === "eliminacion") return nuevo || "Eliminó la pieza"
  if (campo === "restauracion") return nuevo || "Restauró la pieza"
  if (campo === "publicacion") return nuevo.startsWith("http") ? `Publicó: ${nuevo}` : (nuevo || "Deshizo la publicación")
  if (campo === "fechaPublicacion") return `Programó la publicación para el ${nuevo}`
  const etiqueta = ETIQUETA_HISTORIAL[campo as CampoHistorial] || campo
  if (!anterior) return `Definió ${etiqueta.toLowerCase()}: ${nuevo || "vacío"}`
  if (!nuevo) return `Quitó ${etiqueta.toLowerCase()} (era ${anterior})`
  return `Cambió ${etiqueta.toLowerCase()} de «${anterior}» a «${nuevo}»`
}
