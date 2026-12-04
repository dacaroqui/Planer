import { randomUUID } from "node:crypto"
import { DomainError, PermisoDenegado, type Actor } from "@/lib/domain"
import { esAdmin } from "@/lib/permissions"
import { puedeEditarPlan } from "@/lib/plan-trabajo"
import { prisma } from "@/lib/prisma"
import { urlPublica } from "@/lib/contenidos"
import { redDeUrl } from "@/lib/fecha-es"
import { listarProyectos } from "@/server/proyectos"
import { sincronizarAsignados } from "@/server/asignados"

function fechaValida(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new DomainError("La fecha no es válida.")
  return new Date(`${iso}T12:00:00.000Z`)
}

async function anotar(tareaId: string, usuarioId: string, cambios: { campo: string; valorAnterior: string; valorNuevo: string }[]) {
  if (cambios.length === 0) return
  await prisma.tareaHistorial.createMany({
    data: cambios.map((cambio) => ({ tareaId, usuarioId, campo: cambio.campo, valorAnterior: cambio.valorAnterior, valorNuevo: cambio.valorNuevo })),
  })
}

async function proyectoVisible(actor: Actor, proyectoId: string) {
  const proyectos = await listarProyectos(actor)
  const proyecto = proyectos.find((item) => item.id === proyectoId)
  if (!proyecto) throw new PermisoDenegado("No puede ver este proyecto.")
  return proyecto
}

async function piezaGestionable(actor: Actor, tareaId: string) {
  const pieza = await prisma.contenidoPieza.findUnique({
    where: { tareaId },
    include: { tarea: { include: { project: true, assignee: { select: { id: true, name: true } }, asignados: { select: { userId: true } } } } },
  })
  if (!pieza?.tarea.projectId || !pieza.tarea.project) throw new DomainError("La pieza no existe.")
  await proyectoVisible(actor, pieza.tarea.projectId)
  const dueno = esAdmin(actor) || pieza.tarea.assigneeId === actor.id || pieza.tarea.asignados.some((item) => item.userId === actor.id) || pieza.tarea.createdById === actor.id
  if (!dueno) throw new PermisoDenegado("Solo un administrador o el responsable edita esta pieza.")
  return pieza
}

export async function crearPiezaContenido(actor: Actor, input: { proyectoId: string; titulo: string; fecha: string; responsableId?: string | null }) {
  const proyecto = await proyectoVisible(actor, input.proyectoId)
  const titulo = input.titulo.trim()
  if (titulo.length < 3) throw new DomainError("Escriba al menos 3 caracteres.")
  const fecha = fechaValida(input.fecha)
  const lider = esAdmin(actor) || puedeEditarPlan(actor, proyecto.team)
  const responsableId = input.responsableId || actor.id
  if (!lider && responsableId !== actor.id) throw new PermisoDenegado("Solo puede crear una pieza a su nombre.")
  const responsable = await prisma.user.findFirst({ where: { id: responsableId, active: true, deactivatedAt: null }, select: { id: true, name: true } })
  if (!responsable) throw new DomainError("Elija un responsable activo.")
  const tope = await prisma.tarea.aggregate({ where: { projectId: proyecto.id, parentId: null }, _max: { orden: true } })
  const tarea = await prisma.tarea.create({
    data: {
      title: titulo,
      projectId: proyecto.id,
      createdById: actor.id,
      assigneeId: responsable.id,
      status: "PENDIENTE",
      dueDate: fecha,
      fechaInicio: fecha,
      orden: (tope._max.orden ?? -1) + 1,
      contenido: {
        create: {
          codigo: `C${randomUUID().slice(0, 8).toUpperCase()}`,
          frente: "ESCUELA_CIFES",
          tipo: "Video",
          fechaEntrega: fecha,
        },
      },
    },
    include: { contenido: true, assignee: { select: { name: true } } },
  })
  await sincronizarAsignados(tarea.id, [responsable.id])
  await anotar(tarea.id, actor.id, [{ campo: "creacion", valorAnterior: "", valorNuevo: titulo }])
  return {
    tareaId: tarea.id,
    proyectoId: proyecto.id,
    codigo: tarea.contenido?.codigo || "",
    titulo,
    frente: "ESCUELA_CIFES",
    tipo: "Video",
    canal: "",
    formato: "",
    fechaEntrega: input.fecha,
    fechaPublicacion: null,
    semana: "",
    estado: "PENDIENTE" as const,
    responsableId: responsable.id,
    responsable: responsable.name,
    puedeEditar: true,
    puedeGestionar: true,
    creadoPorId: actor.id,
    videosPorDia: 3,
    observaciones: [],
    enlaces: [],
    criterioAceptacion: "",
    adjuntos: 0,
    linkVideo: "",
  }
}

export async function renombrarPieza(actor: Actor, input: { tareaId: string; titulo: string }) {
  const pieza = await piezaGestionable(actor, input.tareaId)
  const titulo = input.titulo.trim()
  if (titulo.length < 3) throw new DomainError("Escriba al menos 3 caracteres.")
  if (titulo === pieza.tarea.title) return titulo
  await prisma.tarea.update({ where: { id: pieza.tareaId }, data: { title: titulo } })
  await anotar(pieza.tareaId, actor.id, [{ campo: "titulo", valorAnterior: pieza.tarea.title, valorNuevo: titulo }])
  return titulo
}

export async function moverPieza(actor: Actor, input: { tareaId: string; fecha: string }) {
  const pieza = await piezaGestionable(actor, input.tareaId)
  const fecha = fechaValida(input.fecha)
  const anterior = pieza.fechaEntrega.toISOString().slice(0, 10)
  if (anterior === input.fecha) return input.fecha
  await prisma.$transaction([
    prisma.contenidoPieza.update({ where: { id: pieza.id }, data: { fechaEntrega: fecha } }),
    prisma.tarea.update({ where: { id: pieza.tareaId }, data: { dueDate: fecha } }),
  ])
  await anotar(pieza.tareaId, actor.id, [{ campo: "fechaEntrega", valorAnterior: anterior, valorNuevo: input.fecha }])
  return input.fecha
}

export async function reasignarPieza(actor: Actor, input: { tareaId: string; responsableId: string | null }) {
  const pieza = await piezaGestionable(actor, input.tareaId)
  const responsable = input.responsableId
    ? await prisma.user.findFirst({ where: { id: input.responsableId, active: true, deactivatedAt: null }, select: { id: true, name: true } })
    : null
  if (input.responsableId && !responsable) throw new DomainError("Elija un responsable activo.")
  const anterior = pieza.tarea.assignee?.name || "Sin asignar"
  const nuevo = responsable?.name || "Sin asignar"
  if (anterior === nuevo && pieza.tarea.assigneeId === (responsable?.id || null)) return { responsableId: responsable?.id || null, responsable: nuevo }
  await sincronizarAsignados(pieza.tareaId, responsable ? [responsable.id] : [])
  await anotar(pieza.tareaId, actor.id, [{ campo: "responsable", valorAnterior: anterior, valorNuevo: nuevo }])
  return { responsableId: responsable?.id || null, responsable: nuevo }
}

export async function archivarPieza(actor: Actor, tareaId: string) {
  const pieza = await piezaGestionable(actor, tareaId)
  if (pieza.archivada) return
  await prisma.contenidoPieza.update({ where: { id: pieza.id }, data: { archivada: true } })
  await anotar(pieza.tareaId, actor.id, [{ campo: "eliminacion", valorAnterior: pieza.tarea.title, valorNuevo: "Eliminó la pieza" }])
}

export async function restaurarPieza(actor: Actor, tareaId: string) {
  const pieza = await piezaGestionable(actor, tareaId)
  if (!pieza.archivada) return
  await prisma.contenidoPieza.update({ where: { id: pieza.id }, data: { archivada: false } })
  await anotar(pieza.tareaId, actor.id, [{ campo: "restauracion", valorAnterior: "", valorNuevo: "Restauró la pieza" }])
}

export async function programarPublicacion(actor: Actor, input: { tareaId: string; fecha: string }) {
  const pieza = await piezaGestionable(actor, input.tareaId)
  const fecha = fechaValida(input.fecha)
  const anterior = pieza.fechaPublicacionPlan ? pieza.fechaPublicacionPlan.toISOString().slice(0, 10) : ""
  if (anterior === input.fecha) return input.fecha
  await prisma.contenidoPieza.update({ where: { id: pieza.id }, data: { fechaPublicacionPlan: fecha } })
  await anotar(pieza.tareaId, actor.id, [{ campo: "fechaPublicacion", valorAnterior: anterior, valorNuevo: input.fecha }])
  return input.fecha
}

export async function publicarPieza(actor: Actor, input: { tareaId: string; url: string }) {
  const pieza = await piezaGestionable(actor, input.tareaId)
  if (pieza.tarea.status !== "HECHA") throw new DomainError("Marque la pieza como hecha antes de publicarla.")
  const url = urlPublica(input.url)
  if (!url) throw new DomainError("El enlace debe empezar por http:// o https://.")
  const red = redDeUrl(url)
  await prisma.contenidoPieza.update({ where: { id: pieza.id }, data: { linkPublicacion: url, red, publicadoEn: new Date() } })
  await anotar(pieza.tareaId, actor.id, [{ campo: "publicacion", valorAnterior: pieza.linkPublicacion || "", valorNuevo: url }])
  return { url, red }
}

export async function despublicarPieza(actor: Actor, tareaId: string) {
  const pieza = await piezaGestionable(actor, tareaId)
  const anterior = pieza.linkPublicacion || ""
  await prisma.contenidoPieza.update({ where: { id: pieza.id }, data: { linkPublicacion: null, red: null, publicadoEn: null } })
  await anotar(pieza.tareaId, actor.id, [{ campo: "publicacion", valorAnterior: anterior, valorNuevo: "Deshizo la publicación" }])
}
