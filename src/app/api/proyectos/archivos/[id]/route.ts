import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { toActor } from "@/lib/actor"
import { driverEvidencias, obtenerAlmacenEvidencias } from "@/lib/evidencias-almacen"
import { prisma } from "@/lib/prisma"
import { cuerpoSinSesion } from "@/lib/rutas-publicas"
import { PermisoDenegado } from "@/lib/domain"
import { leerArchivoProyecto } from "@/server/documentacion"

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth()
  const email = session?.user?.email?.toLowerCase()
  if (!email) return NextResponse.json(cuerpoSinSesion(), { status: 401 })
  const user = await prisma.user.findUnique({ where: { email }, include: { areaRoles: true } })
  if (!user?.active || user.pendiente || user.deactivatedAt) return new NextResponse("Usuario inactivo.", { status: 403 })
  const { id } = await context.params
  try {
    const archivo = await leerArchivoProyecto(toActor(user), id)
    if (!archivo) return new NextResponse("No encontrado.", { status: 404 })
    const almacen = obtenerAlmacenEvidencias()
    if (driverEvidencias() === "supabase" && almacen.urlFirmada) return NextResponse.redirect(await almacen.urlFirmada(archivo.path, 120))
    const bytes = await almacen.leer(archivo.path)
    if (!bytes) return new NextResponse("No encontrado.", { status: 404 })
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": archivo.mime || "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(archivo.nombre)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    if (error instanceof PermisoDenegado) return new NextResponse("No encontrado.", { status: 404 })
    return new NextResponse("No encontrado.", { status: 404 })
  }
}
