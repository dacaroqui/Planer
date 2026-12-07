import type { Actor, TeamName } from "@/lib/domain"
import { porcentajeProyecto } from "@/lib/entregables"
import { TEAM_LABEL, esTeam } from "@/lib/domain"
import { esAdmin, rolEn } from "@/lib/permissions"
import { coincideUrgencia } from "@/lib/urgencia"

export const ESTADOS_TAREA = ["PENDIENTE", "EN_CURSO", "HECHA"] as const
export type EstadoTareaPlan = (typeof ESTADOS_TAREA)[number]

export const ESTADO_TAREA_LABEL: Record<EstadoTareaPlan, string> = {
  PENDIENTE: "Pendiente",
  EN_CURSO: "En curso",
  HECHA: "Hecha",
}

const SIGUIENTE: Record<EstadoTareaPlan, EstadoTareaPlan[]> = {
  PENDIENTE: ["EN_CURSO", "HECHA"],
  EN_CURSO: ["PENDIENTE", "HECHA"],
  HECHA: ["PENDIENTE", "EN_CURSO"],
}

export const ESTADO_TAREA_PUNTO: Record<EstadoTareaPlan, string> = {
  PENDIENTE: "bg-[#98A2B3]",
  EN_CURSO: "bg-[#1658B0]",
  HECHA: "bg-[#16A34A]",
}

export type TituloParseado = {
  titulo: string
  participantes: string[]
  bloqueo: string
  notaRol: string
}

export function partirParticipantes(texto: string) {
  return texto
    .split(/\s*(?:,|&| y )\s*/i)
    .map((item) => item.trim())
    .filter(Boolean)
}

export function parsearTituloPlan(title: string): TituloParseado {
  let titulo = title.trim()
  let participantes = ""
  let bloqueo = ""
  let notaRol = ""
  const marca = /^(.*)(?:\s+[—–-]\s+)(Participantes|Bloqueo|Rol en Excel):\s*(.*)$/i
  for (let paso = 0; paso < 8; paso += 1) {
    const match = titulo.match(marca)
    if (!match) break
    titulo = match[1].trim()
    const campo = match[2].toLowerCase()
    const valor = match[3].trim()
    if (campo.startsWith("participante")) participantes = valor
    else if (campo.startsWith("bloqueo")) bloqueo = valor
    else notaRol = valor
  }
  return {
    titulo: titulo || title.trim(),
    participantes: partirParticipantes(participantes),
    bloqueo,
    notaRol,
  }
}

export function puedeEditarPlan(actor: Pick<Actor, "active" | "isAdmin" | "role" | "memberships">, team: string | null) {
  if (!actor.active) return false
  if (esAdmin(actor as Actor)) return true
  if (!team || !esTeam(team)) return false
  return rolEn(actor as Actor, team) === "LIDER"
}

type ActorPlan = Pick<Actor, "id" | "active" | "isAdmin" | "role" | "memberships">

export type TareaPermiso = {
  team: string | null
  assigneeIds: string[]
  createdById: string | null
}

export function puedeCrearEnPlan(actor: Pick<Actor, "active" | "isAdmin" | "role" | "memberships">, team: string | null) {
  if (!actor.active) return false
  if (esAdmin(actor as Actor)) return true
  if (!team || !esTeam(team)) return false
  const rol = rolEn(actor as Actor, team)
  return rol === "LIDER" || rol === "AGENTE"
}

export function puedeEditarTareaPropia(actor: ActorPlan, tarea: TareaPermiso) {
  if (!actor.active) return false
  if (esAdmin(actor as Actor)) return true
  if (tarea.team && esTeam(tarea.team) && rolEn(actor as Actor, tarea.team) === "LIDER") return true
  if (tarea.createdById && tarea.createdById === actor.id) return true
  return tarea.assigneeIds.includes(actor.id)
}

export function puedeComentarTarea(actor: ActorPlan, tarea: TareaPermiso, companeros: Iterable<string> = []) {
  if (puedeEditarTareaPropia(actor, tarea)) return true
  if (!actor.active) return false
  if (tarea.team && esTeam(tarea.team)) {
    const rol = rolEn(actor as Actor, tarea.team)
    if (rol === "AGENTE" || rol === "LIDER") return true
  }
  const ids = companeros instanceof Set ? companeros : new Set(companeros)
  return [tarea.createdById, ...tarea.assigneeIds].some((id) => Boolean(id) && id !== actor.id && ids.has(id))
}

export function puedeMarcarTarea(actor: ActorPlan, tarea: TareaPermiso) {
  return puedeEditarTareaPropia(actor, tarea)
}

export function puedeRegistrarAvance(actorId: string, responsableId: string | null | string[], puedeEditar: boolean) {
  const ids = Array.isArray(responsableId) ? responsableId : responsableId ? [responsableId] : []
  return ids.includes(actorId) && !puedeEditar
}

export function puedeEliminarActividad(
  actor: Pick<Actor, "active" | "isAdmin" | "role" | "memberships" | "id">,
  team: string | null,
  creadoPorId: string | null,
) {
  if (!actor.active) return false
  if (esAdmin(actor as Actor)) return true
  if (team && esTeam(team) && rolEn(actor as Actor, team) === "LIDER") return true
  return Boolean(creadoPorId) && creadoPorId === actor.id
}

export function responsableInicial(actorId: string, puedeAsignar: boolean, personaId?: string | null) {
  if (personaId && (puedeAsignar || personaId === actorId)) return personaId
  return actorId
}

export function transicionTareaValida(desde: EstadoTareaPlan, hacia: EstadoTareaPlan) {
  if (desde === hacia) return true
  return SIGUIENTE[desde].includes(hacia)
}

export function estadosEditables(actual: EstadoTareaPlan) {
  return [actual, ...SIGUIENTE[actual]]
}

export function alternarHecha(estado: EstadoTareaPlan): EstadoTareaPlan {
  return estado === "HECHA" ? "PENDIENTE" : "HECHA"
}

export type FilaPlan = {
  id: string
  proyectoId: string
  proyecto: string
  area: string
  team: string | null
  actividad: string
  responsableId: string | null
  responsable: string
  asignados?: { id: string; name: string }[]
  invitacionPendiente?: boolean
  responsablePendienteEmail?: string | null
  participantes: string[]
  estado: EstadoTareaPlan
  bloqueo: string
  notaRol: string
  inicio: string | null
  fin: string | null
  inicioProyecto: string | null
  finProyecto: string | null
  horasEstimadas: number | null
  horasReales: number | null
  kpiNombre: string
  kpiMeta: number | null
  kpiUnidad: string
  kpiActual: number | null
  kpiOperacion: string
  kpiOperacionMeta: number | null
  kpiOperacionUnidad: string
  kpiOperacionActual: number | null
  kpiId?: string | null
  kpisDisponibles?: { id: string; nombre: string; actual: number | null; meta: number | null; unidad: string; origen?: "objetivo" | "area" }[]
  entregableId?: string | null
  parentId: string | null
  orden: number
  puedeEditar: boolean
  puedeRegistrar: boolean
  puedeComentar?: boolean
  puedeCrear?: boolean
  puedeMarcar?: boolean
  puedeEliminar?: boolean
  createdById?: string | null
  retenida?: boolean
  observaciones?: { id: string; autorId: string; autor: string; cuerpo: string; createdAt: string }[]
  enlaces?: { id: string; url: string; titulo: string; creadoPorId: string; createdAt: string }[]
  criterioAceptacion?: string
  esContenido?: boolean
  adjuntos?: number
  urgencia?: string | null
}

export function etiquetaArea(team: string | null, description = "") {
  const marca = description.split("\n")[0]?.trim() ?? ""
  if (marca.startsWith("Área: ")) return marca.slice("Área: ".length).trim()
  if (team && esTeam(team)) return TEAM_LABEL[team]
  return "Sin área"
}

export function presentarTarea(input: {
  id: string
  title: string
  participantes: string | null
  bloqueo: string | null
  notaRol: string | null
  status: EstadoTareaPlan
  dueDate: Date | null
  fechaInicio: Date | null
  assigneeId: string | null
  assigneeName: string | null
  asignados?: { id: string; name: string }[]
  responsablePendienteEmail?: string | null
  responsablePendienteNombre?: string | null
  proyectoId: string
  proyecto: string
  team: string | null
  description?: string
  startsAt?: Date | null
  targetAt?: Date | null
  horasEstimadas?: { toString(): string } | number | null
  horasReales?: { toString(): string } | number | null
  kpiNombre?: string | null
  kpiMeta?: { toString(): string } | number | null
  kpiUnidad?: string | null
  kpiActual?: { toString(): string } | number | null
  kpiOperacion?: string | null
  kpiOperacionMeta?: { toString(): string } | number | null
  kpiOperacionUnidad?: string | null
  kpiOperacionActual?: { toString(): string } | number | null
  kpiId?: string | null
  kpisDisponibles?: { id: string; nombre: string; actual: number | null; meta: number | null; unidad: string; origen?: "objetivo" | "area" }[]
  entregableId?: string | null
  parentId?: string | null
  orden?: number
  puedeEditar: boolean
  puedeRegistrar: boolean
  puedeComentar?: boolean
  puedeCrear?: boolean
  puedeMarcar?: boolean
  puedeEliminar?: boolean
  createdById?: string | null
  observaciones?: FilaPlan["observaciones"]
  enlaces?: FilaPlan["enlaces"]
  criterioAceptacion?: string | null
  esContenido?: boolean
  adjuntos?: number
  urgencia?: string | null
}): FilaPlan {
  const parsed = parsearTituloPlan(input.title)
  const guardados = input.participantes ? partirParticipantes(input.participantes) : []
  const delRol = partirParticipantes(input.notaRol || parsed.notaRol)
  const fecha = (valor: Date | null | undefined) => (valor ? valor.toISOString().slice(0, 10) : null)
  const cantidad = (valor: { toString(): string } | number | null | undefined) => (valor == null ? null : Number(valor))
  return {
    id: input.id,
    proyectoId: input.proyectoId,
    proyecto: input.proyecto,
    area: etiquetaArea(input.team, input.description),
    team: input.team,
    actividad: parsed.titulo,
    responsableId: input.asignados?.[0]?.id ?? input.assigneeId,
    responsable: input.asignados?.map((persona) => persona.name).join(", ") || input.assigneeName || input.responsablePendienteNombre || (input.responsablePendienteEmail ? "Invitación pendiente" : "Sin asignar"),
    asignados: input.asignados ?? (input.assigneeId ? [{ id: input.assigneeId, name: input.assigneeName || "Sin asignar" }] : []),
    invitacionPendiente: Boolean(!input.assigneeId && !(input.asignados?.length) && input.responsablePendienteEmail),
    responsablePendienteEmail: input.assigneeId ? null : (input.responsablePendienteEmail || null),
    participantes: guardados.length ? guardados : parsed.participantes.length ? parsed.participantes : delRol,
    estado: input.status,
    bloqueo: input.bloqueo?.trim() || parsed.bloqueo,
    notaRol: input.notaRol?.trim() || parsed.notaRol,
    inicio: fecha(input.fechaInicio),
    fin: fecha(input.dueDate),
    inicioProyecto: fecha(input.startsAt),
    finProyecto: fecha(input.targetAt),
    horasEstimadas: cantidad(input.horasEstimadas),
    horasReales: cantidad(input.horasReales),
    kpiNombre: input.kpiNombre?.trim() || "",
    kpiMeta: cantidad(input.kpiMeta),
    kpiUnidad: input.kpiUnidad?.trim() || "",
    kpiActual: cantidad(input.kpiActual),
    kpiOperacion: input.kpiOperacion?.trim() || "",
    kpiOperacionMeta: cantidad(input.kpiOperacionMeta),
    kpiOperacionUnidad: input.kpiOperacionUnidad?.trim() || "",
    kpiOperacionActual: cantidad(input.kpiOperacionActual),
    kpiId: input.kpiId ?? null,
    kpisDisponibles: input.kpisDisponibles ?? [],
    entregableId: input.entregableId ?? null,
    parentId: input.parentId ?? null,
    orden: input.orden ?? 0,
    puedeEditar: input.puedeEditar,
    puedeRegistrar: input.puedeRegistrar,
    puedeComentar: input.puedeComentar ?? input.puedeEditar,
    puedeCrear: input.puedeCrear ?? false,
    puedeMarcar: input.puedeMarcar ?? input.puedeEditar,
    puedeEliminar: input.puedeEliminar ?? false,
    createdById: input.createdById ?? null,
    observaciones: input.observaciones ?? [],
    enlaces: input.enlaces ?? [],
    criterioAceptacion: input.criterioAceptacion ?? "",
    esContenido: Boolean(input.esContenido),
    adjuntos: input.adjuntos ?? 0,
    urgencia: input.urgencia ?? null,
  }
}

export function textoMedidaKpi(actual: number | null, meta: number | null, unidad: string) {
  if (actual == null && meta == null) return unidad ? `Línea base · ${unidad}` : "Línea base"
  const textoActual = actual == null ? "—" : String(actual)
  const textoMeta = meta == null ? "—" : String(meta)
  return `${textoActual} / ${textoMeta}${unidad ? ` ${unidad}` : ""}`
}

export function textoKpi(fila: Pick<FilaPlan, "kpiNombre" | "kpiActual" | "kpiMeta" | "kpiUnidad">) {
  const nombre = fila.kpiNombre.trim()
  const sinMedida = fila.kpiActual == null && fila.kpiMeta == null
  if (!nombre && sinMedida) return ""
  const medida = textoMedidaKpi(fila.kpiActual, fila.kpiMeta, fila.kpiUnidad)
  return nombre ? `${nombre} · ${medida}` : medida
}

export function ordenarKpisDisponibles<T extends { nombre: string }>(kpis: T[], proyecto: string) {
  const normal = (valor: string) => valor.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  const base = normal(proyecto)
  const coincide = (nombre: string) => {
    const texto = normal(nombre)
    return texto.length >= 3 && base.length >= 3 && (texto.includes(base) || base.includes(texto))
  }
  return {
    delProyecto: kpis.filter((kpi) => coincide(kpi.nombre)),
    delAmbito: kpis.filter((kpi) => !coincide(kpi.nombre)),
  }
}

export function totalesPlan(filas: { hecha: boolean; horasEstimadas: number | null; horasReales: number | null; parentId: string | null }[]) {
  const horas = sumarHoras(filas)
  return {
    cumplimiento: porcentajeProyecto(filas.filter((fila) => !fila.parentId)),
    estimadas: horas.estimadas,
    reales: horas.reales,
  }
}

export function avanceKpi(actual: number | null, meta: number | null) {
  if (actual == null || meta == null || meta <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((actual / meta) * 100)))
}

export function sumarHoras(filas: Pick<FilaPlan, "horasEstimadas" | "horasReales">[]) {
  return {
    estimadas: filas.reduce((total, fila) => total + (fila.horasEstimadas ?? 0), 0),
    reales: filas.reduce((total, fila) => total + (fila.horasReales ?? 0), 0),
  }
}

export type FiltrosPlan = {
  q?: string
  area?: string
  persona?: string
  estado?: string
  proyecto?: string
  sinAsignar?: boolean
  bloqueadas?: boolean
  urgencia?: string
}

export function filtrarPlan(filas: FilaPlan[], filtros: FiltrosPlan) {
  const q = filtros.q?.trim().toLowerCase() ?? ""
  const persona = filtros.persona?.trim().toLowerCase() ?? ""
  return filas.filter((fila) => {
    if (filtros.area && fila.team !== filtros.area && fila.area !== filtros.area) return false
    if (filtros.estado && fila.estado !== filtros.estado) return false
    if (filtros.proyecto && fila.proyectoId !== filtros.proyecto && fila.proyecto !== filtros.proyecto) return false
    const asignados = fila.asignados?.length ? fila.asignados : fila.responsableId ? [{ id: fila.responsableId, name: fila.responsable }] : []
    if (filtros.sinAsignar && (asignados.length > 0 || fila.invitacionPendiente)) return false
    if (filtros.bloqueadas && !fila.bloqueo) return false
    if (!coincideUrgencia(fila.urgencia, filtros.urgencia)) return false
    if (persona) {
      const porId = asignados.some((item) => item.id === filtros.persona)
      const porNombre = asignados.some((item) => item.name.toLowerCase() === persona) || fila.responsable.toLowerCase() === persona || fila.participantes.some((item) => item.toLowerCase() === persona)
      if (!porId && !porNombre) return false
    }
    if (q) {
      const texto = [fila.proyecto, fila.area, fila.actividad, fila.responsable, fila.bloqueo, fila.notaRol, ...fila.participantes, ...asignados.map((item) => item.name)].join(" ").toLowerCase()
      if (!texto.includes(q)) return false
    }
    return true
  })
}

export function avisoFiltro(fila: FilaPlan, filtros: FiltrosPlan, nombrePersona = "") {
  if (filtrarPlan([fila], filtros).length > 0) return null
  if (filtros.persona) return `Guardada. No coincide con el filtro de Persona: ${nombrePersona || fila.responsable}`
  if (filtros.estado) return "Guardada. No coincide con el filtro de Estado."
  if (filtros.q) return "Guardada. No coincide con la búsqueda."
  if (filtros.area) return "Guardada. No coincide con el filtro de Área."
  if (filtros.proyecto) return "Guardada. No coincide con el filtro de Proyecto."
  if (filtros.sinAsignar) return "Guardada. No coincide con el filtro Solo sin asignar."
  if (filtros.bloqueadas) return "Guardada. No coincide con el filtro Solo bloqueadas."
  if (filtros.urgencia) return "Guardada. No coincide con el filtro de Urgencia."
  return "Guardada. No coincide con el filtro."
}

export function moverEnLista(ids: string[], id: string, delta: number) {
  const desde = ids.indexOf(id)
  const hacia = desde + delta
  if (desde < 0 || hacia < 0 || hacia >= ids.length) return ids
  const copia = [...ids]
  const [item] = copia.splice(desde, 1)
  copia.splice(hacia, 0, item)
  return copia
}

export function etiquetaPersona(input: { name: string; active: boolean; deactivatedAt?: Date | null; tieneClave: boolean; tareas: number }) {
  const inactivo = !input.active || Boolean(input.deactivatedAt)
  if (inactivo && !input.tieneClave && input.tareas === 0) return null
  if (inactivo && !input.tieneClave) return `${input.name} (sin activar)`
  return input.name
}

export function deduplicarPersonas<T extends { id: string }>(personas: T[]) {
  return [...new Map(personas.map((persona) => [persona.id, persona])).values()]
}

export function resumenEstados(filas: FilaPlan[]) {
  return ESTADOS_TAREA.map((estado) => ({
    estado,
    label: ESTADO_TAREA_LABEL[estado],
    total: filas.filter((fila) => fila.estado === estado).length,
  }))
}

export function textoFecha(propia: string | null, respaldo: string | null) {
  return propia || respaldo || ""
}

export function areasDelPlan(filas: FilaPlan[]) {
  const teams = new Set(filas.map((fila) => fila.team).filter((team): team is string => Boolean(team)))
  return [...teams].filter(esTeam).map((team) => ({ team, area: TEAM_LABEL[team] }))
}

export type TeamPlan = TeamName
