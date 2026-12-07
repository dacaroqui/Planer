"use server"

import { revalidatePath } from "next/cache"
import { DomainError, PermisoDenegado } from "@/lib/domain"
import { requireActor } from "@/server/session"
import { archivarPieza, crearPiezaContenido, despublicarPieza, moverPieza, programarPublicacion, publicarPieza, reasignarPieza, renombrarPieza, restaurarPieza } from "@/server/contenidos-edicion"

function fallo(error: unknown) {
  if (error instanceof PermisoDenegado || error instanceof DomainError) return { ok: false as const, error: error.message }
  console.error(error)
  return { ok: false as const, error: "No se pudo guardar la pieza." }
}

function refrescar() {
  revalidatePath("/plan")
}

export async function crearPiezaContenidoAction(input: { proyectoId: string; titulo: string; fecha: string; responsableId?: string | null }) {
  const actor = await requireActor()
  try {
    const pieza = await crearPiezaContenido(actor, input)
    refrescar()
    return { ok: true as const, pieza }
  } catch (error) {
    return fallo(error)
  }
}

export async function renombrarPiezaAction(input: { tareaId: string; titulo: string }) {
  const actor = await requireActor()
  try {
    const titulo = await renombrarPieza(actor, input)
    refrescar()
    return { ok: true as const, titulo }
  } catch (error) {
    return fallo(error)
  }
}

export async function moverPiezaAction(input: { tareaId: string; fecha: string }) {
  const actor = await requireActor()
  try {
    const fecha = await moverPieza(actor, input)
    refrescar()
    return { ok: true as const, fecha }
  } catch (error) {
    return fallo(error)
  }
}

export async function reasignarPiezaAction(input: { tareaId: string; responsableId: string | null }) {
  const actor = await requireActor()
  try {
    const responsable = await reasignarPieza(actor, input)
    refrescar()
    return { ok: true as const, ...responsable }
  } catch (error) {
    return fallo(error)
  }
}

export async function archivarPiezaAction(tareaId: string) {
  const actor = await requireActor()
  try {
    await archivarPieza(actor, tareaId)
    refrescar()
    return { ok: true as const }
  } catch (error) {
    return fallo(error)
  }
}

export async function restaurarPiezaAction(tareaId: string) {
  const actor = await requireActor()
  try {
    await restaurarPieza(actor, tareaId)
    refrescar()
    return { ok: true as const }
  } catch (error) {
    return fallo(error)
  }
}

export async function programarPublicacionAction(input: { tareaId: string; fecha: string }) {
  const actor = await requireActor()
  try {
    const fecha = await programarPublicacion(actor, input)
    refrescar()
    return { ok: true as const, fecha }
  } catch (error) {
    return fallo(error)
  }
}

export async function publicarPiezaAction(input: { tareaId: string; url: string }) {
  const actor = await requireActor()
  try {
    const publicado = await publicarPieza(actor, input)
    refrescar()
    return { ok: true as const, ...publicado }
  } catch (error) {
    return fallo(error)
  }
}

export async function despublicarPiezaAction(tareaId: string) {
  const actor = await requireActor()
  try {
    await despublicarPieza(actor, tareaId)
    refrescar()
    return { ok: true as const }
  } catch (error) {
    return fallo(error)
  }
}
