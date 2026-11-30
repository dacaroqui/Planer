import { DateTime } from "luxon"
import { ZONE } from "@/lib/time"
import { alternarHecha, type EstadoTareaPlan } from "@/lib/plan-trabajo"

export type FilaContenido = {
  tareaId: string
  proyectoId: string
  codigo: string
  titulo: string
  frente: string
  tipo: string
  canal: string
  formato: string
  fechaEntrega: string
  fechaPublicacion: string | null
  semana: string
  estado: EstadoTareaPlan
  responsableId: string | null
  responsable: string
  puedeEditar: boolean
  videosPorDia: number
  observaciones: ObservacionVista[]
  enlaces: EnlaceVista[]
  criterioAceptacion: string
}

export const FRENTES = ["ESCUELA_CIFES", "LUVANIA", "YOUTUBE_CIFES", "CIFES_CLINICA", "LUVANIA_CLINICA"] as const
export type FrenteContenido = (typeof FRENTES)[number]

export const FRENTE_LABEL: Record<FrenteContenido, string> = {
  ESCUELA_CIFES: "Escuela CIFES",
  LUVANIA: "Luvania",
  YOUTUBE_CIFES: "YouTube CIFES",
  CIFES_CLINICA: "CIFES Clínica",
  LUVANIA_CLINICA: "Luvania Clínica",
}

export const FRENTE_COLOR: Record<FrenteContenido, string> = {
  ESCUELA_CIFES: "bg-[#E7F0FB] text-[#1658B0]",
  LUVANIA: "bg-[#F3E8FF] text-[#6D28D9]",
  YOUTUBE_CIFES: "bg-red-50 text-red-700",
  CIFES_CLINICA: "bg-emerald-50 text-emerald-700",
  LUVANIA_CLINICA: "bg-amber-50 text-amber-700",
}

export const TIPOS_CONTENIDO = ["Video", "Reserva", "Apoyo"] as const
export type TipoContenido = (typeof TIPOS_CONTENIDO)[number]

export const VIDEOS_POR_DIA = 3
export const DIAS_HABILES = [1, 2, 3, 4, 5, 6]

export type MarcaEnlace = "drive" | "figma" | "tiktok" | "instagram" | "youtube" | "generico"

export type PiezaImportada = {
  codigo: string
  titulo: string
  frente: FrenteContenido
  tipo: TipoContenido
  canal: string
  formato: string
  responsable: string
  fechaEntrega: string
  fechaPublicacion: string
  semana: string
  origen: string
  cumplimiento: string
  guion: string
  referenciaUrl: string
  notas: string
  kpiExito: string
}

export type ObservacionVista = { id: string; autorId: string; autor: string; cuerpo: string; createdAt: string }
export type EnlaceVista = { id: string; url: string; titulo: string; creadoPorId: string; createdAt: string }

export function normalizarTexto(texto: string) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
}

export function parsearCsv(texto: string) {
  const filas: string[][] = []
  let fila: string[] = []
  let celda = ""
  let comillas = false
  const fuente = texto.replace(/^\uFEFF/, "")
  for (let i = 0; i < fuente.length; i += 1) {
    const caracter = fuente[i]
    if (comillas) {
      if (caracter === '"') {
        if (fuente[i + 1] === '"') { celda += '"'; i += 1 } else comillas = false
      } else celda += caracter
      continue
    }
    if (caracter === '"') { comillas = true; continue }
    if (caracter === ",") { fila.push(celda); celda = ""; continue }
    if (caracter === "\n" || caracter === "\r") {
      if (caracter === "\r" && fuente[i + 1] === "\n") i += 1
      fila.push(celda)
      celda = ""
      if (fila.some((item) => item.trim())) filas.push(fila)
      fila = []
      continue
    }
    celda += caracter
  }
  fila.push(celda)
  if (fila.some((item) => item.trim())) filas.push(fila)
  return filas
}

function claveColumna(encabezado: string) {
  const texto = normalizarTexto(encabezado)
  if (texto === "id" || texto.includes("codigo")) return "codigo"
  if (texto.includes("preguion") || texto === "guion") return "guion"
  if (texto.includes("referencia")) return "referenciaUrl"
  if (texto.includes("kpi")) return "kpiExito"
  if (texto === "notas" || texto.includes("nota")) return "notas"
  if (texto.includes("publicacion")) return "fechaPublicacion"
  if (texto.includes("entrega")) return "fechaEntrega"
  if (texto.includes("pieza") || texto.includes("titulo")) return "titulo"
  if (texto.includes("frente")) return "frente"
  if (texto === "tipo" || texto.startsWith("tipo ")) return "tipo"
  if (texto.includes("canal")) return "canal"
  if (texto.includes("formato")) return "formato"
  if (texto.includes("responsable")) return "responsable"
  if (texto.includes("semana")) return "semana"
  if (texto.includes("origen")) return "origen"
  if (texto.includes("cumplimiento")) return "cumplimiento"
  if (texto.includes("fase")) return "fase"
  return ""
}

export function mapearFrente(texto: string): FrenteContenido | null {
  const normal = normalizarTexto(texto)
  if (!normal) return null
  if (normal.includes("clinica") && normal.includes("luvania")) return "LUVANIA_CLINICA"
  if (normal.includes("clinica") && normal.includes("cifes")) return "CIFES_CLINICA"
  if (normal.includes("youtube")) return "YOUTUBE_CIFES"
  if (normal.includes("luvania")) return "LUVANIA"
  if (normal.includes("escuela") || normal.includes("cifes")) return "ESCUELA_CIFES"
  return null
}

export function mapearTipo(texto: string): TipoContenido | null {
  const normal = normalizarTexto(texto)
  if (normal.includes("reserva")) return "Reserva"
  if (normal.includes("apoyo")) return "Apoyo"
  if (normal.includes("video") || normal === "") return "Video"
  return null
}

export function parsearFecha(texto: string) {
  const valor = texto.trim()
  if (!valor) return ""
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor
  const partes = valor.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/)
  if (!partes) return ""
  const anio = partes[3].length === 2 ? `20${partes[3]}` : partes[3]
  return `${anio}-${partes[2].padStart(2, "0")}-${partes[1].padStart(2, "0")}`
}

export function filasDesdeCsv(texto: string, opciones?: { parcial?: boolean }): { piezas: PiezaImportada[]; errores: string[] } {
  const tabla = parsearCsv(texto)
  if (tabla.length === 0) return { piezas: [], errores: ["El archivo no tiene filas."] }
  const claves = tabla[0].map(claveColumna)
  const piezas: PiezaImportada[] = []
  const errores: string[] = []
  tabla.slice(1).forEach((fila, indice) => {
    const dato: Record<string, string> = {}
    claves.forEach((clave, columna) => { if (clave) dato[clave] = (fila[columna] ?? "").trim() })
    const codigo = dato.codigo || ""
    const frente = mapearFrente(dato.frente || "") || "ESCUELA_CIFES"
    const tipo = mapearTipo(dato.tipo || "Video")
    const fechaEntrega = parsearFecha(dato.fechaEntrega || "")
    if (!codigo || !tipo || (!opciones?.parcial && (!dato.frente || !fechaEntrega || !(dato.titulo || "").trim() || !mapearFrente(dato.frente || "")))) {
      errores.push(`Fila ${indice + 2}: faltan código, título, frente, tipo o fecha.`)
      return
    }
    piezas.push({
      codigo,
      titulo: (dato.titulo || "").trim(),
      frente,
      tipo,
      canal: dato.canal || "",
      formato: dato.formato || "",
      responsable: dato.responsable || "",
      fechaEntrega,
      fechaPublicacion: parsearFecha(dato.fechaPublicacion || ""),
      semana: dato.semana || "",
      origen: dato.origen || "",
      cumplimiento: dato.cumplimiento || "",
      guion: dato.guion || "",
      referenciaUrl: dato.referenciaUrl || "",
      notas: dato.notas || "",
      kpiExito: dato.kpiExito || "",
    })
  })
  return { piezas, errores }
}

export function enriquecerPiezas(piezas: PiezaImportada[], briefs: string[]) {
  const porCodigo = new Map(piezas.map((pieza) => [pieza.codigo.toLowerCase(), pieza]))
  for (const brief of briefs) {
    for (const extra of filasDesdeCsv(brief, { parcial: true }).piezas) {
      const actual = porCodigo.get(extra.codigo.toLowerCase())
      if (!actual) continue
      actual.guion = actual.guion || extra.guion
      actual.referenciaUrl = actual.referenciaUrl || extra.referenciaUrl
      actual.notas = actual.notas || extra.notas
      actual.kpiExito = actual.kpiExito || extra.kpiExito
    }
  }
  return piezas
}

export function llenarVacios(actual: Record<string, string | null | undefined>, entrada: Record<string, string>) {
  const patch: Record<string, string> = {}
  for (const [clave, valor] of Object.entries(entrada)) {
    if (!valor) continue
    const previo = actual[clave]
    if (previo == null || String(previo).trim() === "") patch[clave] = valor
  }
  return patch
}

export function urlPublica(texto: string) {
  try {
    const url = new URL(texto.trim())
    if (url.protocol !== "http:" && url.protocol !== "https:") return null
    return url.toString()
  } catch {
    return null
  }
}

export function marcaEnlace(url: string): MarcaEnlace {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "")
    if (host.includes("drive.google") || host.includes("docs.google")) return "drive"
    if (host.includes("figma.com") || host.includes("figjam")) return "figma"
    if (host.includes("tiktok.com")) return "tiktok"
    if (host.includes("instagram.com")) return "instagram"
    if (host.includes("youtube.com") || host === "youtu.be") return "youtube"
    return "generico"
  } catch {
    return "generico"
  }
}

export function dominioEnlace(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, "") } catch { return url }
}

export function coincidirResponsable(nombre: string, usuarios: { id: string; name: string }[]) {
  const primero = normalizarTexto(nombre).split(" ")[0]
  if (!primero) return null
  return usuarios.find((usuario) => normalizarTexto(usuario.name).split(" ")[0] === primero) ?? null
}

export function hoyBogota(ahora = new Date()) {
  return DateTime.fromJSDate(ahora).setZone(ZONE).toISODate() || ""
}

export function lunesDe(iso: string) {
  const fecha = DateTime.fromISO(iso, { zone: ZONE })
  const lunes = fecha.minus({ days: fecha.weekday - 1 }).startOf("day")
  return lunes.toISODate() || iso
}

export function sumarDias(iso: string, dias: number) {
  return DateTime.fromISO(iso, { zone: ZONE }).plus({ days: dias }).toISODate() || iso
}

export function diasHabiles(desde: string, hasta: string) {
  let cursor = DateTime.fromISO(desde, { zone: ZONE }).startOf("day")
  const fin = DateTime.fromISO(hasta, { zone: ZONE }).startOf("day")
  let total = 0
  while (cursor <= fin) {
    if (DIAS_HABILES.includes(cursor.weekday)) total += 1
    cursor = cursor.plus({ days: 1 })
  }
  return total
}

export function etiquetaDia(iso: string) {
  const fecha = DateTime.fromISO(iso, { zone: ZONE }).setLocale("es")
  const texto = fecha.toFormat("cccc d LLL")
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export function etiquetaRango(desde: string, hasta: string) {
  const a = DateTime.fromISO(desde, { zone: ZONE }).setLocale("es")
  const b = DateTime.fromISO(hasta, { zone: ZONE }).setLocale("es")
  return `${a.toFormat("d LLL")} – ${b.toFormat("d LLL")}`
}

export function nombreEntregable(fecha: string, indice: number) {
  const lunes = lunesDe(fecha)
  const domingo = sumarDias(lunes, 6)
  return `Semana ${indice} · ${etiquetaRango(lunes, domingo).replace(" – ", "–")}`
}

export function atrasada(fecha: string, estado: EstadoTareaPlan, hoy = hoyBogota()) {
  return Boolean(fecha) && fecha < hoy && estado !== "HECHA"
}

export function alternarContenido(estado: EstadoTareaPlan) {
  return alternarHecha(estado)
}

export function contarVideos<T extends { tipo: string; fechaEntrega: string }>(filas: T[], fecha: string) {
  return filas.filter((fila) => fila.tipo === "Video" && fila.fechaEntrega === fecha)
}

export function progresoPersona(hechos: number, videosPorDia: number) {
  const meta = Math.max(1, videosPorDia)
  return { hechos, meta, porcentaje: Math.min(100, Math.round((hechos / meta) * 100)) }
}

export function progresoSemana(hechos: number, personas: number, videosPorDia: number, habiles: number) {
  if (personas <= 0) return { hechos, meta: 0, porcentaje: 0 }
  const meta = personas * Math.max(1, videosPorDia) * Math.max(1, habiles)
  return { hechos, meta, porcentaje: Math.min(100, Math.round((hechos / meta) * 100)) }
}
