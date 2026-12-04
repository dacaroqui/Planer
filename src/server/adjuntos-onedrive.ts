import { DomainError, PermisoDenegado, TEAM_LABEL, esTeam, type Actor } from "@/lib/domain"
import { prisma } from "@/lib/prisma"
import { safeFilename } from "@/lib/archivos-permitidos"
import { AdjuntosNoConfigurados } from "@/lib/adjuntos-errores"
import { evaluarBorrado, evaluarSubida, motivoAdjunto } from "@/lib/adjuntos-permitidos"
import {
  armarRutaAdjunto,
  borrarItemOneDrive,
  contenidoOneDrive,
  crearSesionOneDrive,
  leerConfigOneDrive,
  leerItemOneDrive,
  miniaturaOneDrive,
  onedriveConfigurado,
  rutaIncluyeTarea,
  subirAOneDrive,
  type FetchGrafico,
} from "@/lib/onedrive-graph"
import { eliminarEvidencia, obtenerTareaDetalle } from "@/server/plan-trabajo"

function fallarDecision(decision: { ok: true } | { ok: false; status: number; error: string }) {
  if (decision.ok) return
  if (decision.status === 503) throw new AdjuntosNoConfigurados()
  if (decision.status === 403) throw new PermisoDenegado(decision.error)
  throw new DomainError(decision.error)
}

function nombreEquipo(team: string | null) {
  if (team && esTeam(team)) return TEAM_LABEL[team]
  return team?.trim() || "Sin equipo"
}

async function tareaParaAdjunto(actor: Actor, tareaId: string) {
  const detalle = await obtenerTareaDetalle(actor, tareaId)
  if (!detalle) throw new DomainError("La actividad no está en un proyecto.")
  const tarea = await prisma.tarea.findUnique({
    where: { id: tareaId },
    include: {
      project: true,
      entregable: { select: { nombre: true } },
      asignados: { select: { userId: true } },
    },
  })
  if (!tarea?.project) throw new DomainError("La actividad no está en un proyecto.")
  const permiso = {
    team: tarea.project.team,
    assigneeIds: [...new Set(tarea.asignados.map((item) => item.userId).concat(tarea.assigneeId ? [tarea.assigneeId] : []))],
    createdById: tarea.createdById,
  }
  return { detalle, tarea, permiso }
}

function presentar(adjunto: {
  id: string
  nombre: string
  mime: string
  size: number
  subidoPorId: string
  createdAt: Date
  webUrl: string | null
  driveItemId: string | null
  subidoPor: { name: string }
}) {
  return {
    id: adjunto.id,
    nombre: adjunto.nombre,
    mime: adjunto.mime,
    size: adjunto.size,
    subidoPorId: adjunto.subidoPorId,
    subidoPor: adjunto.subidoPor.name,
    createdAt: adjunto.createdAt.toISOString(),
    webUrl: adjunto.webUrl,
    driveItemId: adjunto.driveItemId,
    eml: null as null,
  }
}

function rutaDe(
  root: string,
  tarea: { id: string; project: { name: string; team: string | null } | null; entregable: { nombre: string } | null },
  archivo: string,
) {
  if (!tarea.project) throw new DomainError("La actividad no está en un proyecto.")
  return armarRutaAdjunto({
    root,
    equipo: nombreEquipo(tarea.project.team),
    proyecto: tarea.project.name,
    entregable: tarea.entregable?.nombre || "Sin entregable",
    tareaId: tarea.id,
    archivo,
  })
}

export async function exigirPermisoAdjunto(actor: Actor, tareaId: string) {
  const { permiso } = await tareaParaAdjunto(actor, tareaId)
  fallarDecision(evaluarSubida({
    actor,
    tarea: permiso,
    configurado: onedriveConfigurado(),
    nombre: "nota.txt",
    size: 1,
    mime: "text/plain",
  }))
}

export async function listarAdjuntosOneDrive(actor: Actor, tareaId: string) {
  const detalle = await obtenerTareaDetalle(actor, tareaId)
  if (!detalle) throw new DomainError("La actividad no está en un proyecto.")
  return { configurado: detalle.adjuntos === "onedrive", evidencias: detalle.evidencias }
}

export async function subirAdjuntoOneDrive(actor: Actor, input: {
  tareaId: string
  nombre: string
  mime: string
  bytes: Buffer
  fetchImpl?: FetchGrafico
}) {
  const { tarea, permiso } = await tareaParaAdjunto(actor, input.tareaId)
  fallarDecision(evaluarSubida({
    actor,
    tarea: permiso,
    configurado: onedriveConfigurado(),
    nombre: input.nombre,
    size: input.bytes.length,
    mime: input.mime,
  }))
  const config = leerConfigOneDrive()
  if (!config) throw new AdjuntosNoConfigurados()
  const ruta = rutaDe(config.root, tarea, input.nombre)
  const item = await subirAOneDrive({
    ruta,
    nombre: input.nombre,
    mime: input.mime || "application/octet-stream",
    bytes: input.bytes,
    fetchImpl: input.fetchImpl,
  })
  const guardado = await prisma.tareaAdjunto.create({
    data: {
      tareaId: tarea.id,
      nombre: item.name || safeFilename(input.nombre),
      mime: item.mime || input.mime || "application/octet-stream",
      size: item.size || input.bytes.length,
      path: ruta,
      driveItemId: item.id,
      webUrl: item.webUrl || null,
      subidoPorId: actor.id,
    },
    include: { subidoPor: { select: { name: true } } },
  })
  return presentar(guardado)
}

export async function iniciarSesionAdjunto(actor: Actor, input: {
  tareaId: string
  nombre: string
  mime: string
  size: number
  fetchImpl?: FetchGrafico
}) {
  const { tarea, permiso } = await tareaParaAdjunto(actor, input.tareaId)
  fallarDecision(evaluarSubida({
    actor,
    tarea: permiso,
    configurado: onedriveConfigurado(),
    nombre: input.nombre,
    size: input.size,
    mime: input.mime,
  }))
  const config = leerConfigOneDrive()
  if (!config) throw new AdjuntosNoConfigurados()
  const ruta = rutaDe(config.root, tarea, input.nombre)
  const sesion = await crearSesionOneDrive({ ruta, nombre: input.nombre, fetchImpl: input.fetchImpl })
  return { uploadUrl: sesion.uploadUrl, nombre: safeFilename(input.nombre), ruta }
}

export async function completarAdjuntoOneDrive(actor: Actor, input: {
  tareaId: string
  nombre: string
  mime: string
  driveItemId: string
  fetchImpl?: FetchGrafico
}) {
  const { tarea, permiso } = await tareaParaAdjunto(actor, input.tareaId)
  fallarDecision(evaluarSubida({
    actor,
    tarea: permiso,
    configurado: onedriveConfigurado(),
    nombre: input.nombre,
    size: 1,
    mime: input.mime,
  }))
  if (!input.driveItemId.trim()) throw new DomainError("Falta el archivo de OneDrive.")
  const item = await leerItemOneDrive(input.driveItemId.trim(), undefined, input.fetchImpl)
  if (!rutaIncluyeTarea(item.parentPath, tarea.id)) throw new DomainError("El archivo no está en la carpeta de la tarea.")
  const motivo = motivoAdjunto(item.name || input.nombre, item.size || 1, item.mime || input.mime)
  if (motivo) {
    await borrarItemOneDrive(item.id, undefined, input.fetchImpl).catch(() => undefined)
    throw new DomainError(motivo)
  }
  const config = leerConfigOneDrive()
  const ruta = rutaDe(config?.root || "Planer", tarea, item.name || input.nombre)
  const guardado = await prisma.tareaAdjunto.create({
    data: {
      tareaId: tarea.id,
      nombre: item.name || safeFilename(input.nombre),
      mime: item.mime || input.mime || "application/octet-stream",
      size: item.size,
      path: ruta,
      driveItemId: item.id,
      webUrl: item.webUrl || null,
      subidoPorId: actor.id,
    },
    include: { subidoPor: { select: { name: true } } },
  })
  return presentar(guardado)
}

export async function eliminarAdjuntoOneDrive(actor: Actor, tareaId: string, adjuntoId: string) {
  const adjunto = await prisma.tareaAdjunto.findUnique({
    where: { id: adjuntoId },
    include: { tarea: { include: { project: true, asignados: { select: { userId: true } } } } },
  })
  if (!adjunto || adjunto.tareaId !== tareaId || !adjunto.tarea.project) throw new DomainError("La evidencia no existe.")
  const permiso = {
    team: adjunto.tarea.project.team,
    assigneeIds: [...new Set(adjunto.tarea.asignados.map((item) => item.userId).concat(adjunto.tarea.assigneeId ? [adjunto.tarea.assigneeId] : []))],
    createdById: adjunto.tarea.createdById,
  }
  fallarDecision(evaluarBorrado({
    actor,
    tarea: permiso,
    subidoPorId: adjunto.subidoPorId,
    configurado: onedriveConfigurado(),
    enOneDrive: Boolean(adjunto.driveItemId),
  }))
  await eliminarEvidencia(actor, adjunto.id)
}

export async function leerVistaAdjunto(actor: Actor, tareaId: string, adjuntoId: string, vista: string) {
  const adjunto = await prisma.tareaAdjunto.findUnique({ where: { id: adjuntoId }, include: { tarea: true } })
  if (!adjunto || adjunto.tareaId !== tareaId || !adjunto.tarea.projectId) return null
  const detalle = await obtenerTareaDetalle(actor, tareaId)
  if (!detalle) return null
  if (!adjunto.driveItemId) return { local: true as const, adjunto }
  if (!onedriveConfigurado()) throw new AdjuntosNoConfigurados()
  if (vista === "miniatura") {
    const imagen = await miniaturaOneDrive(adjunto.driveItemId)
    return imagen ? { local: false as const, bytes: imagen.bytes, mime: imagen.mime, nombre: adjunto.nombre } : null
  }
  const contenido = await contenidoOneDrive(adjunto.driveItemId)
  if (vista === "texto" && contenido.bytes.length > 1_000_000) throw new DomainError("El markdown es demasiado grande para mostrarlo aquí.")
  return { local: false as const, bytes: contenido.bytes, mime: adjunto.mime || contenido.mime, nombre: adjunto.nombre }
}
