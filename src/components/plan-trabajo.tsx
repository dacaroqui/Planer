"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { PlusIcon, SearchIcon } from "lucide-react"
import { toast } from "sonner"
import { EstadoVacio } from "@/components/estado-vacio"
import { CampoFecha } from "@/components/campo-fecha"
import { ContenidosVista } from "@/components/contenidos-vista"
import { PlanCompacto } from "@/components/plan-compacto"
import type { FilaContenido } from "@/lib/contenidos"
import {
  ESTADO_TAREA_LABEL,
  avisoFiltro,
  deduplicarPersonas,
  filtrarPlan,
  responsableInicial,
  sumarHoras,
  type EstadoTareaPlan,
  type FilaPlan,
} from "@/lib/plan-trabajo"
import { crearActividadAction, crearProyectoPlanAction } from "@/server/plan-actions"
import { ChipEquipo } from "@/components/chip-equipo"
import { ETIQUETA_URGENCIA, URGENCIAS } from "@/lib/urgencia"
import type { DiaHorario } from "@/lib/horario"
import type { MarcaFecha } from "@/lib/fechas-especiales"

const SIN_ORDEN: string[] = []

type ProyectoPlan = { id: string; name: string; team: string | null; area: string; inicio: string; fin: string; puedeEditar?: boolean; puedeCrear?: boolean }
type ResponsablePlan = { id: string; name: string; teams: string[]; horario?: DiaHorario[] }

export function PlanTrabajo({
  filas,
  proyectos,
  responsables,
  esAdmin,
  empresaId,
  equipos,
  entregables = [],
  contenidos = [],
  actorId = "",
  marcas = [],
  proyectoContenidoId = "",
  puedeAgregar = false,
  consulta,
  actorNombre = "",
  equipoPropio = "DESARROLLO",
  equiposActor = [],
  puedeCrear = false,
  ordenEquipos = SIN_ORDEN,
}: {
  filas: FilaPlan[]
  proyectos: ProyectoPlan[]
  responsables: ResponsablePlan[]
  esAdmin: boolean
  empresaId: string
  equipos: { value: string; label: string }[]
  entregables?: { id: string; proyectoId: string; nombre: string; fecha: string | null; orden: number }[]
  contenidos?: FilaContenido[]
  actorId?: string
  marcas?: MarcaFecha[]
  proyectoContenidoId?: string
  puedeAgregar?: boolean
  consulta?: { q?: string; area?: string; persona?: string; estado?: string; proyecto?: string; sinAsignar?: string; bloqueadas?: string; urgencia?: string; vista?: string }
  actorNombre?: string
  equipoPropio?: string
  equiposActor?: string[]
  puedeCrear?: boolean
  ordenEquipos?: string[]
}) {
  const [vista, setVista] = useState<"plan" | "contenidos">(consulta?.vista === "contenidos" ? "contenidos" : "plan")
  const [q, setQ] = useState(consulta?.q ?? "")
  const [area, setArea] = useState(consulta?.area ?? "")
  const [persona, setPersona] = useState(consulta?.persona ?? "")
  const [estado, setEstado] = useState(consulta?.estado ?? "")
  const [proyecto, setProyecto] = useState(consulta?.proyecto ?? "")
  const [sinAsignar, setSinAsignar] = useState(consulta?.sinAsignar === "1")
  const [bloqueadas, setBloqueadas] = useState(consulta?.bloqueadas === "1")
  const [urgencia, setUrgencia] = useState(consulta?.urgencia ?? "")
  useEffect(() => {
    const url = new URL(window.location.href)
    const poner = (clave: string, valor: string) => { if (valor) url.searchParams.set(clave, valor); else url.searchParams.delete(clave) }
    poner("q", q)
    poner("area", area)
    poner("persona", persona)
    poner("estado", estado)
    poner("proyecto", proyecto)
    poner("sinAsignar", sinAsignar ? "1" : "")
    poner("bloqueadas", bloqueadas ? "1" : "")
    poner("urgencia", urgencia)
    poner("vista", vista === "contenidos" ? "contenidos" : "")
    const siguiente = url.pathname + url.search
    if (siguiente !== window.location.pathname + window.location.search) window.history.replaceState(window.history.state, "", siguiente)
  }, [q, area, persona, estado, proyecto, sinAsignar, bloqueadas, urgencia, vista])
  const [agregar, setAgregar] = useState<string | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const enfocar = null
  const [ancladas, setAncladas] = useState<string[]>([])
  const areasMenu = [...new Map(proyectos.filter((item) => item.team).map((item) => [item.team, item.area])).entries()].map(([team, etiqueta]) => ({ team: String(team), area: etiqueta }))
  const opcionesPersona = deduplicarPersonas(responsables)
  const filtros = useMemo(() => ({ q, area, persona, estado, proyecto, sinAsignar, bloqueadas, urgencia }), [q, area, persona, estado, proyecto, sinAsignar, bloqueadas, urgencia])
  useEffect(() => { setAncladas([]) }, [q, area, persona, estado, proyecto, sinAsignar, bloqueadas, urgencia])
  const visibles = useMemo(() => {
    const base = filtrarPlan(filas, filtros)
    const extra = filas.filter((fila) => ancladas.includes(fila.id) && !base.some((item) => item.id === fila.id)).map((fila) => ({ ...fila, retenida: true }))
    return [...base, ...extra]
  }, [filas, filtros, ancladas])
  function conservar(fila: FilaPlan) {
    const nombre = opcionesPersona.find((item) => item.id === persona)?.name || persona
    const aviso = avisoFiltro(fila, filtros, nombre)
    if (!aviso) return
    setAncladas((lista) => lista.includes(fila.id) ? lista : [...lista, fila.id])
    toast(aviso, { action: { label: "Quitar filtro", onClick: () => { setQ(""); setArea(""); setPersona(""); setEstado(""); setProyecto(""); setSinAsignar(false); setBloqueadas(false); setUrgencia("") } } })
  }
  const dePlan = visibles.filter((fila) => !fila.esContenido)
  const resumen = resumenDe(dePlan)
  const horas = sumarHoras(dePlan)
  const piezas = visibles.filter((fila) => fila.esContenido).length
  const grupos = armarGrupos(proyectos, visibles, { q, persona, estado, area, proyecto, sinAsignar, bloqueadas })
  const exportar = `/api/plan/exportar?${new URLSearchParams({
    q, area, persona, estado, proyecto,
    ...(sinAsignar ? { sinAsignar: "1" } : {}),
    ...(bloqueadas ? { bloqueadas: "1" } : {}),
    ...(urgencia ? { urgencia } : {}),
  }).toString()}`
  const personaElegida = responsableInicial(actorId, true, persona || null)

  if (proyectos.length === 0) {
    return (
      <div className="space-y-4">
        {esAdmin ? <button type="button" className="inline-flex h-10 items-center gap-1 rounded-lg bg-[#1658B0] px-3 text-sm font-medium text-white" onClick={() => setNuevo(true)}><PlusIcon className="size-4" /> Nuevo proyecto</button> : null}
        {nuevo ? <ProyectoNuevo empresaId={empresaId} equipos={equipos} onClose={() => setNuevo(false)} /> : null}
        <EstadoVacio titulo="Todavía no hay proyectos" texto="Cuando exista un proyecto visible para usted, su plan de trabajo aparecerá en esta hoja." />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div data-testid="selector-vista" className="inline-flex rounded-lg border border-[#E4E7EC] bg-white p-0.5">
            <button type="button" data-testid="toggle-plan" aria-pressed={vista === "plan"} className={`h-9 rounded-md px-3 text-sm font-medium ${vista === "plan" ? "bg-[#1658B0] text-white" : "text-[#3d4a63]"}`} onClick={() => setVista("plan")}>Plan de trabajo</button>
            <button type="button" data-testid="toggle-contenidos" aria-pressed={vista === "contenidos"} className={`h-9 rounded-md px-3 text-sm font-medium ${vista === "contenidos" ? "bg-[#1658B0] text-white" : "text-[#3d4a63]"}`} onClick={() => setVista("contenidos")}>Contenidos</button>
          </div>
          {vista === "plan" ? (
            <>
              <h1 className="mt-2 font-heading text-4xl text-[#15122A]">Plan de trabajo</h1>
              <p className="mt-1 text-sm text-muted-foreground">Proyecto, entregable y actividad. Escriba en la fila y pulse Enter.</p>
              <p className="mt-2 text-xs text-muted-foreground">{resumen.map((item) => `${ESTADO_TAREA_LABEL[item.estado]} ${item.total}`).join(" · ")} · {dePlan.length} actividades · {horas.estimadas} h est. · {horas.reales} h reales{piezas ? ` · Contenidos ${piezas}` : ""}</p>
            </>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <a href={exportar} className="inline-flex h-9 items-center rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm text-[#1658B0]">Exportar</a>
          {esAdmin ? <button type="button" className="inline-flex h-9 items-center rounded-lg border border-[#1658B0] px-3 text-sm font-medium text-[#1658B0]" onClick={() => setNuevo(true)}>Nuevo proyecto</button> : null}
        </div>
      </div>
      {vista === "plan" ? <AltaRapida proyectos={grupos.map((grupo) => grupo.proyecto)} empresaId={empresaId} equipo={equipoPropio} puedeCrear={puedeCrear} assigneeId={personaElegida} onCreada={(fila) => conservar(fila)} /> : null}
      {agregar ? <FormularioActividad proyectos={proyectos} proyectoId={agregar === "global" ? undefined : agregar} responsables={responsables} responsableInicial={personaElegida} onClose={() => setAgregar(null)} /> : null}
      {nuevo ? <ProyectoNuevo empresaId={empresaId} equipos={equipos} onClose={() => setNuevo(false)} /> : null}
      {vista === "contenidos" ? <ContenidosVista filas={contenidos} responsables={responsables} actorId={actorId} proyectoId={proyectoContenidoId} puedeAgregar={puedeAgregar} marcas={marcas} /> : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <SearchIcon className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" />
              <input value={q} onChange={(event) => setQ(event.target.value)} aria-label="Buscar en el plan" placeholder="Buscar actividad, persona o bloqueo" className="h-10 w-64 rounded-lg border border-[#E4E7EC] bg-white pr-3 pl-9 text-sm" />
            </label>
            <div role="group" aria-label="Equipo" className="flex flex-wrap items-center gap-1">
              <button type="button" aria-pressed={!area} className={`h-7 rounded-full px-2 text-xs ${area ? "border border-[#E4E7EC] text-[#3d4a63]" : "bg-[#15122A] text-white"}`} onClick={() => setArea("")}>Todos</button>
              {areasMenu.map((item) => (
                <button type="button" key={item.team} aria-pressed={area === item.team} className={`rounded-full ${area === item.team ? "ring-2 ring-[#1658B0] ring-offset-1" : ""}`} onClick={() => setArea(area === item.team ? "" : item.team)}>
                  <ChipEquipo team={item.team} />
                </button>
              ))}
            </div>
            <select aria-label="Persona" value={persona} onChange={(event) => setPersona(event.target.value)} className="h-10 rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm">
              <option value="">Persona</option>
              {opcionesPersona.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <select aria-label="Estado" value={estado} onChange={(event) => setEstado(event.target.value)} className="h-10 rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm">
              <option value="">Estado</option>
              {ESTADO_TAREA_LABEL && Object.entries(ESTADO_TAREA_LABEL).map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
            </select>
            <select aria-label="Proyecto" value={proyecto} onChange={(event) => setProyecto(event.target.value)} className="h-10 max-w-56 rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm">
              <option value="">Proyecto</option>
              {proyectos.map((item) => <option key={item.id} value={item.id}>{item.name}{item.team ? ` · ${item.area}` : ""}</option>)}
            </select>
            <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={sinAsignar} onChange={(event) => setSinAsignar(event.target.checked)} /> Solo sin asignar</label>
            <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={bloqueadas} onChange={(event) => setBloqueadas(event.target.checked)} /> Solo bloqueadas</label>
            <select aria-label="Urgencia" value={urgencia} onChange={(event) => setUrgencia(event.target.value)} className="h-10 rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm">
              <option value="">Urgencia</option>
              {URGENCIAS.map((valor) => <option key={valor} value={valor}>{ETIQUETA_URGENCIA[valor]}</option>)}
              <option value="SIN">Sin urgencia</option>
            </select>
            <button type="button" aria-pressed={Boolean(actorId) && persona === actorId} className={`h-10 rounded-lg px-3 text-sm ${actorId && persona === actorId ? "bg-[#15122A] text-white" : "border border-[#E4E7EC] bg-white text-[#3d4a63]"}`} onClick={() => setPersona(actorId && persona === actorId ? "" : actorId)}>Mis tareas</button>
          </div>
          {grupos.length === 0 ? (
            <EstadoVacio compacto titulo="Ninguna actividad coincide" texto="Quite un filtro o busque con otras palabras." />
          ) : (
            <PlanCompacto filas={visibles} proyectos={grupos.map((grupo) => grupo.proyecto)} entregables={entregables} enfocar={enfocar} responsables={responsables} actorId={actorId} actorNombre={actorNombre} personaId={persona} equiposActor={equiposActor} esAdmin={esAdmin} ordenEquipos={ordenEquipos} puedeOrdenarSecciones={puedeCrear} alConservar={conservar} marcas={marcas} onDetalles={(proyectoId) => setAgregar(proyectoId)} />
          )}
        </>
      )}
    </div>
  )
}

function resumenDe(filas: FilaPlan[]) {
  return (["PENDIENTE", "EN_CURSO", "HECHA"] as EstadoTareaPlan[]).map((estado) => ({
    estado,
    total: filas.filter((fila) => fila.estado === estado).length,
  }))
}

function armarGrupos(proyectos: ProyectoPlan[], visibles: FilaPlan[], filtros: { q?: string; persona?: string; estado?: string; area?: string; proyecto?: string; sinAsignar?: boolean; bloqueadas?: boolean }) {
  const estrecho = Boolean(filtros.q || filtros.persona || filtros.estado || filtros.sinAsignar || filtros.bloqueadas)
  return proyectos.filter((item) => {
    if (filtros.area && item.team !== filtros.area) return false
    if (filtros.proyecto && item.id !== filtros.proyecto) return false
    const propias = visibles.some((fila) => fila.proyectoId === item.id)
    return propias || !estrecho
  }).map((item) => ({ proyecto: item, filas: visibles.filter((fila) => fila.proyectoId === item.id) }))
}

function FormularioActividad({
  proyectos,
  proyectoId,
  responsables,
  responsableInicial: inicial = "",
  onClose,
}: {
  proyectos: ProyectoPlan[]
  proyectoId?: string
  responsables: ResponsablePlan[]
  responsableInicial?: string
  onClose: () => void
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [proyecto, setProyecto] = useState(proyectoId || proyectos[0]?.id || "")
  const equipo = proyectos.find((item) => item.id === proyecto)?.team
  const gente = responsables.filter((persona) => !equipo || persona.teams.includes(equipo))
  return (
    <form className="grid gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4 sm:grid-cols-2 xl:grid-cols-3" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      data.set("proyectoId", proyecto)
      start(async () => {
        const resultado = await crearActividadAction(data)
        if (!resultado.ok) { toast.error(resultado.error); return }
        toast.success(resultado.message)
        onClose()
        router.refresh()
      })
    }}>
      {proyectoId ? (
        <p className="text-sm text-[#3d4a63] sm:col-span-2">Proyecto: <span className="font-medium text-[#15122A]">{proyectos.find((item) => item.id === proyectoId)?.name}</span></p>
      ) : (
        <label className="grid gap-1 text-xs font-medium text-[#3d4a63] sm:col-span-2">Proyecto
          <select aria-label="Proyecto de la actividad" value={proyecto} onChange={(event) => setProyecto(event.target.value)} className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm">
            {proyectos.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
      )}
      <label className="grid gap-1 text-xs font-medium text-[#3d4a63] sm:col-span-2">Actividad
        <input name="titulo" required minLength={3} aria-label="Título de la actividad" className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm" />
      </label>
      <label className="grid gap-1 text-xs font-medium text-[#3d4a63]">Responsable
        <select name="assigneeId" defaultValue={inicial} aria-label="Responsable de la actividad" className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm">
          <option value="">Sin asignar</option>
          {gente.map((persona) => <option key={persona.id} value={persona.id}>{persona.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-medium text-[#3d4a63]">Participantes
        <input name="participantes" aria-label="Participantes" placeholder="Nombres separados por coma" className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm" />
      </label>
      <label className="grid gap-1 text-xs font-medium text-[#3d4a63]">Inicio
        <CampoFecha name="fechaInicio" aria-label="Fecha de inicio" className="h-10 w-full min-w-[12rem] rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm" />
      </label>
      <label className="grid gap-1 text-xs font-medium text-[#3d4a63]">Fin
        <CampoFecha name="fechaFin" aria-label="Fecha de fin" className="h-10 w-full min-w-[12rem] rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm" />
      </label>
      <label className="grid gap-1 text-xs font-medium text-[#3d4a63]">Horas estimadas
        <input name="horasEstimadas" inputMode="decimal" aria-label="Horas estimadas" className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm" />
      </label>
      <label className="grid gap-1 text-xs font-medium text-[#3d4a63]">KPI
        <input name="kpiNombre" aria-label="Nombre del KPI" placeholder="Piezas publicadas" className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm" />
      </label>
      <label className="grid gap-1 text-xs font-medium text-[#3d4a63]">Meta
        <input name="kpiMeta" inputMode="decimal" aria-label="Meta del KPI" className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm" />
      </label>
      <label className="grid gap-1 text-xs font-medium text-[#3d4a63]">Unidad
        <input name="kpiUnidad" aria-label="Unidad del KPI" placeholder="%, videos, leads" className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm" />
      </label>
      <label className="grid gap-1 text-xs font-medium text-[#3d4a63]">Actual
        <input name="kpiActual" inputMode="decimal" aria-label="Valor actual del KPI" className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm" />
      </label>
      <label className="grid gap-1 text-xs font-medium text-[#3d4a63] sm:col-span-2">Bloqueo
        <input name="bloqueo" aria-label="Bloqueo" className="h-10 w-full rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm" />
      </label>
      <div className="flex items-end gap-2">
        <button type="submit" disabled={pending} className="h-10 rounded-lg bg-[#1658B0] px-3 text-sm font-medium text-white">Guardar</button>
        <button type="button" onClick={onClose} className="h-10 rounded-lg border border-[#E4E7EC] px-3 text-sm">Cerrar</button>
      </div>
    </form>
  )
}

function AltaRapida({
  proyectos,
  empresaId,
  equipo,
  puedeCrear,
  assigneeId,
  onCreada,
}: {
  proyectos: ProyectoPlan[]
  empresaId: string
  equipo: string
  puedeCrear: boolean
  assigneeId: string
  onCreada: (fila: FilaPlan) => void
}) {
  const router = useRouter()
  const actividad = useRef<HTMLInputElement>(null)
  const [texto, setTexto] = useState("")
  const [abierto, setAbierto] = useState(false)
  const [proyectoId, setProyectoId] = useState(proyectos[0]?.id ?? "")
  const [extra, setExtra] = useState<ProyectoPlan[]>([])
  const lista = [...proyectos, ...extra.filter((item) => !proyectos.some((proyecto) => proyecto.id === item.id))]
  const elegido = lista.find((item) => item.id === proyectoId) ?? lista[0]
  const coinciden = lista.filter((item) => item.name.toLowerCase().includes(texto.trim().toLowerCase()))
  const exacto = lista.some((item) => item.name.toLowerCase() === texto.trim().toLowerCase())
  async function crearProyecto(nombre: string) {
    const hoy = new Date()
    const fin = new Date(hoy.getTime() + 90 * 24 * 60 * 60 * 1000)
    const data = new FormData()
    data.set("name", nombre)
    data.set("team", equipo)
    data.set("empresaId", empresaId)
    data.set("startsAt", hoy.toISOString().slice(0, 10))
    data.set("targetAt", fin.toISOString().slice(0, 10))
    const resultado = await crearProyectoPlanAction(data)
    if (!resultado.ok || !resultado.id) { toast.error(resultado.ok ? "No se pudo crear el proyecto." : resultado.error); return }
    const proyecto: ProyectoPlan = { id: resultado.id, name: nombre, team: equipo, area: equipo, inicio: data.get("startsAt") as string, fin: data.get("targetAt") as string, puedeEditar: true }
    setExtra((actual) => [...actual, proyecto])
    setProyectoId(resultado.id)
    setTexto("")
    setAbierto(false)
    actividad.current?.focus()
    router.refresh()
  }
  async function crearActividad() {
    const titulo = actividad.current?.value.trim() ?? ""
    if (!elegido) { toast.error("Elija un proyecto."); return }
    if (titulo.length < 3) { toast.error("Escriba al menos 3 caracteres."); return }
    const data = new FormData()
    data.set("proyectoId", elegido.id)
    data.set("titulo", titulo)
    if (assigneeId) data.set("assigneeId", assigneeId)
    const resultado = await crearActividadAction(data)
    if (!resultado.ok || !resultado.id) { toast.error(resultado.ok ? "No se pudo crear." : resultado.error); return }
    if (actividad.current) actividad.current.value = ""
    actividad.current?.focus()
    onCreada({
      id: resultado.id, proyectoId: elegido.id, proyecto: elegido.name, area: elegido.area, team: elegido.team,
      actividad: titulo, responsableId: assigneeId || null, responsable: "", participantes: [], estado: "PENDIENTE",
      bloqueo: "", notaRol: "", inicio: null, fin: null, inicioProyecto: elegido.inicio, finProyecto: elegido.fin,
      horasEstimadas: null, horasReales: null, kpiNombre: "", kpiMeta: null, kpiUnidad: "", kpiActual: null,
      kpiOperacion: "", kpiOperacionMeta: null, kpiOperacionUnidad: "", kpiOperacionActual: null,
      parentId: null, orden: 0, puedeEditar: true, puedeRegistrar: false,
    })
    router.refresh()
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="relative min-w-56 flex-1">
        <input aria-label="Proyecto" value={abierto ? texto : (elegido?.name ?? "")} placeholder="Proyecto" className="h-9 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm" onFocus={() => { setAbierto(true); setTexto(elegido?.name ?? "") }} onChange={(event) => { setTexto(event.target.value); setAbierto(true) }} onKeyDown={(event) => {
          if (event.key === "Escape") setAbierto(false)
          if (event.key === "Enter") {
            event.preventDefault()
            const nombre = texto.trim()
            const unico = coinciden[0]
            if (unico && (coinciden.length === 1 || unico.name.toLowerCase() === nombre.toLowerCase())) { setProyectoId(unico.id); setAbierto(false); actividad.current?.focus(); return }
            if (puedeCrear && nombre.length >= 3 && !exacto) void crearProyecto(nombre)
          }
        }} />
        {abierto ? (
          <span role="listbox" aria-label="Proyectos" className="absolute z-30 mt-1 grid max-h-56 w-full overflow-auto rounded-lg border border-[#E4E7EC] bg-white p-1 text-sm shadow">
            {coinciden.map((item) => <button type="button" role="option" aria-selected={item.id === proyectoId} key={item.id} className="flex items-center gap-2 rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onMouseDown={(event) => event.preventDefault()} onClick={() => { setProyectoId(item.id); setTexto(""); setAbierto(false); actividad.current?.focus() }}>{item.name} <ChipEquipo team={item.team} /></button>)}
            {puedeCrear && texto.trim().length >= 3 && !exacto ? <button type="button" className="rounded px-2 py-1 text-left font-medium text-[#1658B0] hover:bg-[#E7F0FB]" onMouseDown={(event) => event.preventDefault()} onClick={() => { void crearProyecto(texto.trim()) }}>+ Nuevo proyecto «{texto.trim()}»</button> : null}
          </span>
        ) : null}
      </span>
      <input ref={actividad} aria-label="Nueva actividad" placeholder="Actividad y Enter" className="h-9 min-w-56 flex-[2] rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm" onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void crearActividad() } }} />
    </div>
  )
}

function ProyectoNuevo({ empresaId, equipos, onClose }: { empresaId: string; equipos: { value: string; label: string }[]; onClose: () => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <form className="grid gap-2 rounded-lg border border-[#E4E7EC] bg-white p-3 md:grid-cols-5" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      start(async () => {
        const resultado = await crearProyectoPlanAction(data)
        if (!resultado.ok) { toast.error(resultado.error); return }
        toast.success(resultado.message)
        onClose()
        router.refresh()
      })
    }}>
      <input type="hidden" name="empresaId" value={empresaId} />
      <label className="grid gap-1 text-xs md:col-span-2">Nombre
        <input name="name" required minLength={3} aria-label="Nombre del proyecto" className="h-9 rounded-md border border-[#E4E7EC] px-2 text-sm" />
      </label>
      <label className="grid gap-1 text-xs">Área
        <select name="team" required aria-label="Área del proyecto" className="h-9 rounded-md border border-[#E4E7EC] px-2 text-sm">
          {equipos.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs">Inicio
        <CampoFecha name="startsAt" required aria-label="Inicio del proyecto" className="h-9 rounded-md border border-[#E4E7EC] px-2 text-sm" />
      </label>
      <label className="grid gap-1 text-xs">Fin
        <CampoFecha name="targetAt" required aria-label="Fin del proyecto" className="h-9 rounded-md border border-[#E4E7EC] px-2 text-sm" />
      </label>
      <div className="flex items-end gap-2 md:col-span-5">
        <button type="submit" disabled={pending} className="h-9 rounded-md bg-[#1658B0] px-3 text-sm font-medium text-white">Crear proyecto</button>
        <button type="button" onClick={onClose} className="h-9 rounded-md border border-[#E4E7EC] px-3 text-sm">Cerrar</button>
      </div>
    </form>
  )
}

