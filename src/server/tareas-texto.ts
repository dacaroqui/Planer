import { DomainError, PermisoDenegado, type Actor } from "@/lib/domain"
import { puedeCrearEnPlan } from "@/lib/plan-trabajo"
import { prisma } from "@/lib/prisma"
import {
  LIMITE_TEXTO,
  MENSAJE_IA_NO_CONFIGURADA,
  MINIMO_TEXTO,
  normalizarPropuesta,
  promptTareas,
  propuestaDemostracion,
  tomarCupo,
  type TareaLista,
} from "@/lib/tareas-texto"
import { generarPropuesta, iaDisponible } from "@/server/ia-gateway"
import { crearActividadPlan, crearEntregable } from "@/server/plan-trabajo"

async function contextoProyecto(actor: Actor, proyectoId: string) {
  const proyecto = await prisma.proyecto.findUnique({
    where: { id: proyectoId },
    select: { id: true, name: true, team: true, leaderId: true, startsAt: true, targetAt: true },
  })
  if (!proyecto) throw new PermisoDenegado("No puede ver este proyecto.")
  if (!puedeCrearEnPlan(actor, proyecto.team)) throw new PermisoDenegado("No puede crear tareas en este proyecto.")
  const delEquipo = proyecto.team
    ? await prisma.user.findMany({
      where: { active: true, deactivatedAt: null, areaRoles: { some: { team: proyecto.team, role: { in: ["AGENTE", "LIDER"] } } } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    })
    : []
  const personas = [...delEquipo]
  if (!personas.some((persona) => persona.id === proyecto.leaderId)) {
    const lider = await prisma.user.findUnique({ where: { id: proyecto.leaderId }, select: { id: true, name: true, active: true } })
    if (lider?.active) personas.unshift({ id: lider.id, name: lider.name })
  }
  const entregables = await prisma.entregable.findMany({ where: { proyectoId }, select: { id: true, nombre: true } })
  return {
    proyecto,
    personas,
    entregables,
    inicio: proyecto.startsAt.toISOString().slice(0, 10),
    fin: proyecto.targetAt.toISOString().slice(0, 10),
  }
}

export async function proponerTareasDesdeTexto(actor: Actor, input: { proyectoId: string; texto: string }) {
  const texto = input.texto.trim()
  if (texto.length < MINIMO_TEXTO) throw new DomainError("Escriba al menos 20 caracteres para generar tareas.")
  if (texto.length > LIMITE_TEXTO) throw new DomainError("El texto puede tener hasta 8000 caracteres.")
  const contexto = await contextoProyecto(actor, input.proyectoId)
  if (!iaDisponible()) throw new DomainError(MENSAJE_IA_NO_CONFIGURADA)
  if (!tomarCupo(actor.id)) throw new DomainError("Espere un momento antes de generar más tareas.")
  const crudo = process.env.IA_DEMO === "1" && !process.env.VERCEL
    ? propuestaDemostracion(contexto.personas, contexto.inicio, contexto.fin)
    : await generarPropuesta(promptTareas({
      proyecto: contexto.proyecto.name,
      inicio: contexto.inicio,
      fin: contexto.fin,
      personas: contexto.personas.map((persona) => persona.name),
      entregables: contexto.entregables.map((item) => item.nombre),
      texto,
    }))
  const tareas = normalizarPropuesta(crudo, { inicio: contexto.inicio, fin: contexto.fin, personas: contexto.personas })
  if (tareas.length === 0) throw new DomainError("No se propusieron tareas. Pruebe con un texto más concreto.")
  return { tareas, personas: contexto.personas }
}

function normalizarNombre(valor: string) {
  return valor.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim()
}

export async function crearTareasDesdeTexto(actor: Actor, input: { proyectoId: string; tareas: TareaLista[] }) {
  if (input.tareas.length === 0) throw new DomainError("No hay tareas para crear.")
  if (input.tareas.length > 20) throw new DomainError("Puede crear hasta 20 tareas a la vez.")
  const contexto = await contextoProyecto(actor, input.proyectoId)
  const permitidos = new Set(contexto.personas.map((persona) => persona.id))
  const porNombre = new Map(contexto.entregables.map((item) => [normalizarNombre(item.nombre), item.id]))
  const ids: string[] = []
  for (const tarea of input.tareas) {
    const titulo = tarea.titulo.trim()
    if (titulo.length < 3) continue
    let entregableId: string | null = null
    if (tarea.entregable.trim().length >= 3) {
      const clave = normalizarNombre(tarea.entregable)
      entregableId = porNombre.get(clave) || null
      if (!entregableId) {
        const creado = await crearEntregable(actor, { proyectoId: input.proyectoId, nombre: tarea.entregable.trim() })
        entregableId = creado.id
        porNombre.set(clave, creado.id)
      }
    }
    const creada = await crearActividadPlan(actor, {
      proyectoId: input.proyectoId,
      titulo,
      assigneeId: tarea.responsableId && permitidos.has(tarea.responsableId) ? tarea.responsableId : null,
      fechaInicio: tarea.fechaInicio,
      fechaFin: tarea.fechaFin,
      entregableId,
      kpiNombre: tarea.kpiExitoNombre,
      kpiMeta: tarea.kpiExitoMeta,
      kpiUnidad: tarea.kpiExitoUnidad,
      kpiOperacion: tarea.kpiOperacionNombre,
      kpiOperacionMeta: tarea.kpiOperacionMeta,
      kpiOperacionUnidad: tarea.kpiOperacionUnidad,
    })
    if (tarea.descripcion.trim()) {
      await prisma.tareaObservacion.create({ data: { tareaId: creada.id, autorId: actor.id, cuerpo: tarea.descripcion.trim() } })
    }
    await prisma.tareaHistorial.create({
      data: { tareaId: creada.id, usuarioId: actor.id, campo: "origen", valorAnterior: "", valorNuevo: "Creada desde texto" },
    })
    ids.push(creada.id)
  }
  if (ids.length === 0) throw new DomainError("Escriba al menos una tarea con título.")
  return ids
}
