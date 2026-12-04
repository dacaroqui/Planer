import { EditorRuteo } from "@/components/ruteo-empresa"
import { puedeAdministrar } from "@/lib/permissions"
import { listarRuteoAdmin } from "@/server/ruteo-empresa"
import { requireActor } from "@/server/session"

export default async function RuteoPage() {
  const actor = await requireActor()
  if (!puedeAdministrar(actor)) {
    return (
      <div className="max-w-xl">
        <h1 className="font-heading text-4xl">Ruteo por empresa</h1>
        <p className="mt-3 text-sm text-muted-foreground">Esta sección es solo para el administrador.</p>
      </div>
    )
  }
  const datos = await listarRuteoAdmin()
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-4xl">Ruteo por empresa</h1>
        <p className="mt-2 text-sm text-muted-foreground">Al radicar una solicitud de esa empresa, llega a estas personas. El primero es el responsable principal.</p>
      </div>
      <EditorRuteo empresas={datos.empresas} personas={datos.personas} inicial={datos.inicial} />
    </div>
  )
}
