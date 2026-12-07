import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { toActor } from "@/lib/actor"
import { prisma } from "@/lib/prisma"
import { cuerpoSinSesion } from "@/lib/rutas-publicas"
import { estadoHttpAdjunto } from "@/lib/adjuntos-errores"
import { PermisoDenegado } from "@/lib/domain"
import { obtenerAlmacenEvidencias } from "@/lib/evidencias-almacen"
import { leerVistaAdjunto } from "@/server/adjuntos-onedrive"

export const runtime = "nodejs"

async function actorDeSesion() {
  const session = await auth()
  const email = session?.user?.email?.toLowerCase()
  if (!email) return null
  const user = await prisma.user.findUnique({ where: { email }, include: { areaRoles: true } })
  if (!user?.active || user.pendiente || user.deactivatedAt) return null
  return toActor(user)
}

export async function GET(request: Request, context: { params: Promise<{ id: string; adjuntoId: string }> }) {
  const actor = await actorDeSesion()
  if (!actor) return NextResponse.json(cuerpoSinSesion(), { status: 401 })
  const { id, adjuntoId } = await context.params
  const vista = new URL(request.url).searchParams.get("vista") || ""
  try {
    const archivo = await leerVistaAdjunto(actor, id, adjuntoId, vista)
    if (!archivo) return new NextResponse("No encontrado.", { status: 404 })
    if (archivo.local) {
      const bytes = await obtenerAlmacenEvidencias().leer(archivo.adjunto.path)
      if (!bytes) return new NextResponse("No encontrado.", { status: 404 })
      const texto = vista === "texto"
      return new NextResponse(new Uint8Array(bytes), {
        headers: {
          "Content-Type": texto ? "text/plain; charset=utf-8" : (archivo.adjunto.mime || "application/octet-stream"),
          "Content-Disposition": `${texto ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(archivo.adjunto.nombre)}`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      })
    }
    const texto = vista === "texto"
    const mime = vista === "miniatura" ? archivo.mime : texto ? "text/plain; charset=utf-8" : (archivo.mime || "application/octet-stream")
    return new NextResponse(new Uint8Array(archivo.bytes), {
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `${vista === "miniatura" || texto ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(archivo.nombre)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    if (error instanceof PermisoDenegado) return new NextResponse("No encontrado.", { status: 404 })
    const cuerpo = estadoHttpAdjunto(error)
    return NextResponse.json({ error: cuerpo.error }, { status: cuerpo.status })
  }
}
