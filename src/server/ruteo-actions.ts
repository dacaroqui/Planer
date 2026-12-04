"use server"

import { revalidatePath } from "next/cache"
import { DomainError, PermisoDenegado } from "@/lib/domain"
import { relanzarNavegacion } from "@/lib/navegacion"
import { requireActor } from "@/server/session"
import { guardarRuteoEmpresa } from "@/server/ruteo-empresa"

export async function guardarRuteoAction(input: { empresaId: string; userIds: string[] }) {
  const actor = await requireActor()
  try {
    await guardarRuteoEmpresa(actor, input)
    revalidatePath("/admin/ruteo")
    revalidatePath("/mis-solicitudes/radicar")
    return { ok: true as const }
  } catch (error) {
    relanzarNavegacion(error)
    if (error instanceof PermisoDenegado || error instanceof DomainError) return { ok: false as const, error: error.message }
    console.error(error)
    return { ok: false as const, error: "No se pudo guardar el ruteo." }
  }
}
