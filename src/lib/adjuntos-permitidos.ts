import type { Actor } from "@/lib/domain"
import { extensionOf } from "@/lib/archivos-permitidos"
import { puedeEditarPlan, puedeEditarTareaPropia, type TareaPermiso } from "@/lib/plan-trabajo"

export const MENSAJE_SIN_ONEDRIVE = "Adjuntos aún no configurados"
export const UMBRAL_SESION = 4 * 1024 * 1024
export const MAX_ADJUNTO_BYTES = 250 * 1024 * 1024
export const MULTIPLO_GRAPH = 320 * 1024

const IMAGENES = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "avif", "tif", "tiff", "heic", "svg"])

const PERMITIDOS = new Set([
  ...IMAGENES,
  "pdf", "md", "txt", "docx", "xlsx", "pptx", "fig", "psd", "ai", "zip",
])

const MIME: Record<string, string[]> = {
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  gif: ["image/gif"],
  webp: ["image/webp"],
  bmp: ["image/bmp"],
  avif: ["image/avif"],
  tif: ["image/tiff"],
  tiff: ["image/tiff"],
  heic: ["image/heic", "image/heif"],
  svg: ["image/svg+xml"],
  pdf: ["application/pdf"],
  md: ["text/markdown", "text/x-markdown"],
  txt: ["text/plain"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  fig: ["application/x-figma", "application/octet-stream"],
  psd: ["image/vnd.adobe.photoshop", "application/photoshop", "application/x-photoshop"],
  ai: ["application/postscript", "application/illustrator", "application/vnd.adobe.illustrator"],
  zip: ["application/zip", "application/x-zip-compressed"],
}

export const ATRIBUTO_ACCEPT = [...PERMITIDOS].map((ext) => `.${ext}`).join(",")

type ActorAdjunto = Pick<Actor, "id" | "active" | "isAdmin" | "role" | "memberships">

export type DecisionAdjunto =
  | { ok: true }
  | { ok: false; status: 400 | 403 | 503; error: string }

export function motivoAdjunto(nombre: string, size: number, mime = "") {
  if (!Number.isFinite(size) || size <= 0) return "El archivo está vacío."
  if (size > MAX_ADJUNTO_BYTES) return "El archivo supera el límite de 250 MB."
  const ext = extensionOf(nombre)
  if (!PERMITIDOS.has(ext)) return "Ese tipo de archivo no está permitido."
  const tipo = mime.split(";")[0]?.trim().toLowerCase() ?? ""
  if (!tipo || tipo === "application/octet-stream") return null
  if (tipo === "text/plain" && (ext === "txt" || ext === "md")) return null
  const esperados = MIME[ext] ?? []
  if (esperados.includes(tipo)) return null
  if (IMAGENES.has(ext) && tipo.startsWith("image/")) return null
  return "Ese tipo de archivo no está permitido."
}

export function claseAdjunto(nombre: string, mime: string): "imagen" | "pdf" | "markdown" | "archivo" {
  const ext = extensionOf(nombre)
  const tipo = mime.split(";")[0]?.trim().toLowerCase() ?? ""
  if (ext === "md" || tipo === "text/markdown" || tipo === "text/x-markdown") return "markdown"
  if (ext === "pdf" || tipo === "application/pdf") return "pdf"
  if (tipo.startsWith("image/") || IMAGENES.has(ext)) return "imagen"
  return "archivo"
}

export function prepararCarga(nombre: string, size: number, mime = "") {
  const motivo = motivoAdjunto(nombre, size, mime)
  if (motivo) return { error: motivo as string }
  return { modo: size > UMBRAL_SESION ? "sesion" as const : "simple" as const }
}

export function rangosDeCarga(total: number, fragmento = 10 * MULTIPLO_GRAPH) {
  if (!Number.isFinite(total) || total <= 0) return []
  const paso = Math.max(MULTIPLO_GRAPH, fragmento - (fragmento % MULTIPLO_GRAPH))
  const rangos: { inicio: number; fin: number }[] = []
  let inicio = 0
  while (inicio < total) {
    const finExclusivo = Math.min(inicio + paso, total)
    rangos.push({ inicio, fin: finExclusivo - 1 })
    inicio = finExclusivo
  }
  return rangos
}

export function puedeSubirAdjunto(actor: ActorAdjunto, tarea: TareaPermiso) {
  return puedeEditarTareaPropia(actor, tarea)
}

export function puedeEliminarAdjunto(actor: ActorAdjunto, tarea: TareaPermiso, subidoPorId: string) {
  if (!actor.active) return false
  if (actor.id === subidoPorId) return true
  return puedeEditarPlan(actor, tarea.team)
}

export function evaluarSubida(input: {
  actor: ActorAdjunto
  tarea: TareaPermiso
  configurado: boolean
  nombre: string
  size: number
  mime?: string
}): DecisionAdjunto {
  if (!puedeSubirAdjunto(input.actor, input.tarea)) {
    return { ok: false, status: 403, error: "No puede adjuntar archivos a esta tarea." }
  }
  if (!input.configurado) return { ok: false, status: 503, error: MENSAJE_SIN_ONEDRIVE }
  const motivo = motivoAdjunto(input.nombre, input.size, input.mime)
  if (motivo) return { ok: false, status: 400, error: motivo }
  return { ok: true }
}

export function evaluarBorrado(input: {
  actor: ActorAdjunto
  tarea: TareaPermiso
  subidoPorId: string
  configurado: boolean
  enOneDrive: boolean
}): DecisionAdjunto {
  if (!puedeEliminarAdjunto(input.actor, input.tarea, input.subidoPorId)) {
    return { ok: false, status: 403, error: "Solo quien subió el archivo, el líder o un administrador puede eliminarlo." }
  }
  if (input.enOneDrive && !input.configurado) return { ok: false, status: 503, error: MENSAJE_SIN_ONEDRIVE }
  return { ok: true }
}
