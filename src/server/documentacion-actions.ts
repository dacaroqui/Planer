"use server"

import { revalidatePath } from "next/cache"
import { DatoPersonalError } from "@/lib/datos-personales"
import { DomainError, PermisoDenegado } from "@/lib/domain"
import { requireActor } from "@/server/session"
import { crearEnlaceProyecto, editarEnlaceProyecto, eliminarEnlaceProyecto, guardarNotasProyecto } from "@/server/documentacion"

export type ResultadoDoc = { ok: true } | { ok: false; error: string }

function fallo(error: unknown): ResultadoDoc {
  if (error instanceof PermisoDenegado || error instanceof DomainError || error instanceof DatoPersonalError) return { ok: false, error: error.message }
  console.error(error)
  return { ok: false, error: "No se pudo guardar la documentación." }
}

export async function guardarNotasProyectoAction(input: { proyectoId: string; notas: string }): Promise<ResultadoDoc> {
  try {
    await guardarNotasProyecto(await requireActor(), input)
    revalidatePath(`/proyectos/${input.proyectoId}`)
    return { ok: true }
  } catch (error) {
    return fallo(error)
  }
}

export async function crearEnlaceProyectoAction(input: { proyectoId: string; url: string; titulo: string }): Promise<ResultadoDoc & { enlace?: { id: string; url: string; titulo: string } }> {
  try {
    const enlace = await crearEnlaceProyecto(await requireActor(), input)
    revalidatePath(`/proyectos/${input.proyectoId}`)
    return { ok: true, enlace }
  } catch (error) {
    return fallo(error)
  }
}

export async function editarEnlaceProyectoAction(input: { id: string; proyectoId: string; url: string; titulo: string }): Promise<ResultadoDoc> {
  try {
    await editarEnlaceProyecto(await requireActor(), input)
    revalidatePath(`/proyectos/${input.proyectoId}`)
    return { ok: true }
  } catch (error) {
    return fallo(error)
  }
}

export async function eliminarEnlaceProyectoAction(input: { id: string; proyectoId: string }): Promise<ResultadoDoc> {
  try {
    await eliminarEnlaceProyecto(await requireActor(), input.id)
    revalidatePath(`/proyectos/${input.proyectoId}`)
    return { ok: true }
  } catch (error) {
    return fallo(error)
  }
}
