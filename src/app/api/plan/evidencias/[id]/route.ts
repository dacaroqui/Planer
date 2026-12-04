import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { toActor } from "@/lib/actor"
import { driverEvidencias, obtenerAlmacenEvidencias } from "@/lib/evidencias-almacen"
import { miniaturaPdf } from "@/lib/pdf-miniatura"
import { prisma } from "@/lib/prisma"
import { cuerpoSinSesion } from "@/lib/rutas-publicas"
import { PermisoDenegado } from "@/lib/domain"
import { leerEvidencia } from "@/server/plan-trabajo"

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth()
  const email = session?.user?.email?.toLowerCase()
  if (!email) return NextResponse.json(cuerpoSinSesion(), { status: 401 })
  const user = await prisma.user.findUnique({ where: { email }, include: { areaRoles: true } })
  if (!user?.active || user.pendiente || user.deactivatedAt) return new NextResponse("Usuario inactivo.", { status: 403 })
  const { id } = await context.params
  try {
    const adjunto = await leerEvidencia(toActor(user), id)
    if (!adjunto) return new NextResponse("No encontrado.", { status: 404 })
    const almacen = obtenerAlmacenEvidencias()
    if (driverEvidencias() === "supabase" && almacen.urlFirmada) {
      const firmada = await almacen.urlFirmada(adjunto.path, 120)
      return NextResponse.redirect(firmada)
    }
    const bytes = await almacen.leer(adjunto.path)
    if (!bytes) return new NextResponse("No encontrado.", { status: 404 })
    const esPdf = adjunto.mime === "application/pdf" || adjunto.nombre.toLowerCase().endsWith(".pdf")
    if (esPdf && new URL(_request.url).searchParams.get("vista") === "miniatura") {
      const png = await miniaturaPdf(bytes)
      if (png) {
        return new NextResponse(new Uint8Array(png), {
          headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
        })
      }
    }
    const ver = adjunto.mime.startsWith("image/") || adjunto.mime.startsWith("video/") || esPdf || adjunto.nombre.toLowerCase().endsWith(".eml")
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": esPdf ? "application/pdf" : (adjunto.mime || "application/octet-stream"),
        "Content-Disposition": `${ver ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(adjunto.nombre)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    if (error instanceof PermisoDenegado) return new NextResponse("No encontrado.", { status: 404 })
    return new NextResponse("No encontrado.", { status: 404 })
  }
}
