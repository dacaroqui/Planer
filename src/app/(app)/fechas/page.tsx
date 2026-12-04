import { DateTime } from "luxon"
import { FechasMes, type FilaFecha } from "@/components/fechas-especiales"
import { expandirFechas } from "@/lib/fechas-especiales"
import { esAdmin } from "@/lib/permissions"
import { ZONE } from "@/lib/time"
import { listarFechas } from "@/server/fechas-especiales"
import { requireActor } from "@/server/session"

export default async function FechasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireActor()
  const params = await searchParams
  const pedido = Array.isArray(params.mes) ? params.mes[0] : params.mes
  const mes = pedido && /^\d{4}-\d{2}$/.test(pedido) ? pedido : DateTime.now().setZone(ZONE).toFormat("yyyy-MM")
  const inicio = DateTime.fromISO(`${mes}-01`, { zone: "utc" })
  const desde = inicio.toISODate() || `${mes}-01`
  const hasta = inicio.endOf("month").toISODate() || desde
  const guardadas = await listarFechas()
  const visibles = expandirFechas(guardadas, desde, hasta)
  const filas: FilaFecha[] = visibles.map((marca) => {
    const propia = guardadas.find((fila) => fila.fecha === marca.fecha && fila.nombre === marca.nombre)
      || guardadas.find((fila) => fila.recurrente && fila.nombre === marca.nombre && fila.fecha.slice(5) === marca.fecha.slice(5))
    return {
      id: propia?.id || marca.fecha + marca.nombre,
      fecha: marca.fecha,
      nombre: marca.nombre,
      tipo: marca.tipo,
      espacio: propia?.espacio || "AMBOS",
      recurrente: propia?.recurrente || false,
      nota: propia?.nota || "",
    }
  })
  const puedeEditar = esAdmin(actor) || actor.memberships.some((item) => item.role === "LIDER")
  return <FechasMes mes={mes} filas={filas} puedeEditar={puedeEditar} />
}
