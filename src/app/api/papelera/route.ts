import { PermisoDenegado, DomainError } from "@/lib/domain"
import { cuerpoSinSesion } from "@/lib/rutas-publicas"
import { esRedirectDeLogin, relanzarNavegacion } from "@/lib/navegacion"
import { requireActor } from "@/server/session"
import { responderPapelera, type TipoPapelera } from "@/server/papelera"

export async function POST(request: Request) {
  try {
    const actor = await requireActor()
    const cuerpo = await request.json() as { accion?: "eliminar" | "restaurar" | "purgar"; tipo?: TipoPapelera; id?: string; nombre?: string }
    if (!cuerpo.accion || (cuerpo.tipo !== "proyecto" && cuerpo.tipo !== "entregable") || !cuerpo.id) {
      return Response.json({ error: "La solicitud no es válida." }, { status: 400 })
    }
    const resultado = await responderPapelera(actor, { accion: cuerpo.accion, tipo: cuerpo.tipo, id: cuerpo.id, nombre: cuerpo.nombre })
    return Response.json(resultado.cuerpo, { status: resultado.status })
  } catch (error) {
    if (esRedirectDeLogin(error)) return Response.json(cuerpoSinSesion(), { status: 401 })
    relanzarNavegacion(error)
    if (error instanceof PermisoDenegado) return Response.json({ error: error.message }, { status: 403 })
    if (error instanceof DomainError) return Response.json({ error: error.message }, { status: 400 })
    console.error(error)
    return Response.json({ error: "No se pudo actualizar la papelera." }, { status: 500 })
  }
}
