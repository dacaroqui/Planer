import { DateTime } from "luxon"
import { prisma } from "@/lib/prisma"
import { dondeTareaVisible } from "@/lib/borrados"
import { esTeam, type Actor, type TeamName } from "@/lib/domain"
import { CUMPLIMIENTO_LABEL, TEXTO_CUMPLIMIENTO, cumplimientoFecha, porcentajeEntregable } from "@/lib/entregables"
import { META_LABEL } from "@/lib/objetivos"
import type { InformePdf } from "@/lib/informe-pdf"
import { armarInformePersonaDatos, puedeVerInformePersona, resumenPersona, type ObjetivoCorte, type TareaCorte } from "@/lib/informe-persona"
import { etiquetaArea, textoMedidaKpi, totalesPlan } from "@/lib/plan-trabajo"
import { puedeVerPlanner } from "@/lib/permissions"
import type { PersonaCandidata } from "@/lib/rendimiento"
import { listarProyectos } from "@/server/proyectos"

function rotuloActividad(tarea: { title: string; criterioAceptacion: string | null }) {
  const criterio = tarea.criterioAceptacion?.trim()
  return criterio ? `${tarea.title} — Criterio: ${criterio}` : tarea.title
}

export function semanaActual(ahora = DateTime.now().setZone("America/Bogota")) {
  const lunes = ahora.set({ weekday: 1 }).startOf("day")
  return { clave: lunes.toFormat("kkkk-'W'WW"), desde: lunes, hasta: lunes.plus({ days: 6 }).endOf("day") }
}

export function semanaDe(clave: string | undefined) {
  if (!clave || !/^\d{4}-W\d{2}$/.test(clave)) return semanaActual()
  const [anio, numero] = clave.split("-W")
  const lunes = DateTime.fromObject({ weekYear: Number(anio), weekNumber: Number(numero), weekday: 1 }, { zone: "America/Bogota" }).startOf("day")
  if (!lunes.isValid) return semanaActual()
  return { clave, desde: lunes, hasta: lunes.plus({ days: 6 }).endOf("day") }
}

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

export function rotuloSemana(desde: DateTime, hasta: DateTime) {
  const inicio = MESES_CORTOS[desde.month - 1]
  const fin = MESES_CORTOS[hasta.month - 1]
  const rango = desde.month === hasta.month && desde.year === hasta.year
    ? `${desde.day}–${hasta.day} ${fin} ${hasta.year}`
    : desde.year === hasta.year
      ? `${desde.day} ${inicio}–${hasta.day} ${fin} ${hasta.year}`
      : `${desde.day} ${inicio} ${desde.year}–${hasta.day} ${fin} ${hasta.year}`
  return `Semana ${desde.weekNumber} · ${rango}`
}

export function opcionesSemana(clave: string | undefined, ahora = DateTime.now().setZone("America/Bogota")) {
  const elegida = semanaDe(clave)
  const lunes = semanaActual(ahora).desde
  const opciones = new Map<string, string>()
  for (let i = -4; i <= 20; i += 1) {
    const desde = lunes.minus({ weeks: i })
    const hasta = desde.plus({ days: 6 })
    opciones.set(desde.toFormat("kkkk-'W'WW"), rotuloSemana(desde, hasta))
  }
  if (!opciones.has(elegida.clave)) opciones.set(elegida.clave, rotuloSemana(elegida.desde, elegida.hasta))
  return [...opciones.entries()].map(([valor, rotulo]) => ({ valor, rotulo }))
}

type KpiCorte = { id: string; nombre: string; unidad: string; actual: unknown; meta: unknown; estadoMeta: "EN_LINEA_BASE" | "PROPUESTA" | "APROBADA" }

export function kpisPorAmbito(grupos: { ambito: string; kpis: KpiCorte[] }[]) {
  const vistos = new Set<string>()
  return grupos.flatMap((grupo) => grupo.kpis.filter((kpi) => {
    if (vistos.has(kpi.id)) return false
    vistos.add(kpi.id)
    return true
  }).map((kpi) => ({
    ambito: grupo.ambito,
    nombre: kpi.nombre,
    medida: textoMedidaKpi(kpi.actual == null ? null : Number(kpi.actual), kpi.meta == null ? null : Number(kpi.meta), kpi.unidad),
    estado: kpi.estadoMeta === "EN_LINEA_BASE" ? "En línea base" : META_LABEL[kpi.estadoMeta],
  })))
}

export async function armarInforme(actor: Actor, filtros: { semana?: string; area?: string; proyectoId?: string }): Promise<InformePdf> {
  const corte = semanaDe(filtros.semana)
  const visibles = await listarProyectos(actor)
  const ids = visibles
    .filter((item) => !filtros.area || item.team === filtros.area)
    .filter((item) => !filtros.proyectoId || item.id === filtros.proyectoId)
    .map((item) => item.id)
  const proyectos = await prisma.proyecto.findMany({
    where: { id: { in: ids } },
    include: {
      entregables: { where: { deletedAt: null }, orderBy: { orden: "asc" } },
      tasks: { where: { OR: [{ entregableId: null }, { entregable: { deletedAt: null } }] }, include: { kpiEnlace: true } },
      objetivo: { include: { kpis: true } },
    },
  })
  const areas = [...new Set(proyectos.map((proyecto) => proyecto.team).filter((team): team is NonNullable<typeof team> => Boolean(team)))]
  const kpisArea = areas.length === 0 ? [] : await prisma.kpi.findMany({ where: { area: { in: areas } } })
  const piezas = proyectos.map((proyecto) => {
    const actividades = proyecto.tasks.map((tarea) => ({
      hecha: tarea.status === "HECHA",
      horasEstimadas: Number(tarea.horasEstimadas || 0),
      horasReales: Number(tarea.horasReales || 0),
      parentId: tarea.parentId,
    }))
    const totales = totalesPlan(actividades)
    const raices = proyecto.tasks.filter((tarea) => !tarea.parentId)
    const fecha = proyecto.targetAt.toISOString().slice(0, 10)
    const estado = CUMPLIMIENTO_LABEL[cumplimientoFecha(fecha, totales.cumplimiento, corte.hasta.toISODate() || fecha)]
    const enSemana = (valor: Date | null) => {
      if (!valor) return false
      const instante = DateTime.fromJSDate(valor).setZone("America/Bogota")
      return instante >= corte.desde && instante <= corte.hasta
    }
    const vinculados = proyecto.tasks.flatMap((tarea) => tarea.kpiEnlace ? [tarea.kpiEnlace] : []).filter((kpi, indice, lista) => lista.findIndex((otro) => otro.id === kpi.id) === indice)
    return {
      nombre: proyecto.name,
      area: etiquetaArea(proyecto.team, proyecto.description),
      porcentaje: totales.cumplimiento,
      estado,
      horasEstimadas: totales.estimadas,
      horasReales: totales.reales,
      entregables: proyecto.entregables.map((entregable) => {
        const suyas = raices.filter((tarea) => tarea.entregableId === entregable.id)
        const avance = porcentajeEntregable(suyas.map((tarea) => ({ hecha: tarea.status === "HECHA" })))
        const dia = entregable.fechaCompromiso?.toISOString().slice(0, 10) || null
        return { nombre: entregable.nombre, porcentaje: avance, estado: CUMPLIMIENTO_LABEL[cumplimientoFecha(dia, avance, corte.hasta.toISODate() || fecha)], fecha: dia || "" }
      }),
      hechasSemana: proyecto.tasks.filter((tarea) => tarea.status === "HECHA" && enSemana(tarea.completedAt)).map(rotuloActividad),
      planeadas: proyecto.tasks.filter((tarea) => enSemana(tarea.dueDate)).map(rotuloActividad),
      vencidas: proyecto.tasks.filter((tarea) => tarea.status !== "HECHA" && tarea.dueDate && tarea.dueDate < corte.desde.toJSDate()).map(rotuloActividad),
      kpisVinculados: vinculados.map((kpi) => ({
        nombre: kpi.nombre,
        medida: textoMedidaKpi(kpi.actual == null ? null : Number(kpi.actual), kpi.meta == null ? null : Number(kpi.meta), kpi.unidad),
      })),
    }
  })
  const corteFilas = proyectos.flatMap((proyecto) => proyecto.tasks.map((tarea) => ({
    hecha: tarea.status === "HECHA",
    horasEstimadas: Number(tarea.horasEstimadas || 0),
    horasReales: Number(tarea.horasReales || 0),
    parentId: tarea.parentId,
  })))
  const general = totalesPlan(corteFilas)
  const estados = piezas.map((item) => item.estado)
  const kpis = kpisPorAmbito([
    ...proyectos.filter((proyecto) => proyecto.objetivo).map((proyecto) => ({ ambito: proyecto.objetivo?.titulo || proyecto.name, kpis: proyecto.objetivo?.kpis ?? [] })),
    ...areas.map((area) => ({ ambito: etiquetaArea(area, ""), kpis: kpisArea.filter((kpi) => kpi.area === area) })),
  ])
  return {
    semana: corte.clave,
    rotulo: rotuloSemana(corte.desde, corte.hasta),
    desde: corte.desde.toFormat("dd/MM/yyyy"),
    hasta: corte.hasta.toFormat("dd/MM/yyyy"),
    formula: TEXTO_CUMPLIMIENTO,
    cumplimiento: general.cumplimiento,
    aTiempo: estados.filter((item) => item === "A tiempo").length,
    enRiesgo: estados.filter((item) => item === "En riesgo").length,
    vencidos: estados.filter((item) => item === "Vencido").length,
    proyectos: piezas,
    kpis,
  }
}

function diaBogota(valor: Date | null) {
  if (!valor) return null
  return DateTime.fromJSDate(valor).setZone("America/Bogota").toISODate()
}

function numero(valor: unknown) {
  if (valor == null) return null
  const cantidad = Number(valor)
  return Number.isFinite(cantidad) ? cantidad : null
}

function candidataDe(usuario: { id: string; role: string; areaRoles: { team: string; role: string }[] }): PersonaCandidata {
  const roles: PersonaCandidata["roles"] = []
  if (usuario.role === "ADMINISTRADOR") roles.push("ADMINISTRADOR")
  for (const item of usuario.areaRoles) {
    if (item.role === "AGENTE" || item.role === "LIDER") roles.push(item.role)
  }
  return {
    id: usuario.id,
    roles,
    teams: usuario.areaRoles.map((item) => item.team).filter((team): team is TeamName => esTeam(team)),
  }
}

export async function personasDelInforme(actor: Actor) {
  if (!puedeVerPlanner(actor)) return []
  const usuarios = await prisma.user.findMany({
    where: {
      active: true,
      deactivatedAt: null,
      OR: [{ role: "ADMINISTRADOR" }, { areaRoles: { some: { role: { in: ["AGENTE", "LIDER"] } } } }],
    },
    select: { id: true, name: true, role: true, areaRoles: { select: { team: true, role: true } } },
    orderBy: { name: "asc" },
  })
  return usuarios.flatMap((usuario) => {
    const candidata = candidataDe(usuario)
    if (!puedeVerInformePersona(actor, candidata)) return []
    return [{ id: usuario.id, nombre: usuario.name }]
  })
}

async function tareasDelInforme(actor: Actor, filtros: { semana?: string; area?: string; proyectoId?: string }) {
  const corte = semanaDe(filtros.semana)
  const visibles = await listarProyectos(actor)
  const ids = visibles
    .filter((item) => !filtros.area || item.team === filtros.area)
    .filter((item) => !filtros.proyectoId || item.id === filtros.proyectoId)
    .map((item) => item.id)
  const filas = ids.length === 0 ? [] : await prisma.tarea.findMany({
    where: { projectId: { in: ids }, ...dondeTareaVisible },
    include: {
      assignee: { select: { id: true } },
      asignados: { select: { userId: true } },
      project: { select: { name: true, objetivo: { select: { id: true, titulo: true, kpis: { select: { nombre: true, actual: true, meta: true, unidad: true } } } } } },
      entregable: { select: { nombre: true } },
      kpiEnlace: { select: { nombre: true, actual: true, meta: true, unidad: true } },
      contenido: true,
    },
    orderBy: { title: "asc" },
  })
  const tareas: TareaCorte[] = filas.map((tarea) => {
    const kpi = tarea.kpiEnlace
    const nombreKpi = kpi?.nombre || tarea.kpiNombre || ""
    return {
      id: tarea.id,
      titulo: tarea.title,
      estado: tarea.status,
      hecha: tarea.status === "HECHA",
      vence: diaBogota(tarea.dueDate),
      cerrada: diaBogota(tarea.completedAt),
      urgencia: tarea.urgencia,
      proyecto: tarea.project?.name || "Sin proyecto",
      objetivoId: tarea.project?.objetivo?.id ?? null,
      objetivo: tarea.project?.objetivo?.titulo ?? null,
      entregable: tarea.entregable?.nombre ?? null,
      kpiNombre: nombreKpi.trim() ? nombreKpi : null,
      kpiActual: numero(kpi?.actual ?? tarea.kpiActual),
      kpiMeta: numero(kpi?.meta ?? tarea.kpiMeta),
      kpiUnidad: kpi?.unidad || tarea.kpiUnidad || "",
      personas: [...new Set([tarea.assignee?.id, ...tarea.asignados.map((item) => item.userId)].filter((id): id is string => Boolean(id)))],
      pieza: tarea.contenido && !tarea.contenido.archivada ? {
        codigo: tarea.contenido.codigo,
        frente: tarea.contenido.frente,
        tipo: tarea.contenido.tipo,
        canal: tarea.contenido.canal,
        fechaEntrega: diaBogota(tarea.contenido.fechaEntrega) || "",
        fechaPublicacion: diaBogota(tarea.contenido.fechaPublicacion),
      } : null,
    }
  })
  const objetivos: ObjetivoCorte[] = []
  for (const tarea of filas) {
    const objetivo = tarea.project?.objetivo
    if (!objetivo || objetivos.some((item) => item.id === objetivo.id)) continue
    objetivos.push({
      id: objetivo.id,
      titulo: objetivo.titulo,
      kpis: objetivo.kpis.map((kpi) => ({ nombre: kpi.nombre, actual: numero(kpi.actual), meta: numero(kpi.meta), unidad: kpi.unidad })),
    })
  }
  return { corte, tareas, objetivos }
}

export async function resumenPersonasInforme(actor: Actor, filtros: { semana?: string; area?: string; proyectoId?: string }, personas?: { id: string; nombre: string }[]) {
  const lista = personas ?? await personasDelInforme(actor)
  if (lista.length === 0) return []
  const { corte, tareas } = await tareasDelInforme(actor, filtros)
  const hoy = DateTime.now().setZone("America/Bogota").toISODate() || corte.desde.toISODate() || ""
  const rango = { desde: corte.desde.toISODate() || "", hasta: corte.hasta.toISODate() || "" }
  return lista.map((persona) => ({ ...persona, ...resumenPersona(tareas, persona.id, rango, hoy) }))
    .filter((persona) => {
      const actividad = persona.termino + persona.curso + persona.vencido + persona.proximo > 0
      return actividad || (persona.id === actor.id && !actor.isAdmin)
    })
    .sort((a, b) => b.vencido - a.vencido || a.nombre.localeCompare(b.nombre, "es"))
}

export async function armarInformePersona(actor: Actor, filtros: { semana?: string; area?: string; proyectoId?: string; personaId: string }, personas?: { id: string; nombre: string }[]) {
  const lista = personas ?? await personasDelInforme(actor)
  const persona = lista.find((item) => item.id === filtros.personaId)
  if (!persona) return null
  const { corte, tareas, objetivos } = await tareasDelInforme(actor, filtros)
  const hoy = DateTime.now().setZone("America/Bogota").toISODate() || corte.desde.toISODate() || ""
  const rango = { desde: corte.desde.toISODate() || "", hasta: corte.hasta.toISODate() || "" }
  return {
    id: persona.id,
    nombre: persona.nombre,
    semana: corte.clave,
    rotulo: rotuloSemana(corte.desde, corte.hasta),
    desde: corte.desde.toFormat("dd/MM/yyyy"),
    hasta: corte.hasta.toFormat("dd/MM/yyyy"),
    ...armarInformePersonaDatos(tareas.filter((tarea) => tarea.personas.includes(persona.id)), objetivos, rango, hoy),
  }
}
