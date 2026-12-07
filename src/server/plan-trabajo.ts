import { appBaseUrl, createEmailProvider } from "@/lib/email"
import { correoAsignacionHabilitado } from "@/lib/correo-asignacion"
import { prisma } from "@/lib/prisma"
import { DatoPersonalError, pareceDatoPersonal } from "@/lib/datos-personales"
import { DomainError, PermisoDenegado, esTeam, type Actor, type TeamName } from "@/lib/domain"
import { MENSAJE_LINK_VIDEO, linkVideoValido, urlPublica, VIDEOS_POR_DIA } from "@/lib/contenidos"
import { esAdmin } from "@/lib/permissions"
import {
  deduplicarPersonas,
  etiquetaPersona,
  presentarTarea,
  puedeComentarTarea,
  puedeCrearEnPlan,
  puedeEditarPlan,
  puedeEditarTareaPropia,
  puedeEliminarActividad,
  puedeMarcarTarea,
  puedeRegistrarAvance,
  responsableInicial,
  textoKpi,
  transicionTareaValida,
  type EstadoTareaPlan,
  type FilaPlan,
} from "@/lib/plan-trabajo"
import { cabecerasEml, motivoEvidencia, nombreEvidencia, puedeBorrarEvidencia } from "@/lib/evidencias"
import { puedeEliminarAdjunto } from "@/lib/adjuntos-permitidos"
import { MENSAJE_SIN_ALMACEN, driverEvidencias, obtenerAlmacenEvidencias } from "@/lib/evidencias-almacen"
import { AdjuntosNoConfigurados } from "@/lib/adjuntos-errores"
import { borrarItemOneDrive, onedriveConfigurado } from "@/lib/onedrive-graph"
import { diferenciasTarea, fotoTarea as fotoCampos } from "@/lib/tarea-historial"
import { esUrgencia } from "@/lib/urgencia"
import { crearKpiEnObjetivo, guardarKpi } from "@/server/objetivos"
import { guardarProyecto, guardarTarea, listarProyectos, puedeCrearProyecto, puedeVerProyecto } from "@/server/proyectos"
import { idsDelEquipo } from "@/server/equipo"
import { sincronizarAsignados } from "@/server/asignados"
import { proyectoDelEquipo, tareaDeEquipo } from "@/lib/equipo-vista"
import { ordenDeEquipos } from "@/lib/equipo-seccion"
import { dondeTareaVisible } from "@/lib/borrados"
import { randomUUID } from "node:crypto"

function permisoDe(team: string | null, asignados: { userId: string }[], assigneeId: string | null, createdById: string | null) {
  return {
    team,
    assigneeIds: [...new Set(asignados.map((item) => item.userId).concat(assigneeId ? [assigneeId] : []))],
    createdById,
  }
}

async function anotarHistorial(tareaId: string, usuarioId: string, cambios: { campo: string; valorAnterior: string; valorNuevo: string }[]) {
  if (cambios.length === 0) return
  await prisma.tareaHistorial.createMany({
    data: cambios.map((cambio) => ({ tareaId, usuarioId, campo: cambio.campo, valorAnterior: cambio.valorAnterior, valorNuevo: cambio.valorNuevo })),
  })
}

export async function listarPlan(actor: Actor): Promise<FilaPlan[]> {
  const gente = await idsDelEquipo(actor)
  const proyectos = await listarProyectos(actor, undefined, gente)
  if (proyectos.length === 0) return []
  const completos = proyectos.filter((proyecto) => proyectoDelEquipo(actor, proyecto.team)).map((proyecto) => proyecto.id)
  const parciales = proyectos.filter((proyecto) => !proyectoDelEquipo(actor, proyecto.team)).map((proyecto) => proyecto.id)
  const companeros = [...gente]
  const tareas = await prisma.tarea.findMany({
    where: {
      AND: [
        {
          OR: [
            ...(completos.length ? [{ projectId: { in: completos } }] : []),
            ...(parciales.length ? [{ projectId: { in: parciales }, OR: [{ assigneeId: { in: companeros } }, { createdById: { in: companeros } }, { asignados: { some: { userId: { in: companeros } } } }] }] : []),
            { assigneeId: actor.id, projectId: { not: null } },
            { asignados: { some: { userId: actor.id } }, projectId: { not: null } },
          ],
        },
        { OR: [{ contenido: { is: null } }, { contenido: { is: { archivada: false } } }] },
      ],
    },
    include: {
      assignee: { select: { id: true, name: true } },
      asignados: { orderBy: { orden: "asc" }, select: { userId: true, user: { select: { id: true, name: true } } } },
      contenido: { select: { id: true } },
      _count: { select: { adjuntos: true } },
      observaciones: { include: { autor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
      enlaces: { orderBy: { createdAt: "asc" } },
      kpiEnlace: { select: { id: true, nombre: true, actual: true, meta: true, unidad: true } },
      project: { include: { objetivo: { include: { kpis: { select: { id: true, nombre: true, actual: true, meta: true, unidad: true } } } } } },
    },
    orderBy: [{ project: { orden: "asc" } }, { project: { name: "asc" } }, { orden: "asc" }, { createdAt: "asc" }],
  })
  const deArea = await prisma.kpi.findMany({
    where: { area: { not: null } },
    select: { id: true, nombre: true, actual: true, meta: true, unidad: true, area: true },
  })
  return tareas.flatMap((tarea) => {
    if (!tarea.project) return []
    return [presentarTarea({
      id: tarea.id,
      title: tarea.title,
      participantes: tarea.participantes,
      bloqueo: tarea.bloqueo,
      notaRol: tarea.notaRol,
      status: tarea.status,
      dueDate: tarea.dueDate,
      fechaInicio: tarea.fechaInicio,
      assigneeId: tarea.assigneeId,
      assigneeName: tarea.assignee?.name ?? null,
      asignados: tarea.asignados.map((item) => ({ id: item.user.id, name: item.user.name })),
      proyectoId: tarea.project.id,
      proyecto: tarea.project.name,
      team: tarea.project.team,
      description: tarea.project.description,
      startsAt: tarea.project.startsAt,
      targetAt: tarea.project.targetAt,
      horasEstimadas: tarea.horasEstimadas,
      horasReales: tarea.horasReales,
      kpiNombre: tarea.kpiNombre,
      kpiMeta: tarea.kpiMeta,
      kpiUnidad: tarea.kpiUnidad,
      kpiActual: tarea.kpiActual,
      kpiOperacion: tarea.kpiOperacion,
      kpiOperacionMeta: tarea.kpiOperacionMeta,
      kpiOperacionUnidad: tarea.kpiOperacionUnidad,
      kpiOperacionActual: tarea.kpiOperacionActual,
      kpiId: tarea.kpiId,
      kpisDisponibles: [
        ...(tarea.kpiEnlace ? [{ id: tarea.kpiEnlace.id, nombre: tarea.kpiEnlace.nombre, actual: tarea.kpiEnlace.actual, meta: tarea.kpiEnlace.meta, unidad: tarea.kpiEnlace.unidad, origen: "objetivo" as const }] : []),
        ...(tarea.project.objetivo?.kpis ?? []).map((item) => ({ id: item.id, nombre: item.nombre, actual: item.actual, meta: item.meta, unidad: item.unidad, origen: "objetivo" as const })),
        ...deArea.filter((item) => item.area === tarea.project?.team).map((item) => ({ id: item.id, nombre: item.nombre, actual: item.actual, meta: item.meta, unidad: item.unidad, origen: "area" as const })),
      ].filter((item, indice, lista) => lista.findIndex((otro) => otro.id === item.id) === indice).map((item) => ({
        id: item.id,
        nombre: item.nombre,
        actual: item.actual == null ? null : Number(item.actual),
        meta: item.meta == null ? null : Number(item.meta),
        unidad: item.unidad,
        origen: item.origen,
      })),
      entregableId: tarea.entregableId,
      parentId: tarea.parentId,
      orden: tarea.orden,
      puedeEditar: puedeEditarTareaPropia(actor, permisoDe(tarea.project.team, tarea.asignados, tarea.assigneeId, tarea.createdById)),
      puedeComentar: puedeComentarTarea(actor, permisoDe(tarea.project.team, tarea.asignados, tarea.assigneeId, tarea.createdById), gente),
      puedeCrear: puedeCrearEnPlan(actor, tarea.project.team),
      puedeMarcar: puedeMarcarTarea(actor, permisoDe(tarea.project.team, tarea.asignados, tarea.assigneeId, tarea.createdById)),
      puedeRegistrar: puedeRegistrarAvance(actor.id, tarea.asignados.map((item) => item.userId).concat(tarea.assigneeId ? [tarea.assigneeId] : []), puedeEditarPlan(actor, tarea.project.team)),
      puedeEliminar: puedeEliminarActividad(actor, tarea.project.team, tarea.createdById),
      createdById: tarea.createdById,
      observaciones: tarea.observaciones.map((nota) => ({ id: nota.id, autorId: nota.autorId, autor: nota.autor.name, cuerpo: nota.cuerpo, createdAt: nota.createdAt.toISOString() })),
      enlaces: tarea.enlaces.map((enlace) => ({ id: enlace.id, url: enlace.url, titulo: enlace.titulo || "", creadoPorId: enlace.creadoPorId, createdAt: enlace.createdAt.toISOString() })),
      criterioAceptacion: tarea.criterioAceptacion || "",
      responsablePendienteEmail: tarea.responsablePendienteEmail,
      responsablePendienteNombre: tarea.responsablePendienteNombre,
      esContenido: Boolean(tarea.contenido),
      adjuntos: tarea._count.adjuntos,
      urgencia: tarea.urgencia,
    })]
  })
}

async function proyectoVisible(actor: Actor, proyectoId: string, gente?: Set<string>) {
  const companeros = gente ?? await idsDelEquipo(actor)
  const visibles = await listarProyectos(actor, undefined, companeros)
  const proyecto = visibles.find((item) => item.id === proyectoId)
  if (proyecto) return proyecto
  const propia = await prisma.tarea.findFirst({
    where: { projectId: proyectoId, OR: [{ assigneeId: { in: [...companeros] } }, { createdById: { in: [...companeros] } }, { asignados: { some: { userId: { in: [...companeros] } } } }] },
    include: { project: true, asignados: { select: { userId: true } } },
  })
  if (!propia?.project || !puedeVerProyecto(actor, { team: propia.project.team, tasks: [{ assigneeId: propia.assigneeId, createdById: propia.createdById, asignados: propia.asignados }] }, companeros)) {
    throw new PermisoDenegado("No puede ver este proyecto.")
  }
  return propia.project
}

async function avisar(userIds: string[], frase: string, href: string) {
  const destino = await prisma.user.findMany({
    where: { id: { in: userIds }, active: true, deactivatedAt: null },
    select: { id: true, name: true, email: true },
  })
  const correo = correoAsignacionHabilitado()
  for (const persona of destino) {
    const texto = `${persona.name}, ${frase}`
    await prisma.notification.create({
      data: { userId: persona.id, subject: texto, body: texto, href, dedupeKey: `plan-${persona.id}-${Date.now()}` },
    })
    if (!correo) continue
    try {
      await createEmailProvider().send({ to: persona.email, subject: texto, text: `${texto}\n${appBaseUrl()}${href}` })
    } catch (error) {
      console.error("[correo] No se pudo enviar", persona.email, error)
    }
  }
}

export async function crearActividadPlan(actor: Actor, input: {
  proyectoId: string
  titulo: string
  assigneeId?: string | null
  participantes?: string | null
  fechaInicio?: string | null
  fechaFin?: string | null
  horasEstimadas?: string | null
  kpiNombre?: string | null
  kpiMeta?: string | null
  kpiUnidad?: string | null
  kpiActual?: string | null
  kpiOperacion?: string | null
  kpiOperacionMeta?: string | null
  kpiOperacionUnidad?: string | null
  bloqueo?: string | null
  entregableId?: string | null
  parentId?: string | null
}) {
  const proyecto = await proyectoVisible(actor, input.proyectoId)
  if (!puedeCrearEnPlan(actor, proyecto.team)) throw new PermisoDenegado("No puede crear tareas en este proyecto.")
  const asigna = puedeEditarPlan(actor, proyecto.team)
  const responsable = responsableInicial(actor.id, asigna, input.assigneeId)
  const tope = await prisma.tarea.aggregate({ where: { projectId: proyecto.id, parentId: input.parentId || null }, _max: { orden: true } })
  const tarea = await guardarTarea(actor, {
    title: input.titulo,
    status: "PENDIENTE",
    assigneeId: responsable,
    projectId: proyecto.id,
    dueDate: input.fechaFin,
    fechaInicio: input.fechaInicio,
    horasEstimadas: input.horasEstimadas,
    participantes: input.participantes,
    bloqueo: input.bloqueo,
    kpiNombre: input.kpiNombre,
    kpiMeta: input.kpiMeta,
    kpiUnidad: input.kpiUnidad,
    kpiActual: input.kpiActual,
    kpiOperacion: input.kpiOperacion,
    kpiOperacionMeta: input.kpiOperacionMeta,
    kpiOperacionUnidad: input.kpiOperacionUnidad,
    parentId: input.parentId || null,
    desdePlan: true,
  })
  await prisma.tarea.update({ where: { id: tarea.id }, data: { orden: (tope._max.orden ?? -1) + 1, ...(input.entregableId ? { entregableId: input.entregableId } : {}), ...(input.parentId ? { parentId: input.parentId } : {}) } })
  await anotarHistorial(tarea.id, actor.id, [{ campo: "creacion", valorAnterior: "", valorNuevo: input.titulo.trim() }])
  if (responsable) await sincronizarAsignados(tarea.id, [responsable])
  if (!responsable && proyecto.team) {
    const lideres = await prisma.areaRole.findMany({
      where: { team: proyecto.team, role: "LIDER", user: { active: true, deactivatedAt: null } },
      select: { userId: true },
    })
    const ids = lideres.map((item) => item.userId).filter((id) => id !== actor.id)
    if (ids.length) await avisar(ids, `${actor.name} agregó «${input.titulo.trim()}» en ${proyecto.name} sin responsable.`, `/plan`)
  }
  return tarea
}

export async function crearProyectoPlan(actor: Actor, input: { name: string; team: string; startsAt: string; targetAt: string; empresaId: string }) {
  if (!puedeCrearProyecto(actor)) throw new PermisoDenegado("Solo un líder o un administrador crea proyectos desde el plan.")
  if (!esTeam(input.team)) throw new DomainError("Elija el área.")
  const tope = await prisma.proyecto.aggregate({ _max: { orden: true } })
  const creado = await guardarProyecto(actor, {
    empresaId: input.empresaId,
    name: input.name,
    description: "",
    leaderId: actor.id,
    startsAt: input.startsAt,
    targetAt: input.targetAt,
    status: "EN_CURSO",
    team: input.team,
  })
  await prisma.proyecto.update({ where: { id: creado.id }, data: { orden: (tope._max.orden ?? -1) + 1 } })
  return creado
}

export async function reordenarProyectos(actor: Actor, input: { ids: string[]; movidoId: string }) {
  const movido = await prisma.proyecto.findUnique({ where: { id: input.movidoId } })
  if (!movido) throw new DomainError("El proyecto no existe.")
  if (!puedeEditarPlan(actor, movido.team)) throw new PermisoDenegado("Solo el líder del área o un administrador ordena los proyectos.")
  const todos = await prisma.proyecto.findMany({ orderBy: [{ orden: "asc" }, { name: "asc" }], select: { id: true } })
  const visibles = new Set(input.ids)
  const cola = input.ids.filter((id) => todos.some((item) => item.id === id))
  const mezcla = todos.map((item) => (visibles.has(item.id) ? cola.shift() || item.id : item.id))
  await prisma.$transaction(mezcla.map((id, orden) => prisma.proyecto.update({ where: { id }, data: { orden } })))
  return mezcla
}

export async function listarOrdenEquipos() {
  const filas = await prisma.ordenEquipo.findMany({ orderBy: { orden: "asc" } })
  return ordenDeEquipos(filas.map((fila) => fila.team))
}

export async function reordenarEquipos(actor: Actor, ids: string[]) {
  if (!puedeCrearProyecto(actor)) throw new PermisoDenegado("Solo un líder o un administrador ordena los equipos.")
  const orden = ordenDeEquipos(ids)
  await prisma.$transaction(orden.map((team, posicion) => prisma.ordenEquipo.upsert({
    where: { team },
    create: { team, orden: posicion },
    update: { orden: posicion },
  })))
  return orden
}

export async function personasParaFiltro() {
  const usuarios = await prisma.user.findMany({
    where: {
      OR: [
        { active: true, deactivatedAt: null, OR: [{ role: "ADMINISTRADOR" }, { areaRoles: { some: { role: { in: ["AGENTE", "LIDER"] } } } }] },
        { passwordHash: null, OR: [{ assignedTasks: { some: {} } }, { asignaciones: { some: {} } }], AND: [{ OR: [{ active: false }, { deactivatedAt: { not: null } }] }] },
      ],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, active: true, deactivatedAt: true, passwordHash: true, areaRoles: { select: { team: true } }, _count: { select: { assignedTasks: true, asignaciones: true } } },
  })
  return deduplicarPersonas(usuarios.flatMap((usuario) => {
    const nombre = etiquetaPersona({ name: usuario.name, active: usuario.active, deactivatedAt: usuario.deactivatedAt, tieneClave: Boolean(usuario.passwordHash), tareas: usuario._count.assignedTasks + usuario._count.asignaciones })
    if (!nombre) return []
    return [{ id: usuario.id, name: nombre, teams: usuario.areaRoles.map((rol) => rol.team), sinActivar: nombre.endsWith("(sin activar)") }]
  }))
}

export async function responsablesDeArea(team: TeamName | null) {
  return prisma.user.findMany({
    where: {
      active: true,
      deactivatedAt: null,
      ...(team
        ? { areaRoles: { some: { team, role: { in: ["AGENTE", "LIDER"] } } } }
        : { OR: [{ role: "ADMINISTRADOR" }, { areaRoles: { some: { role: { in: ["AGENTE", "LIDER"] } } } }] }),
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, areaRoles: { select: { team: true } } },
  })
}

export async function editarFilaPlan(
  actor: Actor,
  input: {
    id: string
    status?: EstadoTareaPlan
    assigneeId?: string | null
    assigneeIds?: string[] | null
    bloqueo?: string | null
    participantes?: string | null
    fechaInicio?: string | null
    fechaFin?: string | null
    horasEstimadas?: string | null
    horasReales?: string | null
    kpiNombre?: string | null
    kpiMeta?: string | null
    kpiUnidad?: string | null
    kpiActual?: string | null
    kpiOperacion?: string | null
    kpiOperacionMeta?: string | null
    kpiOperacionUnidad?: string | null
    kpiOperacionActual?: string | null
    soloAvance?: boolean
    title?: string
    projectId?: string
    parentId?: string | null
    criterioAceptacion?: string | null
    urgencia?: string | null
  },
) {
  const tarea = await prisma.tarea.findUnique({
    where: { id: input.id },
    include: { project: true, assignee: { select: { name: true } }, asignados: { select: { userId: true } }, entregable: { select: { nombre: true } }, contenido: { select: { linkVideo: true } } },
  })
  if (!tarea?.projectId || !tarea.project) throw new DomainError("La tarea no está en un proyecto del plan.")
  await proyectoVisible(actor, tarea.projectId)
  let projectId = tarea.projectId
  if (input.projectId && input.projectId !== tarea.projectId) {
    const destino = await proyectoVisible(actor, input.projectId)
    if (!puedeEditarPlan(actor, destino.team)) throw new PermisoDenegado("Solo el líder del área de destino mueve la actividad.")
    projectId = destino.id
  }
  const permiso = permisoDe(tarea.project.team, tarea.asignados, tarea.assigneeId, tarea.createdById)
  const lider = puedeEditarPlan(actor, tarea.project.team)
  const propia = puedeEditarTareaPropia(actor, permiso)
  if (!lider && !propia) throw new PermisoDenegado("Solo el líder del área, un administrador o quien tiene la tarea edita el plan.")
  if (!lider) {
    const mueveProyecto = input.projectId !== undefined && input.projectId !== tarea.projectId
    const muevePadre = input.parentId !== undefined && (input.parentId || null) !== (tarea.parentId || null)
    if (input.bloqueo !== undefined || input.participantes !== undefined || mueveProyecto || muevePadre) {
      throw new PermisoDenegado("Solo el líder del área o un administrador mueve la actividad.")
    }
  }
  if (input.status && !transicionTareaValida(tarea.status, input.status)) {
    throw new DomainError("Ese cambio de estado no está permitido.")
  }
  if (input.status === "HECHA" && tarea.status !== "HECHA" && tarea.contenido && !linkVideoValido(tarea.contenido.linkVideo || tarea.linkVideo || "")) {
    throw new DomainError(MENSAJE_LINK_VIDEO)
  }
  const antes = fotoCampos({
    title: tarea.title,
    status: tarea.status,
    responsable: tarea.assignee?.name,
    fechaInicio: tarea.fechaInicio,
    dueDate: tarea.dueDate,
    entregable: tarea.entregable?.nombre,
    criterioAceptacion: tarea.criterioAceptacion,
    kpiExito: textoKpi({ kpiNombre: tarea.kpiNombre || "", kpiActual: tarea.kpiActual == null ? null : Number(tarea.kpiActual), kpiMeta: tarea.kpiMeta == null ? null : Number(tarea.kpiMeta), kpiUnidad: tarea.kpiUnidad || "" }),
    kpiOperacion: textoKpi({ kpiNombre: tarea.kpiOperacion || "", kpiActual: tarea.kpiOperacionActual == null ? null : Number(tarea.kpiOperacionActual), kpiMeta: tarea.kpiOperacionMeta == null ? null : Number(tarea.kpiOperacionMeta), kpiUnidad: tarea.kpiOperacionUnidad || "" }),
    urgencia: tarea.urgencia,
  })
  if (input.parentId) {
    if (input.parentId === tarea.id) throw new DomainError("Una actividad no puede ser subtarea de sí misma.")
    const padre = await prisma.tarea.findUnique({ where: { id: input.parentId }, include: { children: { select: { id: true } } } })
    if (!padre || padre.parentId) throw new DomainError("Una subtarea no puede contener otra subtarea.")
    if (padre.projectId !== projectId) throw new DomainError("La subtarea tiene que vivir en el mismo proyecto.")
    const propias = await prisma.tarea.count({ where: { parentId: tarea.id } })
    if (propias) throw new DomainError("Una actividad con subtareas no puede anidarse.")
  }
  await guardarTarea(actor, {
    id: tarea.id,
    title: input.title?.trim() || tarea.title,
    status: input.status ?? tarea.status,
    assigneeId: input.assigneeIds ? (input.assigneeIds[0] ?? null) : input.assigneeId !== undefined ? input.assigneeId : tarea.assigneeId,
    projectId,
    parentId: input.parentId !== undefined ? input.parentId : tarea.parentId,
    requestId: tarea.requestId,
    desdePlan: true,
    ...(input.fechaFin !== undefined ? { dueDate: input.fechaFin } : {}),
    ...(input.fechaInicio !== undefined ? { fechaInicio: input.fechaInicio } : {}),
    ...(input.horasEstimadas !== undefined ? { horasEstimadas: input.horasEstimadas } : {}),
    ...(input.horasReales !== undefined ? { horasReales: input.horasReales } : {}),
    ...(input.participantes !== undefined ? { participantes: input.participantes } : {}),
    ...(input.bloqueo !== undefined ? { bloqueo: input.bloqueo } : {}),
    ...(input.kpiNombre !== undefined ? { kpiNombre: input.kpiNombre } : {}),
    ...(input.kpiMeta !== undefined ? { kpiMeta: input.kpiMeta } : {}),
    ...(input.kpiUnidad !== undefined ? { kpiUnidad: input.kpiUnidad } : {}),
    ...(input.kpiActual !== undefined ? { kpiActual: input.kpiActual } : {}),
    ...(input.kpiOperacion !== undefined ? { kpiOperacion: input.kpiOperacion } : {}),
    ...(input.kpiOperacionMeta !== undefined ? { kpiOperacionMeta: input.kpiOperacionMeta } : {}),
    ...(input.kpiOperacionUnidad !== undefined ? { kpiOperacionUnidad: input.kpiOperacionUnidad } : {}),
    ...(input.kpiOperacionActual !== undefined ? { kpiOperacionActual: input.kpiOperacionActual } : {}),
  })
  if (input.criterioAceptacion !== undefined) {
    await prisma.tarea.update({ where: { id: tarea.id }, data: { criterioAceptacion: input.criterioAceptacion?.trim() || null } })
  }
  if (input.urgencia !== undefined) {
    const texto = input.urgencia?.trim() || ""
    if (texto && !esUrgencia(texto)) throw new DomainError("Elija una urgencia válida.")
    await prisma.tarea.update({ where: { id: tarea.id }, data: { urgencia: esUrgencia(texto) ? texto : null } })
  }
  if (projectId !== tarea.projectId) {
    await prisma.tarea.update({ where: { id: tarea.id }, data: { entregableId: null } })
    await prisma.tarea.updateMany({ where: { parentId: tarea.id }, data: { projectId, entregableId: null } })
  }
  if (input.assigneeIds) await sincronizarAsignados(tarea.id, input.assigneeIds)
  else if (input.assigneeId !== undefined) await sincronizarAsignados(tarea.id, input.assigneeId ? [input.assigneeId] : [])
  if (input.assigneeId !== undefined || input.assigneeIds) {
    await prisma.tarea.update({ where: { id: tarea.id }, data: { responsablePendienteEmail: null, responsablePendienteNombre: null } })
  }
  const luego = await prisma.tarea.findUniqueOrThrow({
    where: { id: tarea.id },
    include: { assignee: { select: { name: true } }, entregable: { select: { nombre: true } } },
  })
  const fotoLuego = fotoCampos({
    title: luego.title,
    status: luego.status,
    responsable: luego.assignee?.name,
    fechaInicio: luego.fechaInicio,
    dueDate: luego.dueDate,
    entregable: luego.entregable?.nombre,
    criterioAceptacion: luego.criterioAceptacion,
    kpiExito: textoKpi({ kpiNombre: luego.kpiNombre || "", kpiActual: luego.kpiActual == null ? null : Number(luego.kpiActual), kpiMeta: luego.kpiMeta == null ? null : Number(luego.kpiMeta), kpiUnidad: luego.kpiUnidad || "" }),
    kpiOperacion: textoKpi({ kpiNombre: luego.kpiOperacion || "", kpiActual: luego.kpiOperacionActual == null ? null : Number(luego.kpiOperacionActual), kpiMeta: luego.kpiOperacionMeta == null ? null : Number(luego.kpiOperacionMeta), kpiUnidad: luego.kpiOperacionUnidad || "" }),
    urgencia: luego.urgencia,
  })
  await anotarHistorial(tarea.id, actor.id, diferenciasTarea(antes, fotoLuego))
}

export async function reordenarActividades(actor: Actor, ids: string[]) {
  if (ids.length === 0) return
  const tareas = await prisma.tarea.findMany({ where: { id: { in: ids } }, include: { project: true } })
  if (tareas.length !== ids.length) throw new DomainError("Hay una actividad que no existe.")
  const proyectoId = tareas[0]?.projectId
  const padre = tareas[0]?.parentId ?? null
  if (!proyectoId || tareas.some((item) => item.projectId !== proyectoId || (item.parentId ?? null) !== padre)) {
    throw new DomainError("Solo se reordenan actividades del mismo grupo.")
  }
  const proyecto = tareas[0]?.project
  if (!proyecto || !puedeEditarPlan(actor, proyecto.team)) throw new PermisoDenegado("Solo el líder del área o un administrador reordena el plan.")
  await proyectoVisible(actor, proyectoId)
  await prisma.$transaction(ids.map((id, orden) => prisma.tarea.update({ where: { id }, data: { orden } })))
}

export async function moverActividad(actor: Actor, input: { id: string; projectId: string; parentId: string | null }) {
  await editarFilaPlan(actor, { id: input.id, projectId: input.projectId, parentId: input.parentId })
  const hermanas = await prisma.tarea.count({ where: { projectId: input.projectId, parentId: input.parentId, NOT: { id: input.id } } })
  await prisma.tarea.update({ where: { id: input.id }, data: { orden: hermanas } })
}

export async function editarMasivo(
  actor: Actor,
  input: { ids: string[]; assigneeId?: string | null; status?: EstadoTareaPlan; fechaInicio?: string | null; fechaFin?: string | null; projectId?: string },
) {
  if (input.ids.length === 0) return
  const tareas = await prisma.tarea.findMany({ where: { id: { in: input.ids } }, include: { project: true } })
  if (tareas.length !== input.ids.length) throw new DomainError("Hay una actividad que no existe.")
  for (const tarea of tareas) {
    if (!tarea.project || !puedeEditarPlan(actor, tarea.project.team)) throw new PermisoDenegado("Solo el líder del área o un administrador edita el plan.")
    if (input.status && !transicionTareaValida(tarea.status, input.status)) throw new DomainError("Ese cambio de estado no está permitido.")
  }
  for (const id of input.ids) {
    await editarFilaPlan(actor, {
      id,
      ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.fechaInicio !== undefined ? { fechaInicio: input.fechaInicio } : {}),
      ...(input.fechaFin !== undefined ? { fechaFin: input.fechaFin } : {}),
      ...(input.projectId ? { projectId: input.projectId } : {}),
    })
  }
}

export async function deshacerAlta(actor: Actor, id: string) {
  const tarea = await prisma.tarea.findUnique({ where: { id }, include: { project: true } })
  if (!tarea?.projectId || !tarea.project) throw new DomainError("La actividad no está en el plan.")
  if (tarea.createdById !== actor.id) throw new PermisoDenegado("Solo puede deshacer una actividad que acaba de agregar.")
  await proyectoVisible(actor, tarea.projectId)
  await prisma.tarea.delete({ where: { id: tarea.id } })
}

async function exigirEditor(actor: Actor, proyectoId: string) {
  const proyecto = await proyectoVisible(actor, proyectoId)
  if (!puedeEditarPlan(actor, proyecto.team)) throw new PermisoDenegado("Solo el líder del área o un administrador edita el plan.")
  return proyecto
}

export async function listarEntregables(actor: Actor) {
  const proyectos = await listarProyectos(actor)
  if (proyectos.length === 0) return []
  return prisma.entregable.findMany({
    where: { proyectoId: { in: proyectos.map((item) => item.id) } },
    orderBy: [{ orden: "asc" }, { createdAt: "asc" }],
    include: {
      responsable: { select: { name: true } },
      observaciones: { include: { autor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
      enlaces: { orderBy: { createdAt: "asc" } },
    },
  })
}

export async function crearEntregable(actor: Actor, input: { proyectoId: string; nombre: string; fecha?: string | null }) {
  const proyecto = await proyectoVisible(actor, input.proyectoId)
  if (!puedeCrearEnPlan(actor, proyecto.team)) throw new PermisoDenegado("No puede crear entregables en este proyecto.")
  if (input.nombre.trim().length < 3) throw new DomainError("Escriba al menos 3 caracteres.")
  const tope = await prisma.entregable.aggregate({ where: { proyectoId: input.proyectoId }, _max: { orden: true } })
  return prisma.entregable.create({
    data: {
      proyectoId: input.proyectoId,
      nombre: input.nombre.trim(),
      fechaCompromiso: input.fecha ? new Date(`${input.fecha}T12:00:00.000Z`) : null,
      orden: (tope._max.orden ?? -1) + 1,
    },
  })
}

export async function renombrarEntregable(actor: Actor, input: { id: string; nombre: string; fecha?: string | null; fechaInicio?: string | null }) {
  const actual = await prisma.entregable.findUnique({ where: { id: input.id } })
  if (!actual) throw new DomainError("El entregable no existe.")
  await exigirEditor(actor, actual.proyectoId)
  if (input.nombre.trim().length < 3) throw new DomainError("Escriba al menos 3 caracteres.")
  return prisma.entregable.update({
    where: { id: actual.id },
    data: {
      nombre: input.nombre.trim(),
      ...(input.fecha !== undefined ? { fechaCompromiso: input.fecha ? new Date(`${input.fecha}T12:00:00.000Z`) : null } : {}),
      ...(input.fechaInicio !== undefined ? { fechaInicio: input.fechaInicio ? new Date(`${input.fechaInicio}T12:00:00.000Z`) : null } : {}),
    },
  })
}

export async function asignarEntregable(actor: Actor, input: { id: string; entregableId: string | null }) {
  const tarea = await prisma.tarea.findUnique({ where: { id: input.id }, include: { project: true } })
  if (!tarea?.projectId || !tarea.project) throw new DomainError("La actividad no está en un proyecto.")
  await exigirEditor(actor, tarea.projectId)
  if (input.entregableId) {
    const entregable = await prisma.entregable.findUnique({ where: { id: input.entregableId } })
    if (!entregable || entregable.proyectoId !== tarea.projectId) throw new DomainError("El entregable es de otro proyecto.")
  }
  const anterior = tarea.entregableId
    ? (await prisma.entregable.findUnique({ where: { id: tarea.entregableId }, select: { nombre: true } }))?.nombre || "Sin entregable"
    : "Sin entregable"
  const actualizado = await prisma.tarea.update({ where: { id: tarea.id }, data: { entregableId: input.entregableId } })
  const nuevo = input.entregableId
    ? (await prisma.entregable.findUnique({ where: { id: input.entregableId }, select: { nombre: true } }))?.nombre || "Sin entregable"
    : "Sin entregable"
  if (anterior !== nuevo) await anotarHistorial(tarea.id, actor.id, [{ campo: "entregable", valorAnterior: anterior, valorNuevo: nuevo }])
  return actualizado
}

export async function vincularKpiActividad(actor: Actor, input: { id: string; kpiId: string | null }) {
  const tarea = await prisma.tarea.findUnique({ where: { id: input.id }, include: { project: { include: { objetivo: true } } } })
  if (!tarea?.projectId || !tarea.project) throw new DomainError("La actividad no está en un proyecto.")
  await exigirEditor(actor, tarea.projectId)
  if (input.kpiId) {
    const kpi = await prisma.kpi.findUnique({ where: { id: input.kpiId } })
    if (!kpi) throw new DomainError("El KPI no existe.")
    const delObjetivo = Boolean(kpi.objetivoId && kpi.objetivoId === tarea.project.objetivoId)
    const delArea = Boolean(kpi.area && kpi.area === tarea.project.team)
    if (!delObjetivo && !delArea) throw new DomainError("Ese KPI no pertenece al objetivo ni al área del proyecto.")
  }
  const anterior = tarea.kpiId || ""
  await prisma.tarea.update({
    where: { id: tarea.id },
    data: { kpiId: input.kpiId },
  })
  const nuevo = input.kpiId || ""
  if (anterior !== nuevo) {
    const nombreAntes = anterior ? (await prisma.kpi.findUnique({ where: { id: anterior } }))?.nombre || "" : (tarea.kpiNombre || "")
    const nombreNuevo = input.kpiId ? (await prisma.kpi.findUnique({ where: { id: input.kpiId } }))?.nombre || "" : (tarea.kpiNombre || "")
    if (nombreAntes !== nombreNuevo) await anotarHistorial(tarea.id, actor.id, [{ campo: "kpiExito", valorAnterior: nombreAntes, valorNuevo: nombreNuevo }])
  }
  return prisma.tarea.findUniqueOrThrow({ where: { id: tarea.id } })
}

export async function crearKpiPlan(actor: Actor, input: { tareaId: string; nombre: string; meta?: string; unidad?: string }) {
  const tarea = await prisma.tarea.findUnique({ where: { id: input.tareaId }, include: { project: true } })
  if (!tarea?.projectId || !tarea.project) throw new DomainError("La actividad no está en un proyecto.")
  await exigirEditor(actor, tarea.projectId)
  const nombre = input.nombre.trim()
  if (nombre.length < 2) throw new DomainError("Indique el nombre del KPI.")
  const unidad = input.unidad?.trim() || ""
  const meta = input.meta?.trim() || ""
  const kpi = tarea.project.objetivoId
    ? await crearKpiEnObjetivo(actor, { objetivoId: tarea.project.objetivoId, nombre })
    : await guardarKpi(actor, {
      nombre,
      descripcion: "",
      unidad,
      lineaBase: "",
      meta,
      actual: "",
      fuente: "",
      frecuencia: "MENSUAL",
      tipo: "APOYO",
      nivel: "area",
      objetivoId: "",
      area: tarea.project.team || "",
      personaId: "",
      apoyaId: "",
      bloqueado: false,
      motivoBloqueo: "",
    })
  if (tarea.project.objetivoId && (unidad || meta)) {
    await prisma.kpi.update({ where: { id: kpi.id }, data: { unidad, ...(meta ? { meta: Number(meta.replace(",", ".")) } : {}) } })
  }
  await prisma.tarea.update({ where: { id: tarea.id }, data: { kpiId: kpi.id } })
  if ((tarea.kpiNombre || "") !== nombre) await anotarHistorial(tarea.id, actor.id, [{ campo: "kpiExito", valorAnterior: tarea.kpiNombre || "", valorNuevo: nombre }])
  const guardado = await prisma.kpi.findUniqueOrThrow({ where: { id: kpi.id } })
  return {
    id: guardado.id,
    nombre: guardado.nombre,
    unidad: guardado.unidad,
    meta: guardado.meta == null ? null : Number(guardado.meta),
    actual: guardado.actual == null ? null : Number(guardado.actual),
    origen: tarea.project.objetivoId ? "objetivo" as const : "area" as const,
  }
}

function fotoTarea(tarea: {
  id: string
  title: string
  status: EstadoTareaPlan
  assigneeId: string | null
  projectId: string | null
  parentId: string | null
  entregableId: string | null
  createdById: string
  dueDate: Date | null
  fechaInicio: Date | null
  orden: number
  kpiId: string | null
  bloqueo: string | null
  participantes: string | null
  notaRol: string | null
  urgencia?: "URGENTE" | "SIGUIENTE" | "DESPUES" | null
}) {
  return {
    id: tarea.id,
    title: tarea.title,
    status: tarea.status,
    assigneeId: tarea.assigneeId,
    projectId: tarea.projectId,
    parentId: tarea.parentId,
    entregableId: tarea.entregableId,
    createdById: tarea.createdById,
    dueDate: tarea.dueDate?.toISOString() ?? null,
    fechaInicio: tarea.fechaInicio?.toISOString() ?? null,
    orden: tarea.orden,
    kpiId: tarea.kpiId,
    bloqueo: tarea.bloqueo,
    participantes: tarea.participantes,
    notaRol: tarea.notaRol,
    urgencia: tarea.urgencia,
  }
}

export type FotoActividad = ReturnType<typeof fotoTarea>

export async function eliminarActividadPlan(actor: Actor, input: { id: string; subtareas: "borrar" | "soltar" }) {
  const tarea = await prisma.tarea.findUnique({ where: { id: input.id }, include: { project: true, children: true } })
  if (!tarea?.projectId || !tarea.project) throw new DomainError("La actividad no está en un proyecto.")
  if (!puedeEliminarActividad(actor, tarea.project.team, tarea.createdById)) {
    throw new PermisoDenegado("Solo quien la creó, el líder del área o un administrador elimina la actividad.")
  }
  const foto = fotoTarea(tarea)
  const hijas = tarea.children.map(fotoTarea)
  const borradas = [tarea, ...(input.subtareas === "borrar" ? tarea.children : [])]
  await prisma.$transaction(async (tx) => {
    await tx.auditLog.createMany({
      data: borradas.map((item) => ({
        actorId: actor.id,
        action: "ELIMINAR",
        entity: "Tarea",
        entityId: item.id,
        toValue: `${item.title} · ${tarea.project?.name ?? ""}`,
      })),
    })
    if (input.subtareas === "soltar" && hijas.length > 0) {
      await tx.tarea.updateMany({ where: { parentId: tarea.id }, data: { parentId: null } })
    }
    await tx.tarea.delete({ where: { id: tarea.id } })
  })
  return { foto, hijas: input.subtareas === "borrar" ? hijas : [] }
}

export async function restaurarActividadPlan(actor: Actor, input: { foto: FotoActividad; hijas: FotoActividad[] }) {
  if (!input.foto.projectId) throw new DomainError("La actividad no está en un proyecto.")
  await exigirEditor(actor, input.foto.projectId)
  const datos = (foto: FotoActividad) => ({
    id: foto.id,
    title: foto.title,
    status: foto.status,
    assigneeId: foto.assigneeId,
    projectId: foto.projectId,
    parentId: foto.parentId,
    entregableId: foto.entregableId,
    createdById: foto.createdById,
    dueDate: foto.dueDate ? new Date(foto.dueDate) : null,
    fechaInicio: foto.fechaInicio ? new Date(foto.fechaInicio) : null,
    orden: foto.orden,
    kpiId: foto.kpiId,
    bloqueo: foto.bloqueo,
    participantes: foto.participantes,
    notaRol: foto.notaRol,
    urgencia: foto.urgencia ?? null,
  })
  await prisma.tarea.create({ data: datos(input.foto) })
  for (const hija of input.hijas) await prisma.tarea.create({ data: datos(hija) })
}

async function tareaComentable(actor: Actor, tareaId: string) {
  const tarea = await prisma.tarea.findUnique({ where: { id: tareaId }, include: { project: true, asignados: { select: { userId: true } } } })
  if (!tarea?.projectId || !tarea.project) throw new DomainError("La actividad no está en un proyecto.")
  const gente = await idsDelEquipo(actor)
  await proyectoVisible(actor, tarea.projectId, gente)
  if (!proyectoDelEquipo(actor, tarea.project.team) && !tareaDeEquipo(tarea, gente)) {
    throw new PermisoDenegado("No puede ver esta tarea.")
  }
  if (!puedeComentarTarea(actor, permisoDe(tarea.project.team, tarea.asignados, tarea.assigneeId, tarea.createdById), gente)) {
    throw new PermisoDenegado("No puede comentar esta tarea.")
  }
  return tarea
}

export async function crearObservacionPlan(actor: Actor, input: { tareaId: string; cuerpo: string; revisado?: boolean }) {
  const tarea = await tareaComentable(actor, input.tareaId)
  const cuerpo = input.cuerpo.trim()
  if (cuerpo.length < 2) throw new DomainError("Escriba la observación.")
  if (pareceDatoPersonal(cuerpo) && !input.revisado) throw new DatoPersonalError()
  const nota = await prisma.tareaObservacion.create({
    data: { tareaId: tarea.id, autorId: actor.id, cuerpo },
    include: { autor: { select: { name: true } } },
  })
  return { id: nota.id, autorId: nota.autorId, autor: nota.autor.name, cuerpo: nota.cuerpo, createdAt: nota.createdAt.toISOString() }
}

export async function eliminarObservacionPlan(actor: Actor, id: string) {
  const nota = await prisma.tareaObservacion.findUnique({ where: { id }, include: { tarea: { include: { project: true } } } })
  if (!nota?.tarea.projectId || !nota.tarea.project) throw new DomainError("La observación no existe.")
  await proyectoVisible(actor, nota.tarea.projectId)
  if (nota.autorId !== actor.id && !puedeEditarPlan(actor, nota.tarea.project.team) && !esAdmin(actor)) {
    throw new PermisoDenegado("Solo el autor elimina su observación.")
  }
  await prisma.tareaObservacion.delete({ where: { id } })
}

export async function crearEnlacePlan(actor: Actor, input: { tareaId: string; url: string; titulo?: string }) {
  const tarea = await tareaComentable(actor, input.tareaId)
  const url = urlPublica(input.url)
  if (!url) throw new DomainError("El enlace debe empezar por http:// o https://.")
  const enlace = await prisma.tareaEnlace.create({
    data: { tareaId: tarea.id, url, titulo: input.titulo?.trim() || null, creadoPorId: actor.id },
  })
  return { id: enlace.id, url: enlace.url, titulo: enlace.titulo || "", creadoPorId: enlace.creadoPorId, createdAt: enlace.createdAt.toISOString() }
}

export async function eliminarEnlacePlan(actor: Actor, id: string) {
  const enlace = await prisma.tareaEnlace.findUnique({ where: { id }, include: { tarea: true } })
  if (!enlace?.tarea.projectId) throw new DomainError("El enlace no existe.")
  await exigirEditor(actor, enlace.tarea.projectId)
  await prisma.tareaEnlace.delete({ where: { id } })
}

export async function listarContenidos(actor: Actor) {
  const gente = await idsDelEquipo(actor)
  const proyectos = await listarProyectos(actor, undefined, gente)
  const ids = proyectos.map((proyecto) => proyecto.id)
  if (ids.length === 0) return []
  const [piezas, metas] = await Promise.all([
    prisma.contenidoPieza.findMany({
      where: { archivada: false, tarea: { projectId: { in: ids }, ...dondeTareaVisible } },
      include: {
        tarea: {
          include: {
            assignee: { select: { id: true, name: true } },
            asignados: { orderBy: { orden: "asc" }, select: { userId: true, user: { select: { id: true, name: true } } } },
            observaciones: { include: { autor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
            enlaces: { orderBy: { createdAt: "asc" } },
            _count: { select: { adjuntos: true } },
            project: { select: { id: true, team: true } },
          },
        },
      },
      orderBy: [{ fechaEntrega: "asc" }, { codigo: "asc" }],
    }),
    prisma.metaContenido.findMany({ where: { proyectoId: { in: ids } } }),
  ])
  return piezas.flatMap((pieza) => {
    if (!pieza.tarea.project) return []
    if (!proyectoDelEquipo(actor, pieza.tarea.project.team) && !tareaDeEquipo({ ...pieza.tarea, asignados: pieza.tarea.asignados }, gente)) return []
    const pendiente = !pieza.tarea.assigneeId && Boolean(pieza.tarea.responsablePendienteEmail)
    const meta = metas.find((item) => (
      (pieza.tarea.assigneeId && item.userId === pieza.tarea.assigneeId && item.proyectoId === pieza.tarea.projectId)
      || (pendiente && item.pendienteEmail === pieza.tarea.responsablePendienteEmail && item.proyectoId === pieza.tarea.projectId)
    ))
    const dueno = esAdmin(actor) || pieza.tarea.assigneeId === actor.id || pieza.tarea.asignados.some((item) => item.userId === actor.id) || pieza.tarea.createdById === actor.id
    const lider = puedeEditarPlan(actor, pieza.tarea.project.team)
    return [{
      tareaId: pieza.tareaId,
      proyectoId: pieza.tarea.project.id,
      codigo: pieza.codigo,
      titulo: pieza.tarea.title,
      frente: pieza.frente,
      tipo: pieza.tipo,
      canal: pieza.canal,
      formato: pieza.formato || "",
      fechaEntrega: pieza.fechaEntrega.toISOString().slice(0, 10),
      fechaPublicacion: pieza.fechaPublicacion ? pieza.fechaPublicacion.toISOString().slice(0, 10) : null,
      semana: pieza.semana || "",
      estado: pieza.tarea.status,
      responsableId: pieza.tarea.assigneeId,
      responsable: pieza.tarea.asignados.map((item) => item.user.name).join(", ") || pieza.tarea.assignee?.name || pieza.tarea.responsablePendienteNombre || (pendiente ? "Invitación pendiente" : "Sin asignar"),
      asignados: pieza.tarea.asignados.map((item) => ({ id: item.user.id, name: item.user.name })),
      invitacionPendiente: pendiente,
      responsablePendienteEmail: pendiente ? pieza.tarea.responsablePendienteEmail : null,
      puedeEditar: dueno || lider,
      puedeGestionar: dueno,
      creadoPorId: pieza.tarea.createdById,
      videosPorDia: meta?.videosPorDia ?? VIDEOS_POR_DIA,
      observaciones: pieza.tarea.observaciones.map((nota) => ({ id: nota.id, autorId: nota.autorId, autor: nota.autor.name, cuerpo: nota.cuerpo, createdAt: nota.createdAt.toISOString() })),
      enlaces: pieza.tarea.enlaces.map((enlace) => ({ id: enlace.id, url: enlace.url, titulo: enlace.titulo || "", creadoPorId: enlace.creadoPorId, createdAt: enlace.createdAt.toISOString() })),
      criterioAceptacion: pieza.tarea.criterioAceptacion || "",
      adjuntos: pieza.tarea._count.adjuntos,
      linkVideo: pieza.linkVideo || "",
      fechaPublicacionPlan: pieza.fechaPublicacionPlan ? pieza.fechaPublicacionPlan.toISOString().slice(0, 10) : null,
      publicadoEn: pieza.publicadoEn ? pieza.publicadoEn.toISOString() : null,
      linkPublicacion: pieza.linkPublicacion || "",
      red: pieza.red || "",
    }]
  })
}

export async function guardarFechaContenido(actor: Actor, input: { tareaId: string; fechaEntrega: string | null }) {
  const pieza = await prisma.contenidoPieza.findUnique({ where: { tareaId: input.tareaId }, include: { tarea: true } })
  if (!pieza?.tarea.projectId) throw new DomainError("La pieza no existe.")
  await exigirEditor(actor, pieza.tarea.projectId)
  const fecha = input.fechaEntrega ? new Date(`${input.fechaEntrega}T12:00:00.000Z`) : null
  if (input.fechaEntrega && Number.isNaN(fecha?.getTime())) throw new DomainError("La fecha no es válida.")
  if (!fecha) throw new DomainError("La pieza necesita fecha de entrega.")
  await prisma.contenidoPieza.update({ where: { tareaId: input.tareaId }, data: { fechaEntrega: fecha } })
  await prisma.tarea.update({ where: { id: input.tareaId }, data: { dueDate: fecha } })
  return input.fechaEntrega
}

export async function guardarMetaContenido(actor: Actor, input: { userId: string; proyectoId: string; videosPorDia: number }) {
  await exigirEditor(actor, input.proyectoId)
  const videosPorDia = Math.round(input.videosPorDia)
  if (videosPorDia < 1 || videosPorDia > 20) throw new DomainError("La meta diaria va de 1 a 20 videos.")
  await prisma.metaContenido.upsert({
    where: { userId_proyectoId: { userId: input.userId, proyectoId: input.proyectoId } },
    create: { userId: input.userId, proyectoId: input.proyectoId, videosPorDia },
    update: { videosPorDia },
  })
  return videosPorDia
}

async function entregableEditable(actor: Actor, entregableId: string) {
  const entregable = await prisma.entregable.findUnique({ where: { id: entregableId } })
  if (!entregable) throw new DomainError("El entregable no existe.")
  await exigirEditor(actor, entregable.proyectoId)
  return entregable
}

export async function crearObservacionEntregable(actor: Actor, input: { entregableId: string; cuerpo: string; revisado?: boolean }) {
  const entregable = await entregableEditable(actor, input.entregableId)
  const cuerpo = input.cuerpo.trim()
  if (cuerpo.length < 2) throw new DomainError("Escriba la observación.")
  if (pareceDatoPersonal(cuerpo) && !input.revisado) throw new DatoPersonalError()
  const nota = await prisma.entregableObservacion.create({
    data: { entregableId: entregable.id, autorId: actor.id, cuerpo },
    include: { autor: { select: { name: true } } },
  })
  return { id: nota.id, autorId: nota.autorId, autor: nota.autor.name, cuerpo: nota.cuerpo, createdAt: nota.createdAt.toISOString() }
}

export async function eliminarObservacionEntregable(actor: Actor, id: string) {
  const nota = await prisma.entregableObservacion.findUnique({ where: { id }, include: { entregable: true } })
  if (!nota) throw new DomainError("La observación no existe.")
  await exigirEditor(actor, nota.entregable.proyectoId)
  if (nota.autorId !== actor.id && !esAdmin(actor)) throw new PermisoDenegado("Solo el autor elimina su observación.")
  await prisma.entregableObservacion.delete({ where: { id } })
}

export async function crearEnlaceEntregable(actor: Actor, input: { entregableId: string; url: string; titulo?: string }) {
  const entregable = await entregableEditable(actor, input.entregableId)
  const url = urlPublica(input.url)
  if (!url) throw new DomainError("El enlace debe empezar por http:// o https://.")
  const enlace = await prisma.entregableEnlace.create({
    data: { entregableId: entregable.id, url, titulo: input.titulo?.trim() || null, creadoPorId: actor.id },
  })
  return { id: enlace.id, url: enlace.url, titulo: enlace.titulo || "", creadoPorId: enlace.creadoPorId, createdAt: enlace.createdAt.toISOString() }
}

export async function eliminarEnlaceEntregable(actor: Actor, id: string) {
  const enlace = await prisma.entregableEnlace.findUnique({ where: { id }, include: { entregable: true } })
  if (!enlace) throw new DomainError("El enlace no existe.")
  await exigirEditor(actor, enlace.entregable.proyectoId)
  await prisma.entregableEnlace.delete({ where: { id } })
}

export async function obtenerTareaDetalle(actor: Actor, id: string) {
  const tarea = await prisma.tarea.findUnique({
    where: { id },
    include: {
      project: true,
      assignee: { select: { id: true, name: true } },
      asignados: { orderBy: { orden: "asc" }, select: { userId: true, user: { select: { id: true, name: true } } } },
      createdBy: { select: { id: true, name: true } },
      entregable: { select: { id: true, nombre: true } },
      observaciones: { include: { autor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
      enlaces: { orderBy: { createdAt: "asc" } },
      adjuntos: { include: { subidoPor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
      historial: { include: { usuario: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
      contenido: { select: { linkVideo: true } },
    },
  })
  if (!tarea?.projectId || !tarea.project) return null
  const gente = await idsDelEquipo(actor)
  await proyectoVisible(actor, tarea.projectId, gente)
  if (!proyectoDelEquipo(actor, tarea.project.team) && !tareaDeEquipo(tarea, gente)) {
    throw new PermisoDenegado("No puede ver esta tarea.")
  }
  const permiso = permisoDe(tarea.project.team, tarea.asignados, tarea.assigneeId, tarea.createdById)
  const puedeEditar = puedeEditarTareaPropia(actor, permiso)
  const puedeComentar = puedeComentarTarea(actor, permiso, gente)
  const puedeCrear = puedeCrearEnPlan(actor, tarea.project.team)
  const puedeMarcar = puedeMarcarTarea(actor, permiso)
  const puedeModerarAdjuntos = puedeEditarPlan(actor, tarea.project.team)
  const evidencias = tarea.adjuntos.map((adjunto) => ({
    id: adjunto.id,
    nombre: adjunto.nombre,
    mime: adjunto.mime,
    size: adjunto.size,
    subidoPorId: adjunto.subidoPorId,
    subidoPor: adjunto.subidoPor.name,
    createdAt: adjunto.createdAt.toISOString(),
    webUrl: adjunto.webUrl,
    driveItemId: adjunto.driveItemId,
    puedeBorrar: puedeEliminarAdjunto(actor, permiso, adjunto.subidoPorId),
    eml: null,
  }))
  const responsables = await responsablesDeArea(tarea.project.team)
  return {
    id: tarea.id,
    titulo: tarea.title,
    proyectoId: tarea.project.id,
    proyecto: tarea.project.name,
    equipo: tarea.project.team,
    verSinEquipo: esAdmin(actor),
    entregableId: tarea.entregableId,
    entregable: tarea.entregable?.nombre || null,
    estado: tarea.status,
    responsableId: tarea.assigneeId,
    responsable: tarea.asignados.map((item) => item.user.name).join(", ") || tarea.assignee?.name || "Sin asignar",
    asignados: tarea.asignados.map((item) => ({ id: item.user.id, name: item.user.name })),
    inicio: tarea.fechaInicio ? tarea.fechaInicio.toISOString().slice(0, 10) : null,
    fin: tarea.dueDate ? tarea.dueDate.toISOString().slice(0, 10) : null,
    criterio: tarea.criterioAceptacion || "",
    horasEstimadas: tarea.horasEstimadas == null ? null : Number(tarea.horasEstimadas),
    horasReales: tarea.horasReales == null ? null : Number(tarea.horasReales),
    puedeEditar,
    puedeComentar,
    puedeCrear,
    puedeMarcar,
    creadaEl: tarea.createdAt.toISOString(),
    creadaPor: tarea.createdBy?.name || null,
    observaciones: tarea.observaciones.map((nota) => ({ id: nota.id, autorId: nota.autorId, autor: nota.autor.name, cuerpo: nota.cuerpo, createdAt: nota.createdAt.toISOString() })),
    enlaces: tarea.enlaces.map((enlace) => ({ id: enlace.id, url: enlace.url, titulo: enlace.titulo || "", creadoPorId: enlace.creadoPorId, createdAt: enlace.createdAt.toISOString() })),
    evidencias,
    almacen: driverEvidencias(),
    adjuntos: onedriveConfigurado() ? "onedrive" as const : "no configurado" as const,
    puedeModerarAdjuntos,
    linkVideo: tarea.contenido?.linkVideo || tarea.linkVideo || "",
    kpiNombre: tarea.kpiNombre || "",
    kpiMeta: tarea.kpiMeta == null ? null : Number(tarea.kpiMeta),
    kpiUnidad: tarea.kpiUnidad || "",
    kpiActual: tarea.kpiActual == null ? null : Number(tarea.kpiActual),
    kpiOperacion: tarea.kpiOperacion || "",
    kpiOperacionMeta: tarea.kpiOperacionMeta == null ? null : Number(tarea.kpiOperacionMeta),
    kpiOperacionUnidad: tarea.kpiOperacionUnidad || "",
    kpiOperacionActual: tarea.kpiOperacionActual == null ? null : Number(tarea.kpiOperacionActual),
    urgencia: tarea.urgencia,
    historial: tarea.historial.map((evento) => ({ id: evento.id, campo: evento.campo, valorAnterior: evento.valorAnterior, valorNuevo: evento.valorNuevo, usuario: evento.usuario.name, createdAt: evento.createdAt.toISOString() })),
    responsables: responsables.map((persona) => ({ id: persona.id, name: persona.name })),
  }
}

export async function guardarLinkVideo(actor: Actor, input: { tareaId: string; url: string }) {
  const pieza = await prisma.contenidoPieza.findUnique({ where: { tareaId: input.tareaId }, include: { tarea: { include: { project: true } } } })
  if (!pieza?.tarea.projectId || !pieza.tarea.project) throw new DomainError("La pieza no existe.")
  await proyectoVisible(actor, pieza.tarea.projectId)
  if (!puedeEditarPlan(actor, pieza.tarea.project.team)) throw new PermisoDenegado("Solo el líder del área o un administrador guarda el link del video.")
  const url = linkVideoValido(input.url)
  if (!url) throw new DomainError(MENSAJE_LINK_VIDEO)
  const anterior = pieza.linkVideo || ""
  if (anterior === url) return url
  await prisma.$transaction([
    prisma.contenidoPieza.update({ where: { id: pieza.id }, data: { linkVideo: url } }),
    prisma.tarea.update({ where: { id: pieza.tareaId }, data: { linkVideo: url } }),
  ])
  await anotarHistorial(pieza.tareaId, actor.id, [{ campo: "linkVideo", valorAnterior: anterior, valorNuevo: url }])
  return url
}

export async function guardarEvidencia(actor: Actor, input: { tareaId: string; nombre: string; mime: string; bytes: Buffer }) {
  const motivo = motivoEvidencia(input.nombre, input.bytes.length, input.mime)
  if (motivo) throw new DomainError(motivo)
  const tarea = await prisma.tarea.findUnique({ where: { id: input.tareaId }, include: { project: true, asignados: { select: { userId: true } } } })
  if (!tarea?.projectId || !tarea.project) throw new DomainError("La actividad no está en un proyecto.")
  await proyectoVisible(actor, tarea.projectId)
  if (!puedeEditarTareaPropia(actor, permisoDe(tarea.project.team, tarea.asignados, tarea.assigneeId, tarea.createdById))) {
    throw new PermisoDenegado("Solo quien tiene la tarea, el líder del área o un administrador adjunta evidencia.")
  }
  const nombre = nombreEvidencia(input.nombre)
  const ruta = `${tarea.id}/${randomUUID()}-${nombre}`
  const almacen = obtenerAlmacenEvidencias()
  if (almacen.driver === "no configurado") throw new DomainError(MENSAJE_SIN_ALMACEN)
  await almacen.guardar(ruta, input.bytes, input.mime || "application/octet-stream")
  const adjunto = await prisma.tareaAdjunto.create({
    data: { tareaId: tarea.id, nombre, mime: input.mime || "application/octet-stream", size: input.bytes.length, path: ruta, subidoPorId: actor.id },
    include: { subidoPor: { select: { name: true } } },
  })
  const eml = nombre.toLowerCase().endsWith(".eml") ? cabecerasEml(input.bytes.subarray(0, 8192).toString("utf8")) : null
  return {
    id: adjunto.id,
    nombre: adjunto.nombre,
    mime: adjunto.mime,
    size: adjunto.size,
    subidoPorId: adjunto.subidoPorId,
    subidoPor: adjunto.subidoPor.name,
    createdAt: adjunto.createdAt.toISOString(),
    eml,
  }
}

export async function eliminarEvidencia(actor: Actor, id: string) {
  const adjunto = await prisma.tareaAdjunto.findUnique({ where: { id }, include: { tarea: { include: { project: true } } } })
  if (!adjunto?.tarea.projectId || !adjunto.tarea.project) throw new DomainError("La evidencia no existe.")
  await proyectoVisible(actor, adjunto.tarea.projectId)
  const edita = puedeEditarPlan(actor, adjunto.tarea.project.team)
  if (!puedeBorrarEvidencia(actor.id, adjunto.subidoPorId, edita)) throw new PermisoDenegado("Solo quien la subió, el líder o un administrador elimina la evidencia.")
  if (adjunto.driveItemId) {
    if (!onedriveConfigurado()) throw new AdjuntosNoConfigurados()
    await borrarItemOneDrive(adjunto.driveItemId)
  } else {
    await obtenerAlmacenEvidencias().borrar(adjunto.path)
  }
  await prisma.tareaAdjunto.delete({ where: { id } })
}

export async function leerEvidencia(actor: Actor, id: string) {
  const adjunto = await prisma.tareaAdjunto.findUnique({ where: { id }, include: { tarea: true } })
  if (!adjunto?.tarea.projectId) return null
  await proyectoVisible(actor, adjunto.tarea.projectId)
  return adjunto
}
