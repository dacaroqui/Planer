import { InformeVista } from "@/components/informe-vista"
import { puedeVerPlanner } from "@/lib/permissions"
import { armarInforme, armarInformePersona, opcionesSemana, personasDelInforme, resumenPersonasInforme, semanaActual } from "@/server/informe"
import { listarProyectos } from "@/server/proyectos"
import { requireActor } from "@/server/session"

export const dynamic = "force-dynamic"

export default async function InformesPage({ searchParams }: { searchParams: Promise<{ semana?: string; area?: string; proyecto?: string; persona?: string }> }) {
  const actor = await requireActor()
  if (!puedeVerPlanner(actor)) {
    return <p className="text-sm text-[#3d4a63]">No tiene acceso al informe semanal.</p>
  }
  const params = await searchParams
  const corte = semanaActual()
  const semana = params.semana || corte.clave
  const area = params.area || ""
  const proyecto = params.proyecto || ""
  const persona = params.persona || ""
  const filtros = { semana, area: area || undefined, proyectoId: proyecto || undefined }
  const opciones = await personasDelInforme(actor)
  const [proyectos, general, personas] = await Promise.all([
    listarProyectos(actor),
    armarInforme(actor, filtros),
    resumenPersonasInforme(actor, filtros, opciones),
  ])
  const detalle = persona ? await armarInformePersona(actor, { ...filtros, personaId: persona }, opciones) : null
  return (
    <InformeVista
      semana={semana}
      semanas={opcionesSemana(semana)}
      area={area}
      proyecto={proyecto}
      persona={detalle ? persona : ""}
      proyectos={proyectos.map((item) => ({ id: item.id, name: item.name }))}
      opciones={opciones}
      general={general}
      personas={personas}
      detalle={detalle}
      denegado={Boolean(persona) && !detalle}
    />
  )
}
