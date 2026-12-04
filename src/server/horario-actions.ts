"use server"

import { revalidatePath } from "next/cache"
import { DomainError, PermisoDenegado } from "@/lib/domain"
import type { DiaHorario } from "@/lib/horario"
import { requireActor } from "@/server/session"
import { guardarHorario } from "@/server/horario"

export async function guardarHorarioAction(input: { userId: string; dias: DiaHorario[] }) {
  const actor = await requireActor()
  try {
    await guardarHorario(actor, input)
    revalidatePath("/personas")
    revalidatePath("/admin/usuarios")
    revalidatePath("/plan")
    return { ok: true as const, message: "Horario guardado." }
  } catch (error) {
    if (error instanceof PermisoDenegado || error instanceof DomainError) return { ok: false as const, error: error.message }
    console.error(error)
    return { ok: false as const, error: "No se pudo guardar el horario." }
  }
}
