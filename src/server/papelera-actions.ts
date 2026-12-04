"use server"

import { revalidatePath } from "next/cache"
import { DomainError, PermisoDenegado } from "@/lib/domain"
import { relanzarNavegacion } from "@/lib/navegacion"
import { requireActor } from "@/server/session"
import { eliminarEnPapelera, prepararBorrado, purgarDePapelera, restaurarDePapelera, type TipoPapelera } from "@/server/papelera"

export type ResultadoPapelera = { ok: true; message: string; nombre?: string; tareas?: number; entregables?: number } | { ok: false; error: string; status?: number }

function fallo(error: unknown): ResultadoPapelera {
  relanzarNavegacion(error)
  if (error instanceof PermisoDenegado) return { ok: false, error: error.message, status: error.status }
  if (error instanceof DomainError) return { ok: false, error: error.message }
  console.error(error)
  return { ok: false, error: "No se pudo actualizar la papelera." }
}

function refrescar() {
  revalidatePath("/plan", "layout")
  revalidatePath("/planner")
  revalidatePath("/proyectos")
  revalidatePath("/admin/papelera")
  revalidatePath("/informes")
  revalidatePath("/rendimiento")
}

export async function prepararBorradoAction(input: { tipo: TipoPapelera; id: string }): Promise<ResultadoPapelera> {
  try {
    const actor = await requireActor()
    const resumen = await prepararBorrado(actor, input.tipo, input.id)
    return { ok: true, message: resumen.nombre, nombre: resumen.nombre, tareas: resumen.tareas, entregables: resumen.entregables }
  } catch (error) {
    return fallo(error)
  }
}

export async function eliminarPapeleraAction(input: { tipo: TipoPapelera; id: string }): Promise<ResultadoPapelera> {
  try {
    const actor = await requireActor()
    const resultado = await eliminarEnPapelera(actor, input.tipo, input.id)
    refrescar()
    return { ok: true, message: resultado.mensaje, nombre: resultado.nombre }
  } catch (error) {
    return fallo(error)
  }
}

export async function restaurarPapeleraAction(input: { tipo: TipoPapelera; id: string }): Promise<ResultadoPapelera> {
  try {
    const actor = await requireActor()
    await restaurarDePapelera(actor, input.tipo, input.id)
    refrescar()
    return { ok: true, message: "Restaurado." }
  } catch (error) {
    return fallo(error)
  }
}

export async function purgarPapeleraAction(input: { tipo: TipoPapelera; id: string; nombre: string }): Promise<ResultadoPapelera> {
  try {
    const actor = await requireActor()
    await purgarDePapelera(actor, input.tipo, input.id, input.nombre)
    refrescar()
    return { ok: true, message: "Eliminado definitivamente." }
  } catch (error) {
    return fallo(error)
  }
}

