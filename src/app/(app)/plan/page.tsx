import { PlanTrabajo } from "@/components/plan-trabajo"
import { esEspacio, TEAMS, TEAM_LABEL } from "@/lib/domain"
import { etiquetaArea, puedeCrearEnPlan, puedeEditarPlan } from "@/lib/plan-trabajo"
import { esAdmin } from "@/lib/permissions"
import { prisma } from "@/lib/prisma"
import { listarProyectos, puedeCrearProyecto } from "@/server/proyectos"
import { listarContenidos, listarEntregables, listarOrdenEquipos, listarPlan, personasParaFiltro } from "@/server/plan-trabajo"
import { horariosDe } from "@/server/horario"
import { marcasEntre } from "@/server/fechas-especiales"
import { requireActor } from "@/server/session"

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ q?: string; area?: string; persona?: string; estado?: string; proyecto?: string; sinAsignar?: string; bloqueadas?: string; urgencia?: string; vista?: string }> }) {
  const actor = await requireActor()
  const consulta = await searchParams
  const [proyectos, filas, gente, empresas, entregables, contenidos, agendas, marcas, ordenEquipos] = await Promise.all([
    listarProyectos(actor),
    listarPlan(actor),
    personasParaFiltro(),
    prisma.empresa.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    listarEntregables(actor),
    listarContenidos(actor),
    horariosDe(),
    marcasEntre("2026-01-01", "2028-12-31"),
    listarOrdenEquipos(),
  ])
  const empresa = empresas.find((item) => esEspacio(item.name)) ?? empresas[0]
  const proyectoContenido = proyectos.find((item) => /contenido/i.test(item.name))
    || proyectos.find((item) => contenidos.some((fila) => fila.proyectoId === item.id))
    || proyectos[0]
  return (
    <div className="space-y-4">
      <PlanTrabajo
        consulta={consulta}
        filas={filas}
        proyectos={proyectos.map((item) => ({
          id: item.id,
          name: item.name,
          team: item.team,
          area: etiquetaArea(item.team, item.description),
          inicio: item.startsAt.toISOString().slice(0, 10),
          fin: item.targetAt.toISOString().slice(0, 10),
          puedeEditar: puedeEditarPlan(actor, item.team),
          puedeCrear: puedeCrearEnPlan(actor, item.team),
        }))}
        responsables={gente.map((persona) => ({
          id: persona.id,
          name: persona.name,
          teams: persona.teams,
          horario: agendas[persona.id] || [],
        }))}
        esAdmin={esAdmin(actor)}
        actorNombre={actor.name}
        equipoPropio={actor.memberships.find((item) => item.role === "LIDER" || item.role === "AGENTE")?.team ?? actor.team ?? "DESARROLLO"}
        equiposActor={actor.memberships.filter((item) => item.role === "LIDER" || item.role === "AGENTE").map((item) => item.team)}
        puedeCrear={puedeCrearProyecto(actor)}
        ordenEquipos={ordenEquipos}
        empresaId={empresa?.id ?? ""}
        equipos={TEAMS.map((team) => ({ value: team, label: TEAM_LABEL[team] }))}
        actorId={actor.id}
        contenidos={contenidos}
        marcas={marcas}
        proyectoContenidoId={proyectoContenido?.id || ""}
        puedeAgregar={Boolean(proyectoContenido)}
        entregables={entregables.map((item) => ({
          id: item.id,
          proyectoId: item.proyectoId,
          nombre: item.nombre,
          fecha: item.fechaCompromiso ? item.fechaCompromiso.toISOString().slice(0, 10) : null,
          inicio: item.fechaInicio ? item.fechaInicio.toISOString().slice(0, 10) : null,
          orden: item.orden,
          observaciones: item.observaciones.map((nota) => ({ id: nota.id, autorId: nota.autorId, autor: nota.autor.name, cuerpo: nota.cuerpo, createdAt: nota.createdAt.toISOString() })),
          enlaces: item.enlaces.map((enlace) => ({ id: enlace.id, url: enlace.url, titulo: enlace.titulo || "", creadoPorId: enlace.creadoPorId, createdAt: enlace.createdAt.toISOString() })),
        }))}
      />
    </div>
  )
}
