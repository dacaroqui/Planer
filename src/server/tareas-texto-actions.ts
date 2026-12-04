"use server"

import { revalidatePath } from "next/cache"
import { DomainError, PermisoDenegado } from "@/lib/domain"
import type { TareaLista } from "@/lib/tareas-texto"
import { requireActor } from "@/server/session"
import { crearTareasDesdeTexto, proponerTareasDesdeTexto } from "@/server/tareas-texto"

function fallo(error: unknown) {
  if (error instanceof PermisoDenegado || error instanceof DomainError) return { ok: false as const, error: error.message }
  console.error(error)
  return { ok: false as const, error: "No se pudo generar las tareas." }
}

export async function proponerTareasTextoAction(input: { proyectoId: string; texto: string }) {
  const actor = await requireActor()
  try {
    const propuesta = await proponerTareasDesdeTexto(actor, input)
    return { ok: true as const, ...propuesta }
  } catch (error) {
    return fallo(error)
  }
}

export async function crearTareasTextoAction(input: { proyectoId: string; tareas: TareaLista[] }) {
  const actor = await requireActor()
  try {
    const ids = await crearTareasDesdeTexto(actor, input)
    revalidatePath("/plan")
    revalidatePath("/proyectos")
    revalidatePath(`/proyectos/${input.proyectoId}`)
    return { ok: true as const, creadas: ids.length }
  } catch (error) {
    return fallo(error)
  }
}
