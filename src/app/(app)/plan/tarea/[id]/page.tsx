import { notFound } from "next/navigation"
import { TareaDetalle } from "@/components/tarea-detalle"
import { PermisoDenegado } from "@/lib/domain"
import { obtenerTareaDetalle } from "@/server/plan-trabajo"
import { requireActor } from "@/server/session"

export default async function PaginaTarea({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor()
  const { id } = await params
  try {
    const tarea = await obtenerTareaDetalle(actor, id)
    if (!tarea) notFound()
    return <TareaDetalle tarea={tarea} actorId={actor.id} actorNombre={actor.name} />
  } catch (error) {
    if (error instanceof PermisoDenegado) notFound()
    throw error
  }
}
