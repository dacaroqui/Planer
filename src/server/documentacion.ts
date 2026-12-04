import { randomUUID } from "node:crypto"
import { DomainError, PermisoDenegado, type Actor } from "@/lib/domain"
import { MENSAJE_SIN_ALMACEN, driverEvidencias, obtenerAlmacenEvidencias } from "@/lib/evidencias-almacen"
import { motivoEvidencia, nombreEvidencia } from "@/lib/evidencias"
import { puedeEditarPlan } from "@/lib/plan-trabajo"
import { prisma } from "@/lib/prisma"
import { urlPublica } from "@/lib/contenidos"
import { listarProyectos } from "@/server/proyectos"

async function verProyecto(actor: Actor, proyectoId: string) {
  const visible = (await listarProyectos(actor)).find((item) => item.id === proyectoId)
  if (!visible) throw new PermisoDenegado("No puede ver este proyecto.")
  return visible
}

function exigirEditor(actor: Actor, team: string | null) {
  if (!puedeEditarPlan(actor, team)) throw new PermisoDenegado("Solo el líder del área o un administrador edita la documentación.")
}

async function anotar(proyectoId: string, usuarioId: string, campo: string, valorAnterior: string, valorNuevo: string) {
  if (valorAnterior === valorNuevo) return
  await prisma.proyectoHistorial.create({ data: { proyectoId, usuarioId, campo, valorAnterior, valorNuevo } })
}

export async function guardarNotasProyecto(actor: Actor, input: { proyectoId: string; notas: string }) {
  const proyecto = await verProyecto(actor, input.proyectoId)
  exigirEditor(actor, proyecto.team)
  const actual = await prisma.proyecto.findUniqueOrThrow({ where: { id: proyecto.id }, select: { notas: true } })
  const notas = input.notas.trim()
  await prisma.proyecto.update({ where: { id: proyecto.id }, data: { notas: notas || null } })
  await anotar(proyecto.id, actor.id, "notas", actual.notas || "", notas)
  return notas
}

export async function crearEnlaceProyecto(actor: Actor, input: { proyectoId: string; url: string; titulo: string }) {
  const proyecto = await verProyecto(actor, input.proyectoId)
  exigirEditor(actor, proyecto.team)
  const url = urlPublica(input.url)
  if (!url) throw new DomainError("El enlace debe empezar por http:// o https://.")
  const titulo = input.titulo.trim()
  const enlace = await prisma.proyectoEnlace.create({ data: { proyectoId: proyecto.id, url, titulo: titulo || null, creadoPorId: actor.id } })
  await anotar(proyecto.id, actor.id, "enlace", "", titulo ? `${titulo} · ${url}` : url)
  return { id: enlace.id, url: enlace.url, titulo: enlace.titulo || "" }
}

export async function editarEnlaceProyecto(actor: Actor, input: { id: string; url: string; titulo: string }) {
  const enlace = await prisma.proyectoEnlace.findUnique({ where: { id: input.id }, include: { proyecto: true } })
  if (!enlace) throw new DomainError("El enlace no existe.")
  await verProyecto(actor, enlace.proyectoId)
  exigirEditor(actor, enlace.proyecto.team)
  const url = urlPublica(input.url)
  if (!url) throw new DomainError("El enlace debe empezar por http:// o https://.")
  const titulo = input.titulo.trim()
  const anterior = enlace.titulo ? `${enlace.titulo} · ${enlace.url}` : enlace.url
  const nuevo = titulo ? `${titulo} · ${url}` : url
  await prisma.proyectoEnlace.update({ where: { id: enlace.id }, data: { url, titulo: titulo || null } })
  await anotar(enlace.proyectoId, actor.id, "enlace", anterior, nuevo)
  return { id: enlace.id, url, titulo }
}

export async function eliminarEnlaceProyecto(actor: Actor, id: string) {
  const enlace = await prisma.proyectoEnlace.findUnique({ where: { id }, include: { proyecto: true } })
  if (!enlace) throw new DomainError("El enlace no existe.")
  await verProyecto(actor, enlace.proyectoId)
  exigirEditor(actor, enlace.proyecto.team)
  await prisma.proyectoEnlace.delete({ where: { id } })
  await anotar(enlace.proyectoId, actor.id, "enlace", enlace.titulo ? `${enlace.titulo} · ${enlace.url}` : enlace.url, "")
}

export async function guardarArchivoProyecto(actor: Actor, input: { proyectoId: string; nombre: string; mime: string; bytes: Buffer }) {
  const proyecto = await verProyecto(actor, input.proyectoId)
  exigirEditor(actor, proyecto.team)
  if (driverEvidencias() === "no configurado") throw new DomainError(MENSAJE_SIN_ALMACEN)
  const motivo = motivoEvidencia(input.nombre, input.bytes.length, input.mime)
  if (motivo) throw new DomainError(motivo)
  const nombre = nombreEvidencia(input.nombre)
  const ruta = `proyectos/${proyecto.id}/${randomUUID()}-${nombre}`
  await obtenerAlmacenEvidencias().guardar(ruta, input.bytes, input.mime || "application/octet-stream")
  const archivo = await prisma.proyectoAdjunto.create({
    data: { proyectoId: proyecto.id, nombre, mime: input.mime || "application/octet-stream", size: input.bytes.length, path: ruta, subidoPorId: actor.id },
  })
  await anotar(proyecto.id, actor.id, "archivo", "", nombre)
  return { id: archivo.id, nombre: archivo.nombre, size: archivo.size }
}

export async function leerArchivoProyecto(actor: Actor, id: string) {
  const archivo = await prisma.proyectoAdjunto.findUnique({ where: { id } })
  if (!archivo) return null
  await verProyecto(actor, archivo.proyectoId)
  return archivo
}
