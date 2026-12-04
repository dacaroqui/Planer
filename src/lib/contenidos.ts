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
  asignados?: { id: string; name: string }[]
  invitacionPendiente?: boolean
  responsablePendienteEmail?: string | null
  puedeEditar: boolean
  puedeGestionar?: boolean
  creadoPorId?: string
  videosPorDia: number
  observaciones: ObservacionVista[]
  enlaces: EnlaceVista[]
  criterioAceptacion: string
  adjuntos?: number
  linkVideo?: string
  fechaPublicacionPlan?: string | null
  publicadoEn?: string | null
  linkPublicacion?: string
  red?: string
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

export type MarcaEnlace = "drive" | "figma" | "teams" | "tiktok" | "instagram" | "youtube" | "generico"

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

function puntajeColumna(encabezado: string) {
  const texto = normalizarTexto(encabezado)
  if (!texto) return null
  if (texto.includes("id de produccion")) return { clave: "codigo", puntaje: 100 }
  if (texto === "id" || texto === "codigo") return { clave: "codigo", puntaje: 80 }
  if (texto.includes("codigo")) return { clave: "codigo", puntaje: 60 }
  if (texto === "kpi de exito" || texto === "kpi exito" || texto.includes("kpi de exito")) return { clave: "kpiExito", puntaje: 100 }
  if (texto.includes("resultado kpi")) return { clave: "kpiExito", puntaje: 20 }
  if (texto.includes("kpi") && (texto.includes("hora") || texto.includes("operacion"))) return { clave: "kpiExito", puntaje: 10 }
  if (texto.includes("kpi")) return { clave: "kpiExito", puntaje: 40 }
  if (texto === "enlace") return { clave: "referenciaUrl", puntaje: 90 }
  if (texto.includes("referencia")) return { clave: "referenciaUrl", puntaje: 70 }
  if (texto.includes("guia de produccion")) return { clave: "guia", puntaje: 100 }
  if (texto.includes("preguion")) return { clave: "guion", puntaje: 90 }
  if (texto === "guion" || texto.startsWith("guion ")) return { clave: "guion", puntaje: 80 }
  if (texto === "notas" || texto.startsWith("nota")) return { clave: "notas", puntaje: 80 }
  if (texto.includes("publicacion")) return { clave: "fechaPublicacion", puntaje: 80 }
  if (texto.includes("entrega")) return { clave: "fechaEntrega", puntaje: 80 }
  if (texto.includes("pieza") || texto.includes("titulo")) return { clave: "titulo", puntaje: 80 }
  if (texto.includes("frente")) return { clave: "frente", puntaje: 80 }
  if (texto === "tipo" || texto.startsWith("tipo ")) return { clave: "tipo", puntaje: 80 }
  if (texto.includes("canal")) return { clave: "canal", puntaje: 80 }
  if (texto.includes("formato")) return { clave: "formato", puntaje: 80 }
  if (texto.includes("responsable")) return { clave: "responsable", puntaje: 80 }
  if (texto.includes("semana")) return { clave: "semana", puntaje: 80 }
  if (texto.includes("origen")) return { clave: "origen", puntaje: 80 }
  if (texto.includes("cumplimiento")) return { clave: "cumplimiento", puntaje: 80 }
  if (texto.includes("fase")) return { clave: "fase", puntaje: 80 }
  return null
}

function filaDeEncabezados(tabla: string[][]) {
  const tope = Math.min(10, tabla.length)
  for (let indice = 0; indice < tope; indice += 1) {
    const marcas = tabla[indice].map(puntajeColumna).filter((item): item is { clave: string; puntaje: number } => Boolean(item))
    const claves = new Set(marcas.map((item) => item.clave))
    const companeras = ["frente", "fechaEntrega", "titulo", "responsable", "guia", "guion", "referenciaUrl", "kpiExito", "notas", "tipo", "canal"]
    if (claves.has("codigo") && companeras.some((clave) => claves.has(clave))) return indice
  }
  return 0
}

function columnasElegidas(encabezados: string[]) {
  const elegidas = new Map<string, { puntaje: number; columna: number }>()
  encabezados.forEach((encabezado, columna) => {
    const marca = puntajeColumna(encabezado)
    if (!marca) return
    const previa = elegidas.get(marca.clave)
    if (!previa || marca.puntaje > previa.puntaje) elegidas.set(marca.clave, { puntaje: marca.puntaje, columna })
  })
  const claves = encabezados.map(() => "")
  elegidas.forEach((marca, clave) => { claves[marca.columna] = clave })
  return claves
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
  const iso = valor.match(/^(\d{4}-\d{2}-\d{2})(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/)
  if (iso) return iso[1]
  const partes = valor.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/)
  if (!partes) return ""
  const anio = partes[3].length === 2 ? `20${partes[3]}` : partes[3]
  return `${anio}-${partes[2].padStart(2, "0")}-${partes[1].padStart(2, "0")}`
}

export function filasDesdeCsv(texto: string, opciones?: { parcial?: boolean }): { piezas: PiezaImportada[]; errores: string[] } {
  const tabla = parsearCsv(texto)
  if (tabla.length === 0) return { piezas: [], errores: ["El archivo no tiene filas."] }
  const encabezado = filaDeEncabezados(tabla)
  const claves = columnasElegidas(tabla[encabezado])
  const piezas: PiezaImportada[] = []
  const errores: string[] = []
  tabla.slice(encabezado + 1).forEach((fila, indice) => {
    const dato: Record<string, string> = {}
    claves.forEach((clave, columna) => { if (clave && !(clave in dato && dato[clave])) dato[clave] = (fila[columna] ?? "").trim() })
    const codigo = dato.codigo || ""
    const frente = mapearFrente(dato.frente || "") || "ESCUELA_CIFES"
    const tipo = mapearTipo(dato.tipo || "Video")
    const fechaEntrega = parsearFecha(dato.fechaEntrega || "")
    if (!codigo || !tipo || (!opciones?.parcial && (!dato.frente || !fechaEntrega || !(dato.titulo || "").trim() || !mapearFrente(dato.frente || "")))) {
      errores.push(`Fila ${encabezado + indice + 2}: faltan código, título, frente, tipo o fecha.`)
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
      guion: dato.guion || dato.guia || "",
      referenciaUrl: dato.referenciaUrl || "",
      notas: dato.notas || dato.guia || "",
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

export const MENSAJE_LINK_VIDEO = "Pega el link del video como evidencia"

export function linkVideoValido(texto: string) {
  const url = urlPublica(texto)
  if (!url?.startsWith("https://")) return null
  return url
}

export type ColorAnillo = "verde" | "ambar" | "rojo" | "vacio"

/** Verde al cumplir la meta, rojo si no hay nada después del mediodía, ámbar si va atrás. */
export function colorAnillo(hechos: number, meta: number, hora: number): ColorAnillo {
  if (meta <= 0) return "vacio"
  if (hechos >= meta) return "verde"
  if (hechos <= 0 && hora >= 12) return "rojo"
  if (hechos < meta) return "ambar"
  return "vacio"
}

export function miniaturaVideo(url: string) {
  const href = linkVideoValido(url)
  if (!href) return null
  const youtube = href.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/)
  if (youtube) return { href, src: `https://img.youtube.com/vi/${youtube[1]}/mqdefault.jpg`, origen: "youtube" as const }
  if (href.includes("drive.google")) {
    const archivo = href.match(/\/file\/d\/([\w-]+)/) || href.match(/[?&]id=([\w-]+)/)
    return { href, src: archivo ? `https://drive.google.com/thumbnail?id=${archivo[1]}` : null, origen: "drive" as const }
  }
  return { href, src: null as string | null, origen: "otro" as const }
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
    if (host.includes("teams.microsoft") || host.includes("sharepoint.com") || host.includes("teams.live")) return "teams"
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

export type UsuarioImport = { id: string; name: string; email?: string }

export function coincidirResponsable(nombre: string, usuarios: UsuarioImport[], overrides: Record<string, string> = {}) {
  const limpio = normalizarTexto(nombre)
  if (!limpio) return { usuario: null as UsuarioImport | null, ambiguo: false }
  const override = overrides[limpio]
  if (override) {
    const forzado = usuarios.find((usuario) => normalizarTexto(usuario.email || "") === normalizarTexto(override) || usuario.id === override)
    return { usuario: forzado ?? null, ambiguo: false }
  }
  const activos = usuarios.filter((usuario) => {
    const nombreUsuario = normalizarTexto(usuario.name)
    return !nombreUsuario.includes("prueba") && !nombreUsuario.includes("test")
  })
  const exacto = activos.find((usuario) => normalizarTexto(usuario.name) === limpio || normalizarTexto(usuario.email || "") === limpio)
  if (exacto) return { usuario: exacto, ambiguo: false }
  const primero = limpio.split(" ")[0]
  const porNombre = activos.filter((usuario) => normalizarTexto(usuario.name).split(" ")[0] === primero)
  if (porNombre.length === 1) return { usuario: porNombre[0], ambiguo: false }
  if (porNombre.length > 1) return { usuario: null, ambiguo: true }
  return { usuario: null, ambiguo: false }
}

export type DestinoResponsable =
  | { tipo: "usuario"; usuario: UsuarioImport; nombre: string }
  | { tipo: "pendiente"; email: string; nombre: string }
  | { tipo: "sin_asignar"; ambiguo: boolean; nombre: string }

export function destinoResponsable(
  nombre: string,
  usuarios: UsuarioImport[],
  overrides: Record<string, string> = {},
): DestinoResponsable {
  const limpio = nombre.trim()
  const match = coincidirResponsable(nombre, usuarios, overrides)
  if (match.usuario) return { tipo: "usuario", usuario: match.usuario, nombre: match.usuario.name }
  const override = overrides[normalizarTexto(nombre)]
  if (override && !match.ambiguo) {
    return { tipo: "pendiente", email: override.trim().toLowerCase(), nombre: limpio || override.trim() }
  }
  return { tipo: "sin_asignar", ambiguo: match.ambiguo, nombre: limpio }
}

export function resumenAsignacion(destinos: DestinoResponsable[]) {
  const personas: Record<string, number> = {}
  const sinCoincidencia: string[] = []
  const ambiguos: string[] = []
  let sinAsignar = 0
  for (const destino of destinos) {
    if (destino.tipo === "usuario" || destino.tipo === "pendiente") {
      personas[destino.nombre] = (personas[destino.nombre] || 0) + 1
      continue
    }
    sinAsignar += 1
    if (destino.ambiguo) {
      if (destino.nombre && !ambiguos.includes(destino.nombre)) ambiguos.push(destino.nombre)
    } else if (destino.nombre && !sinCoincidencia.includes(destino.nombre)) {
      sinCoincidencia.push(destino.nombre)
    }
  }
  return { personas, sinAsignar, sinCoincidencia, ambiguos }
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
