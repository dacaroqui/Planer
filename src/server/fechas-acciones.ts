"use server"

import { revalidatePath } from "next/cache"
import { DomainError, PermisoDenegado, type Actor } from "@/lib/domain"
import { esAdmin } from "@/lib/permissions"
import type { EspacioFecha, TipoFecha } from "@/lib/fechas-especiales"
import { requireActor } from "@/server/session"
import { eliminarFechaEspecial, guardarFechaEspecial } from "@/server/fechas-especiales"

function puedeEditarFechas(actor: Actor) {
  return esAdmin(actor) || actor.memberships.some((item) => item.role === "LIDER")
}

function fallo(error: unknown) {
  if (error instanceof PermisoDenegado || error instanceof DomainError || error instanceof Error) {
    return { ok: false as const, error: error.message }
  }
  return { ok: false as const, error: "No se pudo guardar la fecha." }
}

export async function guardarFechaEspecialAction(input: {
  id?: string
  fecha: string
  nombre: string
  tipo: TipoFecha
  espacio: EspacioFecha
  recurrente: boolean
  nota: string
}) {
  const actor = await requireActor()
  if (!puedeEditarFechas(actor)) return { ok: false as const, error: "Solo un administrador o un líder edita las fechas." }
  try {
    await guardarFechaEspecial(input)
    revalidatePath("/fechas")
    revalidatePath("/plan")
    return { ok: true as const, message: "Fecha guardada." }
  } catch (error) {
    return fallo(error)
  }
}

export async function eliminarFechaEspecialAction(id: string) {
  const actor = await requireActor()
  if (!puedeEditarFechas(actor)) return { ok: false as const, error: "Solo un administrador o un líder elimina las fechas." }
  try {
    await eliminarFechaEspecial(id)
    revalidatePath("/fechas")
    revalidatePath("/plan")
    return { ok: true as const, message: "Fecha eliminada." }
  } catch (error) {
    return fallo(error)
  }
}
