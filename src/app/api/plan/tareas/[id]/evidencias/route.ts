import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { toActor } from "@/lib/actor"
import { prisma } from "@/lib/prisma"
import { cuerpoSinSesion } from "@/lib/rutas-publicas"
import { estadoHttpAdjunto } from "@/lib/adjuntos-errores"
import { motivoAdjunto } from "@/lib/adjuntos-permitidos"
import {
  completarAdjuntoOneDrive,
  eliminarAdjuntoOneDrive,
  exigirPermisoAdjunto,
  iniciarSesionAdjunto,
  listarAdjuntosOneDrive,
  subirAdjuntoOneDrive,
} from "@/server/adjuntos-onedrive"

export const runtime = "nodejs"
export const maxDuration = 60

async function actorDeSesion() {
  const session = await auth()
  const email = session?.user?.email?.toLowerCase()
  if (!email) return null
  const user = await prisma.user.findUnique({ where: { email }, include: { areaRoles: true } })
  if (!user?.active || user.pendiente || user.deactivatedAt) return null
  return toActor(user)
}

function responder(error: unknown) {
  const cuerpo = estadoHttpAdjunto(error)
  return NextResponse.json({ error: cuerpo.error }, { status: cuerpo.status })
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await actorDeSesion()
  if (!actor) return NextResponse.json(cuerpoSinSesion(), { status: 401 })
  const { id } = await context.params
  try {
    const lista = await listarAdjuntosOneDrive(actor, id)
    return NextResponse.json(lista)
  } catch (error) {
    return responder(error)
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await actorDeSesion()
  if (!actor) return NextResponse.json(cuerpoSinSesion(), { status: 401 })
  const { id } = await context.params
  try {
    const tipo = request.headers.get("content-type") || ""
    if (tipo.includes("application/json")) {
      const cuerpo = await request.json() as {
        iniciar?: boolean
        completar?: boolean
        nombre?: string
        mime?: string
        size?: number
        driveItemId?: string
      }
      const nombre = String(cuerpo.nombre || "")
      const mime = String(cuerpo.mime || "")
      if (cuerpo.iniciar) {
        const sesion = await iniciarSesionAdjunto(actor, { tareaId: id, nombre, mime, size: Number(cuerpo.size) })
        return NextResponse.json(sesion)
      }
      if (cuerpo.completar) {
        const evidencia = await completarAdjuntoOneDrive(actor, {
          tareaId: id,
          nombre,
          mime,
          driveItemId: String(cuerpo.driveItemId || ""),
        })
        return NextResponse.json({ evidencia })
      }
      return NextResponse.json({ error: "Falta el archivo." }, { status: 400 })
    }
    await exigirPermisoAdjunto(actor, id)
    const formulario = await request.formData()
    const archivo = formulario.get("archivo")
    if (!(archivo instanceof File)) return NextResponse.json({ error: "Falta el archivo." }, { status: 400 })
    const motivo = motivoAdjunto(archivo.name, archivo.size, archivo.type)
    if (motivo) return NextResponse.json({ error: motivo }, { status: 400 })
    const evidencia = await subirAdjuntoOneDrive(actor, {
      tareaId: id,
      nombre: archivo.name,
      mime: archivo.type,
      bytes: Buffer.from(await archivo.arrayBuffer()),
    })
    return NextResponse.json({ evidencia })
  } catch (error) {
    return responder(error)
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await actorDeSesion()
  if (!actor) return NextResponse.json(cuerpoSinSesion(), { status: 401 })
  const { id } = await context.params
  const adjuntoId = new URL(request.url).searchParams.get("id") || ""
  if (!adjuntoId) return NextResponse.json({ error: "Falta el archivo." }, { status: 400 })
  try {
    await eliminarAdjuntoOneDrive(actor, id, adjuntoId)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return responder(error)
  }
}
