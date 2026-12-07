import type { Actor } from "@/lib/domain"
import { puedeVerPlanner } from "@/lib/permissions"
import { personasPermitidas, type PersonaCandidata } from "@/lib/rendimiento"
import { avanceKpi, textoMedidaKpi } from "@/lib/plan-trabajo"

export type CorteInforme = { desde: string; hasta: string }

export type TareaCorte = {
  id: string
  titulo: string
  estado: "PENDIENTE" | "EN_CURSO" | "HECHA"
  hecha: boolean
  vence: string | null
  cerrada: string | null
  urgencia: string | null
  proyecto: string
  objetivoId: string | null
  objetivo: string | null
  entregable: string | null
  kpiNombre: string | null
  kpiActual: number | null
  kpiMeta: number | null
  kpiUnidad: string
  personas: string[]
  pieza: {
    codigo: string
    frente: string
    tipo: string
    canal: string
    fechaEntrega: string
    fechaPublicacion: string | null
  } | null
}

export type ObjetivoCorte = {
  id: string
  titulo: string
  kpis: { nombre: string; actual: number | null; meta: number | null; unidad: string }[]
}

export type CuboInforme = "termino" | "curso" | "vencido" | "proximo"

export type TareaInforme = {
  id: string
  titulo: string
  proyecto: string
  objetivo: string | null
  entregable: string | null
  vence: string | null
  urgencia: string | null
  kpi: string | null
  sinKpi: boolean
  sinFecha: boolean
  sinUrgencia: boolean
}

export type InformePersonaVista = InformePersonaDatos & {
  id: string
  nombre: string
  semana: string
  rotulo: string
  desde: string
  hasta: string
}

export type InformePersonaDatos = {
  termino: TareaInforme[]
  curso: TareaInforme[]
  vencido: TareaInforme[]
  proximo: TareaInforme[]
  pendientesDespues: number
  cumplimiento: { aTiempo: number; tarde: number; vencido: number }
  huecos: { sinKpi: number; sinFecha: number; sinUrgencia: number }
  objetivos: { id: string; titulo: string; hechas: number; total: number; kpis: { nombre: string; medida: string; avance: number }[] }[]
  piezas: { codigo: string; titulo: string; frente: string; tipo: string; canal: string; fechaEntrega: string; fechaPublicacion: string | null }[]
}

export function puedeVerInformePersona(actor: Actor, persona: PersonaCandidata) {
  if (!puedeVerPlanner(actor)) return false
  return personasPermitidas(actor, [persona]).some((item) => item.id === persona.id)
}

function enRango(dia: string | null, corte: CorteInforme) {
  return Boolean(dia && dia >= corte.desde && dia <= corte.hasta)
}

export function cuboTarea(tarea: Pick<TareaCorte, "hecha" | "estado" | "vence" | "cerrada">, corte: CorteInforme, hoy: string): CuboInforme | null {
  if (tarea.hecha) return enRango(tarea.cerrada, corte) ? "termino" : null
  if (tarea.vence && tarea.vence < corte.desde) return "vencido"
  if (tarea.vence && enRango(tarea.vence, corte)) {
    if (hoy > corte.hasta || (hoy >= corte.desde && tarea.vence < hoy)) return "vencido"
    return "proximo"
  }
  if (tarea.estado === "EN_CURSO") return "curso"
  return null
}

export function senalCumplimiento(tarea: Pick<TareaCorte, "hecha" | "vence" | "cerrada">, corte: CorteInforme, hoy: string) {
  if (tarea.hecha && enRango(tarea.cerrada, corte)) {
    if (!tarea.vence || (tarea.cerrada && tarea.cerrada <= tarea.vence)) return "a_tiempo" as const
    return "tarde" as const
  }
  if (!tarea.hecha && tarea.vence) {
    if (hoy < corte.desde) return tarea.vence < corte.desde ? "vencido" as const : null
    const tope = hoy > corte.hasta ? corte.hasta : hoy
    if (tarea.vence < corte.desde || (tarea.vence <= tope && tarea.vence <= corte.hasta)) return "vencido" as const
  }
  return null
}

function vistaTarea(tarea: TareaCorte): TareaInforme {
  const sinKpi = !tarea.kpiNombre
  return {
    id: tarea.id,
    titulo: tarea.titulo,
    proyecto: tarea.proyecto,
    objetivo: tarea.objetivo,
    entregable: tarea.entregable,
    vence: tarea.vence,
    urgencia: tarea.urgencia,
    kpi: sinKpi ? null : textoMedidaKpi(tarea.kpiActual, tarea.kpiMeta, tarea.kpiUnidad),
    sinKpi,
    sinFecha: !tarea.vence,
    sinUrgencia: !tarea.urgencia,
  }
}

function porFecha(a: TareaInforme, b: TareaInforme) {
  return (a.vence || "9999").localeCompare(b.vence || "9999") || a.titulo.localeCompare(b.titulo, "es")
}

export function armarInformePersonaDatos(tareas: TareaCorte[], objetivos: ObjetivoCorte[], corte: CorteInforme, hoy: string): InformePersonaDatos {
  const grupos: Record<CuboInforme, TareaCorte[]> = { termino: [], curso: [], vencido: [], proximo: [] }
  let pendientesDespues = 0
  const cumplimiento = { aTiempo: 0, tarde: 0, vencido: 0 }
  for (const tarea of tareas) {
    const cubo = cuboTarea(tarea, corte, hoy)
    if (cubo) grupos[cubo].push(tarea)
    else if (!tarea.hecha) pendientesDespues += 1
    const senal = senalCumplimiento(tarea, corte, hoy)
    if (senal === "a_tiempo") cumplimiento.aTiempo += 1
    if (senal === "tarde") cumplimiento.tarde += 1
    if (senal === "vencido") cumplimiento.vencido += 1
  }
  const relevantes = [...grupos.termino, ...grupos.curso, ...grupos.vencido, ...grupos.proximo]
  const objetivosVisibles = objetivos.filter((objetivo) => tareas.some((tarea) => tarea.objetivoId === objetivo.id)).map((objetivo) => {
    const suyas = tareas.filter((tarea) => tarea.objetivoId === objetivo.id)
    return {
      id: objetivo.id,
      titulo: objetivo.titulo,
      hechas: suyas.filter((tarea) => tarea.hecha).length,
      total: suyas.length,
      kpis: objetivo.kpis.map((kpi) => ({
        nombre: kpi.nombre,
        medida: textoMedidaKpi(kpi.actual, kpi.meta, kpi.unidad),
        avance: avanceKpi(kpi.actual, kpi.meta),
      })),
    }
  })
  const piezas = tareas.flatMap((tarea) => {
    if (!tarea.pieza) return []
    const entrega = enRango(tarea.pieza.fechaEntrega, corte)
    const publica = enRango(tarea.pieza.fechaPublicacion, corte)
    const enCubo = cuboTarea(tarea, corte, hoy)
    if (!entrega && !publica && !enCubo) return []
    return [{
      codigo: tarea.pieza.codigo,
      titulo: tarea.titulo,
      frente: tarea.pieza.frente,
      tipo: tarea.pieza.tipo,
      canal: tarea.pieza.canal,
      fechaEntrega: tarea.pieza.fechaEntrega,
      fechaPublicacion: tarea.pieza.fechaPublicacion,
    }]
  })
  return {
    termino: grupos.termino.map(vistaTarea).sort((a, b) => a.titulo.localeCompare(b.titulo, "es")),
    curso: grupos.curso.map(vistaTarea).sort((a, b) => a.titulo.localeCompare(b.titulo, "es")),
    vencido: grupos.vencido.map(vistaTarea).sort(porFecha),
    proximo: grupos.proximo.map(vistaTarea).sort(porFecha),
    pendientesDespues,
    cumplimiento,
    huecos: {
      sinKpi: relevantes.filter((tarea) => !tarea.kpiNombre).length,
      sinFecha: relevantes.filter((tarea) => !tarea.vence).length,
      sinUrgencia: relevantes.filter((tarea) => !tarea.urgencia).length,
    },
    objetivos: objetivosVisibles,
    piezas,
  }
}

export function resumenPersona(tareas: TareaCorte[], personaId: string, corte: CorteInforme, hoy: string) {
  const suyas = tareas.filter((tarea) => tarea.personas.includes(personaId))
  const cuentas = { termino: 0, curso: 0, vencido: 0, proximo: 0 }
  for (const tarea of suyas) {
    const cubo = cuboTarea(tarea, corte, hoy)
    if (cubo) cuentas[cubo] += 1
  }
  return cuentas
}
