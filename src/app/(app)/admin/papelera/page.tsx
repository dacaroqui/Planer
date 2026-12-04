import { notFound } from "next/navigation"
import { PapeleraLista } from "@/components/papelera-lista"
import { esAdmin } from "@/lib/permissions"
import { listarPapelera } from "@/server/papelera"
import { requireActor } from "@/server/session"

export default async function PapeleraPage() {
  const actor = await requireActor()
  if (!esAdmin(actor)) notFound()
  const items = await listarPapelera(actor)
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-4xl">Papelera</h1>
        <p className="mt-2 text-sm text-muted-foreground">Proyectos y entregables ocultos. Restaurar los vuelve a mostrar, con sus tareas.</p>
      </div>
      <PapeleraLista items={items} />
    </div>
  )
}
