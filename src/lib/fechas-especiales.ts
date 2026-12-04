import { DateTime } from "luxon"

export type TipoFecha = "FESTIVO" | "COMERCIAL" | "PROPIA"
export type EspacioFecha = "CIFES" | "LUVANIA" | "AMBOS"

export type FechaSemilla = {
  fecha: string
  nombre: string
  tipo: TipoFecha
  espacio: EspacioFecha
  recurrente: boolean
  nota: string
}

export type MarcaFecha = { fecha: string; nombre: string; tipo: TipoFecha }

export function pascua(anio: number) {
  const a = anio % 19
  const b = Math.floor(anio / 100)
  const c = anio % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return DateTime.utc(anio, mes, dia).toISODate() || ""
}

export function siguienteLunes(iso: string) {
  const fecha = DateTime.fromISO(iso, { zone: "utc" })
  return fecha.plus({ days: (8 - fecha.weekday) % 7 }).toISODate() || iso
}

export function sumarDiasIso(iso: string, dias: number) {
  return DateTime.fromISO(iso, { zone: "utc" }).plus({ days: dias }).toISODate() || iso
}

export function enesimoDia(anio: number, mes: number, weekday: number, n: number) {
  const primero = DateTime.utc(anio, mes, 1)
  const delta = (weekday - primero.weekday + 7) % 7
  return primero.plus({ days: delta + (n - 1) * 7 }).toISODate() || ""
}

function fija(fecha: string, nombre: string, tipo: TipoFecha, recurrente = false, nota = ""): FechaSemilla {
  return { fecha, nombre, tipo, espacio: "AMBOS", recurrente, nota }
}

export function festivosColombia(anio: number): FechaSemilla[] {
  const domingo = pascua(anio)
  const movibles = [
    ["01-06", "Día de los Reyes Magos"],
    ["03-19", "Día de San José"],
    ["06-29", "San Pedro y San Pablo"],
    ["08-15", "Asunción de la Virgen"],
    ["10-12", "Día de la Raza"],
    ["11-01", "Todos los Santos"],
    ["11-11", "Independencia de Cartagena"],
  ] as const
  return [
    fija(`${anio}-01-01`, "Año Nuevo", "FESTIVO"),
    ...movibles.map(([md, nombre]) => fija(siguienteLunes(`${anio}-${md}`), nombre, "FESTIVO")),
    fija(sumarDiasIso(domingo, -3), "Jueves Santo", "FESTIVO"),
    fija(sumarDiasIso(domingo, -2), "Viernes Santo", "FESTIVO"),
    fija(`${anio}-05-01`, "Día del Trabajo", "FESTIVO"),
    fija(siguienteLunes(sumarDiasIso(domingo, 39)), "Ascensión del Señor", "FESTIVO"),
    fija(siguienteLunes(sumarDiasIso(domingo, 60)), "Corpus Christi", "FESTIVO"),
    fija(siguienteLunes(sumarDiasIso(domingo, 68)), "Sagrado Corazón de Jesús", "FESTIVO"),
    fija(`${anio}-07-20`, "Día de la Independencia", "FESTIVO"),
    fija(`${anio}-08-07`, "Batalla de Boyacá", "FESTIVO"),
    fija(`${anio}-12-08`, "Inmaculada Concepción", "FESTIVO"),
    fija(`${anio}-12-25`, "Navidad", "FESTIVO"),
  ]
}

export function fechasComerciales(anios: number[]): FechaSemilla[] {
  const fijas = [
    fija("2026-02-14", "San Valentín", "COMERCIAL", true),
    fija("2026-03-08", "Día de la Mujer", "COMERCIAL", true),
    fija("2026-05-15", "Día del Maestro", "COMERCIAL", true),
    fija("2026-10-31", "Halloween", "COMERCIAL", true),
  ]
  const variables = anios.flatMap((anio) => [
    fija(enesimoDia(anio, 5, 7, 2), "Día de la Madre", "COMERCIAL", false, "Segundo domingo de mayo"),
    fija(enesimoDia(anio, 6, 7, 3), "Día del Padre", "COMERCIAL", false, "Tercer domingo de junio"),
    fija(enesimoDia(anio, 9, 6, 3), "Amor y Amistad", "COMERCIAL", false, "Tercer sábado de septiembre"),
    fija(sumarDiasIso(enesimoDia(anio, 11, 4, 4), 1), "Black Friday", "COMERCIAL"),
  ])
  return [...fijas, ...variables]
}

export function calendarioEspecial(anios: number[]) {
  const festivos = anios.flatMap(festivosColombia)
  const comerciales = fechasComerciales(anios)
  const vistos = new Set<string>()
  return [...festivos, ...comerciales].filter((fila) => {
    const clave = `${fila.fecha}|${fila.nombre}|${fila.espacio}`
    if (vistos.has(clave)) return false
    vistos.add(clave)
    return true
  })
}

export function expandirFechas(filas: FechaSemilla[], desde: string, hasta: string): MarcaFecha[] {
  const salida: MarcaFecha[] = []
  const vistos = new Set<string>()
  function agregar(fecha: string, fila: FechaSemilla) {
    if (fecha < desde || fecha > hasta) return
    const clave = `${fecha}|${fila.nombre}`
    if (vistos.has(clave)) return
    vistos.add(clave)
    salida.push({ fecha, nombre: fila.nombre, tipo: fila.tipo })
  }
  for (const fila of filas) {
    if (!fila.recurrente) {
      agregar(fila.fecha, fila)
      continue
    }
    const mesDia = fila.fecha.slice(5)
    let cursor = DateTime.fromISO(desde, { zone: "utc" })
    const fin = DateTime.fromISO(hasta, { zone: "utc" })
    while (cursor <= fin) {
      const iso = cursor.toISODate() || ""
      if (iso.slice(5) === mesDia) agregar(iso, fila)
      cursor = cursor.plus({ days: 1 })
    }
  }
  return salida.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.nombre.localeCompare(b.nombre))
}
