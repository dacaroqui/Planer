import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { toActor } from "@/lib/actor"
import { prisma } from "@/lib/prisma"
import { cuerpoSinSesion } from "@/lib/rutas-publicas"
import { DomainError, PermisoDenegado } from "@/lib/domain"
import { guardarArchivoProyecto } from "@/server/documentacion"

async function actorDeSesion() {
  const session = await auth()
  const email = session?.user?.email?.toLowerCase()
  if (!email) return null
  const user = await prisma.user.findUnique({ where: { email }, include: { areaRoles: true } })
  if (!user?.active || user.pendiente || user.deactivatedAt) return null
  return toActor(user)
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await actorDeSesion()
  if (!actor) return NextResponse.json(cuerpoSinSesion(), { status: 401 })
  const { id } = await context.params
  const formulario = await request.formData()
  const archivo = formulario.get("archivo")
  if (!(archivo instanceof File)) return NextResponse.json({ error: "Falta el archivo." }, { status: 400 })
  try {
    const guardado = await guardarArchivoProyecto(actor, {
      proyectoId: id,
      nombre: archivo.name,
      mime: archivo.type,
      bytes: Buffer.from(await archivo.arrayBuffer()),
    })
    return NextResponse.json({ archivo: guardado })
  } catch (error) {
    const mensaje = error instanceof DomainError || error instanceof PermisoDenegado ? error.message : "No se pudo subir el archivo."
    const status = error instanceof PermisoDenegado ? 403 : 400
    return NextResponse.json({ error: mensaje }, { status })
  }
}
