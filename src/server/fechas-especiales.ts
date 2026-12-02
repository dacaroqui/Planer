import { prisma } from "@/lib/prisma"
import { calendarioEspecial, expandirFechas, type EspacioFecha, type FechaSemilla, type TipoFecha } from "@/lib/fechas-especiales"

function iso(fecha: Date) {
  return fecha.toISOString().slice(0, 10)
}

export async function sembrarFechasEspeciales(anios = [2026, 2027]) {
  const filas = calendarioEspecial(anios)
  for (const fila of filas) {
    const fecha = new Date(`${fila.fecha}T12:00:00.000Z`)
    await prisma.fechaEspecial.upsert({
      where: { fecha_nombre_espacio: { fecha, nombre: fila.nombre, espacio: fila.espacio } },
      create: { fecha, nombre: fila.nombre, tipo: fila.tipo, espacio: fila.espacio, recurrente: fila.recurrente, nota: fila.nota },
      update: {},
    })
  }
  return filas.length
}

export async function listarFechas() {
  const filas = await prisma.fechaEspecial.findMany({ orderBy: [{ fecha: "asc" }, { nombre: "asc" }] })
  return filas.map((fila) => ({
    id: fila.id,
    fecha: iso(fila.fecha),
    nombre: fila.nombre,
    tipo: fila.tipo as TipoFecha,
    espacio: fila.espacio as EspacioFecha,
    recurrente: fila.recurrente,
    nota: fila.nota,
  }))
}

export async function marcasEntre(desde: string, hasta: string) {
  const filas = await listarFechas()
  return expandirFechas(filas satisfies FechaSemilla[], desde, hasta)
}

export async function guardarFechaEspecial(input: {
  id?: string
  fecha: string
  nombre: string
  tipo: TipoFecha
  espacio: EspacioFecha
  recurrente: boolean
  nota: string
}) {
  const nombre = input.nombre.trim()
  if (nombre.length < 3) throw new Error("Escriba al menos 3 caracteres.")
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.fecha)) throw new Error("La fecha no es válida.")
  const fecha = new Date(`${input.fecha}T12:00:00.000Z`)
  const data = { fecha, nombre, tipo: input.tipo, espacio: input.espacio, recurrente: input.recurrente, nota: input.nota.trim().slice(0, 160) }
  if (input.id) {
    return prisma.fechaEspecial.update({ where: { id: input.id }, data })
  }
  return prisma.fechaEspecial.create({ data })
}

export async function eliminarFechaEspecial(id: string) {
  await prisma.fechaEspecial.delete({ where: { id } })
}
