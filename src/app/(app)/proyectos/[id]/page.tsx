import Link from "next/link"
import { notFound } from "next/navigation"
import { Barra } from "@/components/barra"
import { EstadoBadge } from "@/components/insignias"
import { TareasPanel } from "@/components/tareas-panel"
import { formatDate } from "@/lib/format"
import { DocumentacionProyecto } from "@/components/documentacion-proyecto"
import { CrearTareasTexto } from "@/components/crear-tareas-texto"
import { puedeCrearProyecto, puedeGestionarTareas, detalleProyecto } from "@/server/proyectos"
import { responsablesDeArea } from "@/server/plan-trabajo"
import { driverEvidencias } from "@/lib/evidencias-almacen"
import { puedeEditarPlan } from "@/lib/plan-trabajo"
import { requireActor } from "@/server/session"
import { prisma } from "@/lib/prisma"
import { TEXTO_AVANCE, tareaVencida } from "@/lib/avance"
import { NombreMiga } from "@/components/migas"
import { ChipEquipo } from "@/components/chip-equipo"
import { EliminarRecurso } from "@/components/eliminar-recurso"
import { esAdmin } from "@/lib/permissions"

const ESTADO = { PLANIFICADO: "Planificado", EN_CURSO: "En curso", EN_PAUSA: "En pausa", CERRADO: "Cerrado" }

export default async function ProyectoDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor()
  const { id } = await params
  const proyecto = await detalleProyecto(actor, id)
  if (!proyecto) notFound()
  const [agentes, entregables, delArea] = await Promise.all([
    prisma.user.findMany({
      where: { active: true, OR: [{ role: "ADMINISTRADOR" }, { areaRoles: { some: { role: { in: ["AGENTE", "LIDER"] } } } }] },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.entregable.findMany({ where: { proyectoId: id }, select: { nombre: true }, orderBy: { orden: "asc" } }),
    responsablesDeArea(proyecto.team),
  ])
  const personasTexto = delArea.map((persona) => ({ id: persona.id, name: persona.name }))
  if (!personasTexto.some((persona) => persona.id === proyecto.leaderId)) personasTexto.unshift({ id: proyecto.leader.id, name: proyecto.leader.name })
  const puede = puedeCrearProyecto(actor) || actor.memberships.some((item) => item.role === "AGENTE" || item.role === "LIDER")
  return (
    <div className="space-y-6">
      <NombreMiga nombre={proyecto.name} />
      <Link href="/proyectos" className="text-sm text-muted-foreground hover:underline">Volver a proyectos</Link>
      <div>
        <p className="text-sm text-muted-foreground">{proyecto.empresa.name} · {ESTADO[proyecto.status]}</p>
        <h1 className="flex flex-wrap items-center gap-3 font-heading text-4xl">{proyecto.name} <ChipEquipo team={proyecto.team} admin={esAdmin(actor)} />{esAdmin(actor) ? <EliminarRecurso tipo="proyecto" id={proyecto.id} nombre={proyecto.name} /> : null}</h1>
        <p className="mt-2 max-w-2xl text-sm">{proyecto.description}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Responsable: {proyecto.leader.name} · {formatDate(proyecto.startsAt)} a {formatDate(proyecto.targetAt)}
        </p>
        <div className="mt-4 flex max-w-md items-center gap-3">
          <Barra porcentaje={proyecto.avance.porcentaje} />
          <span className="text-sm font-medium">{proyecto.avance.porcentaje}%</span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {proyecto.avance.fuente === "vacio" ? "Aún no hay trabajo asociado." : TEXTO_AVANCE}
        </p>
        {puedeEditarPlan(actor, proyecto.team) ? (
          <div className="mt-3">
            <CrearTareasTexto proyectoId={proyecto.id} inicio={proyecto.startsAt.toISOString().slice(0, 10)} fin={proyecto.targetAt.toISOString().slice(0, 10)} personas={personasTexto} entregables={entregables.map((item) => item.nombre)} />
          </div>
        ) : null}
      </div>
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-heading text-2xl">Requerimientos</h2>
        <div className="mt-3 grid gap-2">
          {proyecto.avanceRequerimientos.length === 0 ? <p className="text-sm text-muted-foreground">Ningún requerimiento está asociado.</p> : proyecto.avanceRequerimientos.map((item) => (
            <Link key={item.id} href={`/requerimientos/${item.code}`} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{item.code} · {item.title}</span>
              <span className="flex items-center gap-2"><EstadoBadge status={item.status} /><span>{item.avance.porcentaje}%</span></span>
            </Link>
          ))}
        </div>
      </section>
      <DocumentacionProyecto
        proyectoId={proyecto.id}
        puedeEditar={puedeEditarPlan(actor, proyecto.team)}
        almacen={driverEvidencias()}
        notas={proyecto.notas || ""}
        enlaces={proyecto.enlaces.map((enlace) => ({ id: enlace.id, url: enlace.url, titulo: enlace.titulo || "" }))}
        archivos={proyecto.archivos.map((archivo) => ({ id: archivo.id, nombre: archivo.nombre, size: archivo.size }))}
        tareas={proyecto.tasks.map((tarea) => ({
          id: tarea.id,
          titulo: tarea.title,
          enlaces: tarea.enlaces.map((enlace) => ({ id: enlace.id, url: enlace.url, titulo: enlace.titulo || "" })),
          linkVideo: tarea.contenido?.linkVideo || tarea.linkVideo || "",
          archivos: tarea.adjuntos.map((archivo) => ({ id: archivo.id, nombre: archivo.nombre })),
        }))}
      />
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-heading text-2xl">Tareas del proyecto</h2>
        <div className="mt-3">
          <TareasPanel
            porcentaje={proyecto.avance.porcentaje}
            puede={puede && proyecto.requests.some((item) => puedeGestionarTareas(actor, item.team)) || puedeCrearProyecto(actor)}
            puedeEliminar={actor.isAdmin}
            projectId={proyecto.id}
            agentes={agentes}
            responsableInicial={actor.id}
            tareas={proyecto.tasks.map((tarea) => ({
              id: tarea.id,
              title: tarea.title,
              status: tarea.status,
              dueDate: tarea.dueDate ? tarea.dueDate.toISOString().slice(0, 10) : null,
              fechaInicio: tarea.fechaInicio ? tarea.fechaInicio.toISOString().slice(0, 10) : null,
              assignee: tarea.assignee?.name ?? "Sin responsable",
              assigneeId: tarea.assigneeId,
              parentId: tarea.parentId,
              orden: tarea.orden,
              horasEstimadas: tarea.horasEstimadas == null ? null : Number(tarea.horasEstimadas),
              horasReales: tarea.horasReales == null ? null : Number(tarea.horasReales),
              kpiNombre: tarea.kpiNombre,
              kpiMeta: tarea.kpiMeta == null ? null : Number(tarea.kpiMeta),
              kpiUnidad: tarea.kpiUnidad,
              kpiActual: tarea.kpiActual == null ? null : Number(tarea.kpiActual),
              vencida: tareaVencida(tarea),
            }))}
          />
        </div>
      </section>
    </div>
  )
}
