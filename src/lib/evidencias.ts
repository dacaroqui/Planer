import { extensionOf, safeFilename } from "@/lib/archivos-permitidos"

export const MAX_EVIDENCIA_BYTES = 10 * 1024 * 1024

const PERMITIDOS = new Set([
  "png", "jpg", "jpeg", "webp", "gif", "pdf",
  "mp4", "webm", "mov",
  "doc", "docx", "xls", "xlsx", "ppt", "pptx",
  "eml", "msg",
])

const MIME: Record<string, string[]> = {
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  webp: ["image/webp"],
  gif: ["image/gif"],
  pdf: ["application/pdf"],
  mp4: ["video/mp4"],
  webm: ["video/webm"],
  mov: ["video/quicktime"],
  doc: ["application/msword"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  xls: ["application/vnd.ms-excel"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ppt: ["application/vnd.ms-powerpoint"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  eml: ["message/rfc822", "text/plain", "application/octet-stream"],
  msg: ["application/vnd.ms-outlook", "application/octet-stream"],
}

export function motivoEvidencia(nombre: string, size: number, mime = "") {
  if (size <= 0) return "El archivo está vacío."
  if (size > MAX_EVIDENCIA_BYTES) return "El archivo supera el límite de 10 MB."
  const ext = extensionOf(nombre)
  if (!PERMITIDOS.has(ext)) return "Ese tipo de archivo no está permitido."
  const tipo = mime.split(";")[0]?.trim().toLowerCase() ?? ""
  const esperados = MIME[ext] ?? []
  if (tipo && tipo !== "application/octet-stream" && tipo !== "text/plain" && !esperados.includes(tipo)) {
    return "Ese tipo de archivo no está permitido."
  }
  return null
}

export function nombreEvidencia(nombre: string) {
  return safeFilename(nombre)
}

export function claseEvidencia(nombre: string, mime: string) {
  const ext = extensionOf(nombre)
  const tipo = mime.split(";")[0]?.trim().toLowerCase() ?? ""
  if (tipo.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "imagen"
  if (tipo === "application/pdf" || ext === "pdf") return "pdf"
  if (tipo.startsWith("video/") || ["mp4", "webm", "mov"].includes(ext)) return "video"
  if (ext === "eml" || tipo === "message/rfc822") return "eml"
  return "archivo"
}

export type CabecerasEml = { de: string; asunto: string; fecha: string }

export function cabecerasEml(texto: string): CabecerasEml {
  const cabeza = texto.split(/\r?\n\r?\n/)[0] || ""
  const juntas: string[] = []
  for (const linea of cabeza.split(/\r?\n/)) {
    if (/^[ \t]/.test(linea) && juntas.length) juntas[juntas.length - 1] += ` ${linea.trim()}`
    else juntas.push(linea)
  }
  function valor(nombre: string) {
    const fila = juntas.find((linea) => linea.toLowerCase().startsWith(`${nombre.toLowerCase()}:`))
    return fila ? fila.slice(nombre.length + 1).trim() : ""
  }
  return { de: valor("From"), asunto: valor("Subject"), fecha: valor("Date") }
}

export function puedeBorrarEvidencia(actorId: string, subidoPorId: string, puedeEditar: boolean) {
  return puedeEditar || actorId === subidoPorId
}
