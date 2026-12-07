import { NextResponse } from "next/server"
import { pdfInforme, pdfInformePersona } from "@/lib/informe-pdf"
import { armarInforme, armarInformePersona } from "@/server/informe"
import { requireActor } from "@/server/session"

export const runtime = "nodejs"

function archivo(nombre: string) {
  const limpio = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
  return limpio || "persona"
}

export async function GET(request: Request) {
  const actor = await requireActor()
  const url = new URL(request.url)
  const filtros = {
    semana: url.searchParams.get("semana") || undefined,
    area: url.searchParams.get("area") || undefined,
    proyectoId: url.searchParams.get("proyecto") || undefined,
  }
  const persona = url.searchParams.get("persona")
  if (persona) {
    const datos = await armarInformePersona(actor, { ...filtros, personaId: persona })
    if (!datos) return NextResponse.json({ error: "No puede ver el informe de esa persona." }, { status: 403 })
    const buffer = await pdfInformePersona(datos)
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="informe-${archivo(datos.nombre)}-${datos.semana}.pdf"`,
      },
    })
  }
  const datos = await armarInforme(actor, filtros)
  const buffer = await pdfInforme(datos)
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="informe-${datos.semana}.pdf"`,
    },
  })
}
