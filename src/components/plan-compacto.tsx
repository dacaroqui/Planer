"use client"

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type KeyboardEvent, type MutableRefObject, type ReactNode, type SetStateAction } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ChipEquipo } from "@/components/chip-equipo"
import { EliminarRecurso } from "@/components/eliminar-recurso"
import { TEAMS } from "@/lib/domain"
import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { CalendarIcon, CheckIcon, ChevronDownIcon, ChevronRightIcon, ChevronUpIcon, ChevronsDownUpIcon, ChevronsUpDownIcon, ClockIcon, GripVerticalIcon, Link2Icon, MoveHorizontalIcon, SettingsIcon, TargetIcon, Trash2Icon, XIcon } from "lucide-react"
import { PanelActividad } from "@/components/panel-actividad"
import { toast } from "sonner"
import { Avatar } from "@/components/iconos-planer"
import { CLASE_FECHA, CUMPLIMIENTO_LABEL, colorFechaActividad, cumplimientoFecha, porcentajeEntregable, porcentajeProyecto } from "@/lib/entregables"
import type { EnlaceVista, ObservacionVista } from "@/lib/contenidos"
import { ESTADO_TAREA_LABEL, ESTADO_TAREA_PUNTO, ESTADOS_TAREA, alternarHecha, ordenarKpisDisponibles, textoKpi as medidaKpi, type FilaPlan } from "@/lib/plan-trabajo"
import { esCalendarioNativo, useCerrarPopover } from "@/components/use-cerrar-popover"
import { CrearTareasTexto } from "@/components/crear-tareas-texto"
import { resumenHorario, trabajaEseDia, type DiaHorario } from "@/lib/horario"
import type { MarcaFecha } from "@/lib/fechas-especiales"
import { asignarEntregableAction, cambiarEquipoProyectoAction, crearActividadAction, crearEntregableAction, crearKpiPlanAction, eliminarActividadPlanAction, guardarCeldaAction, moverActividadAction, renombrarEntregableAction, reordenarEquiposAction, reordenarPlanAction, reordenarProyectosAction, restaurarActividadPlanAction, vincularKpiAction } from "@/server/plan-actions"
import { agruparPorEquipo, moverEnOrden, ordenDeEquipos, reordenarDentro } from "@/lib/equipo-seccion"
import { nombreEquipo } from "@/lib/equipo-chip"
import { responsableInicial } from "@/lib/plan-trabajo"

const ConservarFila = createContext<(fila: FilaPlan) => void>(() => undefined)
const EquiposActor = createContext<string[]>([])
import { EnlaceTarea, useCajon } from "@/components/enlace-tarea"
import { SelectorAsignados } from "@/components/selector-asignados"
import { EVENTO_TAREA, aplicarEnPlan } from "@/lib/cajon-tarea"
import { ordenarPorUrgencia } from "@/lib/urgencia"
import { ChipUrgencia } from "@/components/chip-urgencia"

type ProyectoPlan = { id: string; name: string; team: string | null; area: string; inicio: string; fin: string; puedeEditar?: boolean; puedeCrear?: boolean }
type EntregableVista = { id: string; proyectoId: string; nombre: string; fecha: string | null; inicio?: string | null; orden: number; observaciones?: ObservacionVista[]; enlaces?: EnlaceVista[] }
type ResponsablePlan = { id: string; name: string; teams: string[]; horario?: DiaHorario[] }

const COLOR: Record<string, string> = {
  a_tiempo: "text-[#1658B0]",
  en_riesgo: "text-amber-600",
  vencido: "text-red-700",
  sin_fecha: "text-[#98A2B3]",
}

function hoyIso() {
  return new Date().toISOString().slice(0, 10)
}

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

function fechaCorta(iso: string | null) {
  if (!iso) return "Sin fecha"
  const [anio, mes, dia] = iso.split("-")
  return dia && mes && anio ? `${dia}/${mes}/${anio}` : iso
}

function fechaCompleta(valor: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const [anio, mes, dia] = valor.split("-").map(Number)
  const fecha = new Date(Date.UTC(anio, mes - 1, dia))
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia
}

function anioAceptado(anio: number) {
  return anio >= 2000 && anio <= 2100
}

function interpretarFecha(texto: string) {
  const valor = texto.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const anio = Number(valor.slice(0, 4))
    return anioAceptado(anio) && fechaCompleta(valor) ? valor : null
  }
  const partes = valor.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/)
  if (!partes) return null
  const dia = Number(partes[1])
  const mes = Number(partes[2])
  const anio = partes[3].length === 2 ? 2000 + Number(partes[3]) : Number(partes[3])
  if (!anioAceptado(anio)) return null
  const iso = `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`
  return fechaCompleta(iso) ? iso : null
}

function mensajeFecha(texto: string) {
  const valor = texto.trim()
  const iso = valor.match(/^(\d{4})-\d{2}-\d{2}$/)
  const textoCorto = valor.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/)
  const anio = iso ? Number(iso[1]) : textoCorto ? (textoCorto[3].length === 2 ? 2000 + Number(textoCorto[3]) : Number(textoCorto[3])) : null
  if (anio != null && !anioAceptado(anio)) return "El año tiene que estar entre 2000 y 2100."
  return "Escribe una fecha completa (dd/mm/aaaa)"
}

function conBarras(texto: string) {
  if (texto.includes("-") || texto.includes("/") || texto.includes(".")) return texto
  const digitos = texto.replace(/\D/g, "").slice(0, 8)
  if (digitos.length <= 2) return digitos
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`
}

function isoATexto(iso: string) {
  const [anio, mes, dia] = iso.split("-")
  return `${dia}/${mes}/${anio}`
}

function fechaVisible(iso: string | null) {
  if (!iso || !fechaCompleta(iso)) return ""
  const [anio, mes, dia] = iso.split("-").map(Number)
  const base = `${dia} ${MESES_CORTOS[mes - 1]}`
  return anio === new Date().getFullYear() ? base : `${base} ${anio}`
}

const COLUMNAS_FILA = "20px minmax(140px,1fr) 76px 64px 68px 68px minmax(240px,1.6fr) 24px 32px 28px"
const SIN_ORDEN: string[] = []
const CLAVE_PLIEGUES = "planer-pliegues-v1"
type Pliegues = { proyectos: string[]; entregables: string[] }

function plieguesIniciales(proyectos: { id: string }[], filas: FilaPlan[]): Pliegues {
  if (typeof window !== "undefined") {
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE_PLIEGUES) || "") as Pliegues
      if (Array.isArray(guardado.proyectos) && Array.isArray(guardado.entregables)) return guardado
    } catch {
      // La primera visita usa el plegado de contenidos.
    }
  }
  return {
    proyectos: proyectos.filter((proyecto) => {
      const suyas = filas.filter((fila) => fila.proyectoId === proyecto.id)
      return suyas.length > 0 && suyas.every((fila) => fila.esContenido)
    }).map((proyecto) => proyecto.id),
    entregables: [],
  }
}

function etiquetaKpi(fila: FilaPlan) {
  const vinculado = fila.kpisDisponibles?.find((item) => item.id === fila.kpiId)
  if (vinculado) return medidaKpi({ kpiNombre: vinculado.nombre, kpiActual: vinculado.actual, kpiMeta: vinculado.meta, kpiUnidad: vinculado.unidad })
  if (fila.kpiNombre) return medidaKpi(fila)
  return ""
}

export function PlanCompacto({
  filas,
  proyectos,
  entregables,
  enfocar,
  onDetalles,
  responsables = [],
  actorId = "",
  actorNombre = "",
  personaId = "",
  equiposActor = [],
  esAdmin = false,
  ordenEquipos = SIN_ORDEN,
  puedeOrdenarSecciones = false,
  alConservar,
  marcas = [],
}: {
  filas: FilaPlan[]
  proyectos: ProyectoPlan[]
  entregables: EntregableVista[]
  enfocar: string | null
  onDetalles: (proyectoId: string) => void
  responsables?: ResponsablePlan[]
  actorId?: string
  actorNombre?: string
  personaId?: string
  equiposActor?: string[]
  esAdmin?: boolean
  ordenEquipos?: string[]
  puedeOrdenarSecciones?: boolean
  alConservar?: (fila: FilaPlan) => void
  marcas?: MarcaFecha[]
}) {
  const router = useRouter()
  const [local, setLocal] = useState(filas)
  const [equipoDe, setEquipoDe] = useState<Record<string, string | null>>({})
  function teamDe(proyecto: ProyectoPlan) {
    return proyecto.id in equipoDe ? equipoDe[proyecto.id] : proyecto.team
  }
  async function cambiarEquipo(id: string, team: string | null) {
    setMenuProyecto(null)
    const resultado = await cambiarEquipoProyectoAction({ id, team })
    if (!resultado.ok) { toast.error(resultado.error); return }
    setEquipoDe((actual) => ({ ...actual, [id]: team }))
    router.refresh()
  }
  const cajon = useCajon()
  useEffect(() => { cajon?.registrar(local.map((fila) => fila.id)) }, [cajon, local])
  useEffect(() => {
    function oir(event: Event) {
      const cambio = (event as CustomEvent<Record<string, unknown>>).detail
      if (!cambio?.id) return
      setLocal((lista) => lista.map((fila) => aplicarEnPlan(fila, cambio)))
    }
    window.addEventListener(EVENTO_TAREA, oir)
    return () => window.removeEventListener(EVENTO_TAREA, oir)
  }, [])
  const [listaEntregables, setListaEntregables] = useState(entregables)
  const [activo, setActivo] = useState<string | null>(null)
  const [sobre, setSobre] = useState<string | null>(null)
  const altas = useRef<Record<string, HTMLInputElement | null>>({})
  const [pliegues, setPliegues] = useState<Pliegues>(() => plieguesIniciales(proyectos, filas))
  function cambiarPliegues(siguiente: Pliegues) {
    setPliegues(siguiente)
    localStorage.setItem(CLAVE_PLIEGUES, JSON.stringify(siguiente))
  }
  const [menuProyecto, setMenuProyecto] = useState<string | null>(null)
  const [confirmando, setConfirmando] = useState<string | null>(null)
  const [ordenIds, setOrdenIds] = useState(proyectos.map((item) => item.id))
  useEffect(() => { setOrdenIds(proyectos.map((item) => item.id)) }, [proyectos])
  const [ordenSecciones, setOrdenSecciones] = useState(ordenEquipos)
  useEffect(() => { setOrdenSecciones(ordenEquipos) }, [ordenEquipos])
  const claveSecciones = `planer-secciones:${actorId}`
  const [cerradas, setCerradas] = useState<string[]>([])
  const [menuSeccion, setMenuSeccion] = useState<string | null>(null)
  useEffect(() => {
    try {
      const valor = JSON.parse(localStorage.getItem(claveSecciones) || "[]")
      setCerradas(Array.isArray(valor) ? valor.filter((item): item is string => typeof item === "string") : [])
    } catch {
      setCerradas([])
    }
  }, [claveSecciones])
  function guardarCerradas(lista: string[]) {
    setCerradas(lista)
    localStorage.setItem(claveSecciones, JSON.stringify(lista))
  }
  function equipoDeId(id: string) {
    const proyecto = proyectos.find((item) => item.id === id)
    return proyecto ? teamDe(proyecto) : null
  }
  const [textoProyecto, setTextoProyecto] = useState<string | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const textoMarcas = marcas.reduce<Record<string, string>>((mapa, marca) => {
    mapa[marca.fecha] = mapa[marca.fecha] ? `${mapa[marca.fecha]} · ${marca.nombre}` : marca.nombre
    return mapa
  }, {})
  useEffect(() => { setLocal(filas) }, [filas])
  useEffect(() => { setListaEntregables(entregables) }, [entregables])
  useEffect(() => {
    if (!enfocar) return
    altas.current[`${enfocar}:sin`]?.focus()
  }, [enfocar])

  async function crear(proyectoId: string, entregableId: string | null, titulo: string, campo: HTMLInputElement, parentId: string | null = null) {
    const proyecto = proyectos.find((item) => item.id === proyectoId)
    if (!proyecto) return
    const padre = parentId ? local.find((item) => item.id === parentId) : null
    const temp = `tmp-${Date.now()}`
    const elegido = responsableInicial(actorId, Boolean(proyecto.puedeEditar), personaId || null)
    const persona = responsables.find((item) => item.id === elegido)
    const fila: FilaPlan = {
      id: temp, proyectoId, proyecto: proyecto.name, area: proyecto.area, team: proyecto.team,
      actividad: titulo, responsableId: elegido || null, responsable: persona?.name || actorNombre || "Sin asignar", asignados: elegido ? [{ id: elegido, name: persona?.name || actorNombre || "Sin asignar" }] : [], participantes: [],
      estado: "PENDIENTE", bloqueo: "", notaRol: "", inicio: null, fin: null,
      inicioProyecto: proyecto.inicio, finProyecto: proyecto.fin,
      horasEstimadas: null, horasReales: null, kpiNombre: "", kpiMeta: null, kpiUnidad: "", kpiActual: null,
      kpiOperacion: "", kpiOperacionMeta: null, kpiOperacionUnidad: "", kpiOperacionActual: null,
      kpisDisponibles: padre?.kpisDisponibles ?? [],
      entregableId, parentId, orden: 9999, puedeEditar: true, puedeMarcar: true, puedeComentar: true, puedeCrear: proyecto.puedeCrear !== false, puedeRegistrar: false, puedeEliminar: true, createdById: actorId,
    }
    setLocal((lista) => [...lista, fila])
    campo.value = ""
    campo.focus()
    const data = new FormData()
    data.set("proyectoId", proyectoId)
    data.set("titulo", titulo)
    if (entregableId) data.set("entregableId", entregableId)
    if (parentId) data.set("parentId", parentId)
    if (elegido) data.set("assigneeId", elegido)
    const resultado = await crearActividadAction(data)
    if (!resultado.ok) {
      setLocal((lista) => lista.filter((item) => item.id !== temp))
      toast.error(resultado.error)
      campo.focus()
      return
    }
    const creada = { ...fila, id: resultado.id || fila.id }
    setLocal((lista) => lista.map((item) => (item.id === temp ? creada : item)))
    alConservar?.(creada)
  }

  async function ordenarProyectos(ids: string[], movidoId: string) {
    const previo = ordenIds
    setOrdenIds(ids)
    const resultado = await reordenarProyectosAction({ ids, movidoId })
    if (!resultado.ok) { toast.error(resultado.error); setOrdenIds(previo) }
  }

  async function guardarSecciones(ids: string[]) {
    const previo = ordenSecciones
    setOrdenSecciones(ids)
    const resultado = await reordenarEquiposAction(ids)
    if (!resultado.ok) { toast.error(resultado.error); setOrdenSecciones(previo) }
  }

  function subirProyecto(id: string, delta: number) {
    const equipo = equipoDeId(id)
    const grupo = ordenIds.filter((item) => equipoDeId(item) === equipo)
    const destino = grupo[grupo.indexOf(id) + delta]
    if (!destino) return
    const siguiente = reordenarDentro(ordenIds, id, destino, equipoDeId)
    if (siguiente) void ordenarProyectos(siguiente, id)
  }

  async function alSoltar(event: DragEndEvent) {
    const id = String(event.active.id)
    const over = event.over ? String(event.over.id) : ""
    setActivo(null)
    setSobre(null)
    if (id.startsWith("sec:")) {
      const team = id.slice("sec:".length)
      const destino = over.startsWith("destino-sec:") ? over.slice("destino-sec:".length) : ""
      if (!destino || destino === "sin" || destino === team) return
      const orden = ordenDeEquipos(ordenSecciones)
      const desde = orden.indexOf(team as typeof orden[number])
      const hacia = orden.indexOf(destino as typeof orden[number])
      if (desde < 0 || hacia < 0) return
      void guardarSecciones(moverEnOrden(orden, team, hacia - desde))
      return
    }
    if (id.startsWith("proy:")) {
      const origen = id.slice("proy:".length)
      const destino = over.startsWith("destino-proy:") ? over.slice("destino-proy:".length) : ""
      if (!destino || destino === origen) return
      const siguiente = reordenarDentro(ordenIds, origen, destino, equipoDeId)
      if (!siguiente) { toast.error("Suelte el proyecto dentro de su equipo."); return }
      void ordenarProyectos(siguiente, origen)
      return
    }
    if (!over || over === id) return
    const fila = local.find((item) => item.id === id)
    if (!fila) return
    const previo = local
    let entregableId = fila.entregableId ?? null
    let antesDe: string | null = null
    if (over.startsWith("grupo-")) {
      entregableId = over === "grupo-sin" ? null : over.slice("grupo-".length)
    } else {
      const destino = local.find((item) => item.id === over)
      if (!destino || destino.proyectoId !== fila.proyectoId || (destino.parentId ?? null) !== (fila.parentId ?? null)) return
      if (!fila.parentId) entregableId = destino.entregableId ?? null
      antesDe = destino.id
    }
    const sin = local.filter((item) => item.id !== id)
    const movida = { ...fila, entregableId }
    const indice = antesDe ? sin.findIndex((item) => item.id === antesDe) : sin.length
    const siguiente = [...sin.slice(0, indice < 0 ? sin.length : indice), movida, ...sin.slice(indice < 0 ? sin.length : indice)]
    setLocal(siguiente)
    if (!fila.parentId && (fila.entregableId ?? null) !== entregableId) {
      const movido = await asignarEntregableAction({ id, entregableId })
      if (!movido.ok) { toast.error(movido.error); setLocal(previo); return }
    }
    const ids = siguiente.filter((item) => item.proyectoId === fila.proyectoId && (item.parentId ?? null) === (fila.parentId ?? null) && (fila.parentId || (item.entregableId ?? null) === entregableId)).map((item) => item.id)
    const orden = await reordenarPlanAction(ids)
    if (!orden.ok) { toast.error(orden.error); setLocal(previo) }
  }

  async function moverTeclado(id: string, delta: number) {
    const previo = local
    const siguiente = moverFila(local, id, delta)
    if (siguiente === local) return
    setLocal(siguiente)
    const fila = local.find((item) => item.id === id)
    if (!fila) return
    const ids = siguiente.filter((item) => item.proyectoId === fila.proyectoId && (item.parentId ?? null) === (fila.parentId ?? null) && (fila.parentId || (item.entregableId ?? null) === (fila.entregableId ?? null))).map((item) => item.id)
    const orden = await reordenarPlanAction(ids)
    if (!orden.ok) { toast.error(orden.error); setLocal(previo) }
  }

  const arrastrada = local.find((item) => item.id === activo)
  const listaProyectos = ordenIds.map((idProyecto) => proyectos.find((item) => item.id === idProyecto)).filter((item): item is ProyectoPlan => Boolean(item)).map((proyecto) => ({ ...proyecto, team: teamDe(proyecto) }))
  const secciones = agruparPorEquipo(listaProyectos, ordenSecciones)
  function cuenta(total: number, uno: string, varios: string) {
    return `${total} ${total === 1 ? uno : varios}`
  }

  return (
    <ConservarFila.Provider value={alConservar ?? (() => undefined)}>
    <EquiposActor.Provider value={equiposActor}>
    <DndContext sensors={sensors} onDragStart={(event) => setActivo(String(event.active.id))} onDragOver={(event) => setSobre(event.over ? String(event.over.id) : null)} onDragEnd={(event) => { void alSoltar(event) }} onDragCancel={() => { setActivo(null); setSobre(null) }}>
    <div className="overflow-x-hidden">
      <div className="mb-2 flex justify-end gap-1">
        <button type="button" aria-label="Expandir todo" title="Expandir todo" className="inline-flex size-7 items-center justify-center rounded-md text-[#1658B0]" onClick={() => { cambiarPliegues({ proyectos: [], entregables: [] }); guardarCerradas([]) }}><ChevronsUpDownIcon className="size-4" /></button>
        <button type="button" aria-label="Contraer todo" title="Contraer todo" className="inline-flex size-7 items-center justify-center rounded-md text-[#3d4a63]" onClick={() => { cambiarPliegues({ proyectos: proyectos.map((item) => item.id), entregables: listaEntregables.map((item) => item.id) }); guardarCerradas(secciones.map((item) => item.clave)) }}><ChevronsDownUpIcon className="size-4" /></button>
      </div>
      {secciones.map((seccion) => {
        const nombre = nombreEquipo(seccion.team)
        const cerrada = cerradas.includes(seccion.clave)
        const abiertas = local.filter((fila) => seccion.proyectos.some((proyecto) => proyecto.id === fila.proyectoId) && fila.estado !== "HECHA").length
        return (
        <section key={seccion.clave} className="mb-4">
          <CabezaSeccion team={seccion.clave}>
            {puedeOrdenarSecciones && seccion.team ? <AsaSeccion team={seccion.team} nombre={nombre} /> : <span className="size-6" />}
            <button type="button" aria-expanded={!cerrada} aria-label={cerrada ? `Mostrar ${nombre}` : `Ocultar ${nombre}`} className="inline-flex size-6 shrink-0 items-center justify-center text-[#3d4a63]" onClick={() => guardarCerradas(cerrada ? cerradas.filter((item) => item !== seccion.clave) : [...cerradas, seccion.clave])}>
              {cerrada ? <ChevronRightIcon className="size-4" /> : <ChevronDownIcon className="size-4" />}
            </button>
            <ChipEquipo team={seccion.team} admin />
            <span className="text-xs text-[#667085]">{cuenta(seccion.proyectos.length, "proyecto", "proyectos")} · {cuenta(abiertas, "abierta", "abiertas")}</span>
            {puedeOrdenarSecciones && seccion.team ? (
              <span className="relative ml-auto">
                <button type="button" aria-label={`Más de ${nombre}`} aria-expanded={menuSeccion === seccion.clave} className="inline-flex size-7 items-center justify-center rounded text-[#3d4a63]" onClick={() => setMenuSeccion((valor) => valor === seccion.clave ? null : seccion.clave)}>⋯</button>
                {menuSeccion === seccion.clave ? (
                  <span role="menu" className="absolute right-0 z-30 mt-1 grid w-36 rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow">
                    <button type="button" role="menuitem" aria-label={`Subir ${nombre}`} className="flex items-center gap-1 rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { setMenuSeccion(null); void guardarSecciones(moverEnOrden(ordenDeEquipos(ordenSecciones), seccion.team || "", -1)) }}><ChevronUpIcon className="size-3.5" /> Subir</button>
                    <button type="button" role="menuitem" aria-label={`Bajar ${nombre}`} className="flex items-center gap-1 rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { setMenuSeccion(null); void guardarSecciones(moverEnOrden(ordenDeEquipos(ordenSecciones), seccion.team || "", 1)) }}><ChevronDownIcon className="size-3.5" /> Bajar</button>
                  </span>
                ) : null}
              </span>
            ) : null}
          </CabezaSeccion>
          {cerrada ? null : seccion.proyectos.map((proyecto) => {
        const todas = local.filter((fila) => fila.proyectoId === proyecto.id)
        const raices = todas.filter((fila) => !fila.parentId)
        const grupos = listaEntregables.filter((item) => item.proyectoId === proyecto.id)
        const pct = porcentajeProyecto(raices.map((fila) => ({ hecha: fila.estado === "HECHA" })))
        const estado = cumplimientoFecha(proyecto.fin, pct, hoyIso())
        return (
          <section key={proyecto.id} className="mb-3 rounded-xl border border-[#E4E7EC] bg-white">
            <CabezaProyecto id={proyecto.id}>
              {proyecto.puedeEditar ? <AsaProyecto id={proyecto.id} nombre={proyecto.name} /> : null}
              <button type="button" aria-expanded={!pliegues.proyectos.includes(proyecto.id)} aria-label={pliegues.proyectos.includes(proyecto.id) ? `Mostrar ${proyecto.name}` : `Ocultar ${proyecto.name}`} className="inline-flex size-6 shrink-0 items-center justify-center text-[#3d4a63]" onClick={() => cambiarPliegues({ ...pliegues, proyectos: pliegues.proyectos.includes(proyecto.id) ? pliegues.proyectos.filter((id) => id !== proyecto.id) : [...pliegues.proyectos, proyecto.id] })}>
                {pliegues.proyectos.includes(proyecto.id) ? <ChevronRightIcon className="size-4" /> : <ChevronDownIcon className="size-4" />}
              </button>
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <Link href={`/proyectos/${proyecto.id}`} className="truncate font-medium text-[#1658B0] hover:underline">{proyecto.name}</Link>
                <ChipEquipo team={teamDe(proyecto)} admin={esAdmin} />
              </div>
              <Barra valor={pct} />
              <span className={`shrink-0 text-xs font-medium ${COLOR[estado]}`}>{pct}% · {CUMPLIMIENTO_LABEL[estado]}</span>
              <button type="button" className="shrink-0 text-xs font-medium text-[#1658B0]" onClick={() => { if (pliegues.proyectos.includes(proyecto.id)) { cambiarPliegues({ ...pliegues, proyectos: pliegues.proyectos.filter((id) => id !== proyecto.id) }); return } const suelta = altas.current[`${proyecto.id}:sin`]; if (suelta) { suelta.focus(); return } Object.entries(altas.current).find(([clave, nodo]) => clave.startsWith(`${proyecto.id}:`) && nodo)?.[1]?.focus() }}>+ Agregar actividad</button>
              <span className="relative">
                <button type="button" aria-label={`Más de ${proyecto.name}`} aria-expanded={menuProyecto === proyecto.id} className="inline-flex size-7 items-center justify-center rounded text-[#3d4a63]" onClick={() => setMenuProyecto((valor) => valor === proyecto.id ? null : proyecto.id)}>⋯</button>
                {menuProyecto === proyecto.id || confirmando === proyecto.id ? (
                  <span role="menu" hidden={menuProyecto !== proyecto.id} className={menuProyecto === proyecto.id ? "absolute right-0 z-30 mt-1 grid w-56 rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow" : undefined}>
                    <button type="button" role="menuitem" className="rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { setMenuProyecto(null); onDetalles(proyecto.id) }}>Más detalles</button>
                    {proyecto.puedeEditar ? <button type="button" role="menuitem" aria-label={`Subir ${proyecto.name}`} className="flex items-center gap-1 rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { setMenuProyecto(null); subirProyecto(proyecto.id, -1) }}><ChevronUpIcon className="size-3.5" /> Subir</button> : null}
                    {proyecto.puedeEditar ? <button type="button" role="menuitem" aria-label={`Bajar ${proyecto.name}`} className="flex items-center gap-1 rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { setMenuProyecto(null); subirProyecto(proyecto.id, 1) }}><ChevronDownIcon className="size-3.5" /> Bajar</button> : null}
                    {proyecto.puedeCrear || proyecto.puedeEditar ? <button type="button" role="menuitem" className="rounded px-2 py-1 text-left text-[#1658B0] hover:bg-[#E7F0FB]" onClick={() => { setMenuProyecto(null); setTextoProyecto(proyecto.id) }}>Crear tareas desde texto</button> : null}
                    {esAdmin ? <EliminarRecurso tipo="proyecto" id={proyecto.id} nombre={proyecto.name} onAbrir={() => { setMenuProyecto(null); setConfirmando(proyecto.id) }} onCerrar={() => setConfirmando(null)} onHecho={() => { setConfirmando(null); setOrdenIds((ids) => ids.filter((item) => item !== proyecto.id)); setLocal((lista) => lista.filter((fila) => fila.proyectoId !== proyecto.id)); setListaEntregables((lista) => lista.filter((item) => item.proyectoId !== proyecto.id)) }} /> : null}
                    {esAdmin ? (
                      <span className="grid gap-1 border-t border-[#E4E7EC] px-2 py-1">
                        <span className="text-[10px] text-[#667085]">Equipo</span>
                        <span className="flex flex-wrap gap-1">
                          {TEAMS.map((team) => <button type="button" key={team} aria-label={`Equipo ${team}`} className="rounded-full" onClick={() => { void cambiarEquipo(proyecto.id, team) }}><ChipEquipo team={team} /></button>)}
                          <button type="button" className="rounded-full" onClick={() => { void cambiarEquipo(proyecto.id, null) }}><ChipEquipo team={null} admin /></button>
                        </span>
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </span>
            </CabezaProyecto>
            {pliegues.proyectos.includes(proyecto.id) ? null : <>
            {grupos.map((entregable) => (
              <BloqueEntregable key={entregable.id} entregable={entregable} plegado={pliegues.entregables.includes(entregable.id)} onPlegar={() => cambiarPliegues({ ...pliegues, entregables: pliegues.entregables.includes(entregable.id) ? pliegues.entregables.filter((id) => id !== entregable.id) : [...pliegues.entregables, entregable.id] })} filas={raices.filter((fila) => fila.entregableId === entregable.id)} todas={todas} proyecto={proyecto} proyectos={proyectos} entregables={grupos} responsables={responsables} marcas={textoMarcas} sobre={sobre} altas={altas} onCrear={crear} onCambio={setLocal} onRenombrar={setListaEntregables} onMover={moverTeclado} actorId={actorId} esAdmin={esAdmin} />
            ))}
            {raices.some((fila) => !fila.entregableId) ? <BloqueEntregable entregable={null} plegado={false} onPlegar={() => undefined} filas={raices.filter((fila) => !fila.entregableId)} todas={todas} proyecto={proyecto} proyectos={proyectos} entregables={grupos} responsables={responsables} marcas={textoMarcas} sobre={sobre} altas={altas} onCrear={crear} onCambio={setLocal} onRenombrar={setListaEntregables} onMover={moverTeclado} actorId={actorId} /> : proyecto.puedeCrear !== false ? (
              <div className="px-3 py-1.5">
                <input ref={(nodo) => { altas.current[`${proyecto.id}:sin`] = nodo }} aria-label={`Agregar actividad en ${proyecto.name}`} placeholder="Escriba y pulse Enter" className="h-8 w-full rounded-md border border-dashed border-[#1658B0] px-2 text-sm" onKeyDown={(event) => { if (event.key !== "Enter") return; const campo = event.currentTarget; const texto = campo.value.trim(); if (texto.length < 3) { toast.error("Escriba al menos 3 caracteres."); return } void crear(proyecto.id, null, texto, campo, null) }} />
              </div>
            ) : null}
            {proyecto.puedeCrear !== false ? <AltaEntregable proyectoId={proyecto.id} onCreado={(item) => setListaEntregables((lista) => [...lista, item])} /> : null}
            </>}
          </section>
        )
      })}
        </section>
        )
      })}
    </div>
    <DragOverlay style={{ width: "max-content", maxWidth: 420, height: "auto" }}>
      {arrastrada ? (
        <div className="flex max-w-[420px] items-center gap-2 rounded-md border border-[#E4E7EC] bg-white px-3 py-1.5 text-sm shadow-md">
          <span className="truncate font-medium">{arrastrada.actividad}</span>
          <Avatar nombre={arrastrada.responsableId ? arrastrada.responsable : "?"} />
          <span className="shrink-0 rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[11px]">{ESTADO_TAREA_LABEL[arrastrada.estado]}</span>
        </div>
      ) : null}
    </DragOverlay>
    {textoProyecto ? <CrearTareasTexto abierto onCerrar={() => setTextoProyecto(null)} proyectoId={textoProyecto} inicio={proyectos.find((item) => item.id === textoProyecto)?.inicio || ""} fin={proyectos.find((item) => item.id === textoProyecto)?.fin || ""} personas={responsables.filter((persona) => { const equipo = proyectos.find((item) => item.id === textoProyecto)?.team; return !equipo || persona.teams.includes(equipo) }).map((persona) => ({ id: persona.id, name: persona.name }))} entregables={listaEntregables.filter((item) => item.proyectoId === textoProyecto).map((item) => item.nombre)} /> : null}
    </DndContext>
    </EquiposActor.Provider>
    </ConservarFila.Provider>
  )
}

function moverFila(lista: FilaPlan[], id: string, delta: number) {
  const fila = lista.find((item) => item.id === id)
  if (!fila) return lista
  const grupo = lista.filter((item) => item.proyectoId === fila.proyectoId && (item.parentId ?? null) === (fila.parentId ?? null) && (fila.parentId || (item.entregableId ?? null) === (fila.entregableId ?? null)))
  const indice = grupo.findIndex((item) => item.id === id)
  const destino = grupo[indice + delta]
  if (!destino) return lista
  const sin = lista.filter((item) => item.id !== id)
  const puesto = sin.findIndex((item) => item.id === destino.id)
  const insertarEn = delta > 0 ? puesto + 1 : puesto
  return [...sin.slice(0, insertarEn), fila, ...sin.slice(insertarEn)]
}

export function EditorFecha({
  campo, abierta, valor, color, borrador, onBorrador, onAbrir, onCerrar, onGuardar, etiqueta: etiquetaProp, fueraDeHorario = "", marca = "", soloLectura = false,
}: {
  campo: "inicio" | "fin"
  etiqueta?: string
  soloLectura?: boolean
  abierta: boolean
  valor: string | null
  color?: string
  fueraDeHorario?: string
  marca?: string
  borrador: string
  onBorrador: (valor: string) => void
  onAbrir: () => void
  onCerrar: () => void
  onGuardar: (valor: string | null) => void
}) {
  const etiqueta = etiquetaProp || (campo === "inicio" ? "Inicio" : "Fin")
  const calendario = useRef<HTMLInputElement>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [pulso, setPulso] = useState(false)
  const previa = useRef(valor)
  const pop = useCerrarPopover(abierta, onCerrar, {
    ignorarMousedown: esCalendarioNativo,
    diferirClicFuera: true,
    alClicFuera: confirmarSiCambio,
  })
  useEffect(() => {
    if (previa.current === valor) return
    previa.current = valor
    setPulso(true)
    const timer = window.setTimeout(() => setPulso(false), 700)
    return () => window.clearTimeout(timer)
  }, [valor])
  function textoVisible(texto: string) {
    return texto.includes("-") && fechaCompleta(texto) ? isoATexto(texto) : texto
  }
  function confirmar(texto: string) {
    const iso = interpretarFecha(texto)
    if (!iso) { setAviso(mensajeFecha(texto)); return }
    setAviso(null)
    onGuardar(iso)
  }
  function confirmarSiCambio() {
    const entrada = pop.caja.current?.querySelector("input[data-fecha-texto]")
    const texto = entrada instanceof HTMLInputElement ? entrada.value : borrador
    const iso = interpretarFecha(texto)
    if (iso && iso !== (valor ?? "")) onGuardar(iso)
    else onCerrar()
  }
  const isoCalendario = interpretarFecha(borrador) || (fechaCompleta(borrador) ? borrador : "")
  return (
    <span ref={(nodo) => { pop.caja.current = nodo }} className={`group/fecha relative flex h-full items-center ${abierta ? "z-40" : ""}`}>
      <button ref={pop.disparador} type="button" disabled={soloLectura} title={[valor ? fechaCorta(valor) : "Sin fecha", fueraDeHorario, marca].filter(Boolean).join(" · ")} className={`inline-flex w-full items-center gap-1 whitespace-nowrap text-[11px] disabled:cursor-default ${color || "text-[#98A2B3]"} ${pulso ? "animate-pulse" : ""}`} aria-label={etiqueta} onClick={() => { if (soloLectura) return; if (abierta) onCerrar(); else onAbrir() }}>
        <CalendarIcon className="size-3.5 shrink-0" />
        {valor ? <span data-testid={`fecha-${campo}`}>{fechaVisible(valor)}</span> : null}
        {marca ? <span data-testid={`marca-fecha-${campo}`} title={marca} className="size-1.5 shrink-0 rounded-full bg-[#C4B49A]" /> : null}
        {pulso ? <CheckIcon className="size-3 text-[#16A34A]" /> : null}
      </button>
      <span className={abierta ? "hidden" : "pointer-events-none absolute bottom-full right-0 z-30 mb-1 hidden whitespace-nowrap rounded bg-[#15122A] px-2 py-1 text-[10px] text-white group-hover/fecha:block"}>{etiqueta} {fechaCorta(valor)}{fueraDeHorario ? ` · ${fueraDeHorario}` : ""}{marca ? ` · ${marca}` : ""}</span>
      {abierta ? (
        <span className="absolute left-0 z-40 mt-1 flex w-max flex-wrap items-center gap-1 rounded border border-[#1658B0] bg-white p-1 shadow">
          <input autoFocus data-fecha-texto aria-label={`Elegir ${etiqueta.toLowerCase()}`} inputMode="numeric" placeholder="dd/mm/aaaa" value={textoVisible(borrador)} onChange={(event) => { onBorrador(conBarras(event.target.value)); setAviso(null) }} onKeyDown={(event) => { if (event.key === "Enter") { const iso = interpretarFecha(event.currentTarget.value); if (iso) { event.preventDefault(); confirmar(event.currentTarget.value) } else if (event.currentTarget.value.trim()) setAviso(mensajeFecha(event.currentTarget.value)) } if (event.key === "Escape") onCerrar() }} className="h-8 w-28 rounded border border-[#E4E7EC] px-1 text-sm" />
          <button type="button" aria-label={`Calendario ${etiqueta.toLowerCase()}`} className="inline-flex size-7 items-center justify-center rounded border border-[#E4E7EC] text-[#1658B0]" onClick={() => calendario.current?.showPicker?.()}><CalendarIcon className="size-3.5" /></button>
          <input ref={calendario} tabIndex={-1} aria-hidden type="date" className="sr-only" value={isoCalendario} onChange={(event) => { if (fechaCompleta(event.target.value)) onGuardar(event.target.value) }} />
          <button type="button" aria-label={`Guardar ${etiqueta.toLowerCase()}`} className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => confirmar(textoVisible(borrador))}><CheckIcon className="size-3.5" /></button>
          <button type="button" aria-label={`Cancelar ${etiqueta.toLowerCase()}`} className="inline-flex size-7 items-center justify-center rounded border border-[#E4E7EC]" onClick={onCerrar}><XIcon className="size-3.5" /></button>
          <button type="button" aria-label={`Quitar ${etiqueta.toLowerCase()}`} className="h-7 rounded border border-[#E4E7EC] px-1 text-[11px]" onClick={() => onGuardar(null)}>Quitar</button>
          {aviso ? <span className="basis-full text-[11px] text-amber-700">{aviso}</span> : null}
        </span>
      ) : null}
    </span>
  )
}

function Barra({ valor }: { valor: number }) {
  return (
    <span className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-[#E7F0FB]" aria-label={`Avance ${valor}%`}>
      <span className="block h-full bg-[#1658B0]" style={{ width: `${valor}%` }} />
    </span>
  )
}

function BloqueEntregable({
  entregable, plegado, onPlegar, filas, todas, proyecto, proyectos, entregables, responsables, marcas = {}, sobre, altas, onCrear, onCambio, onRenombrar, onMover, actorId, esAdmin = false,
}: {
  entregable: EntregableVista | null
  plegado: boolean
  onPlegar: () => void
  filas: FilaPlan[]
  todas: FilaPlan[]
  proyecto: ProyectoPlan
  proyectos: ProyectoPlan[]
  entregables: EntregableVista[]
  responsables: ResponsablePlan[]
  marcas?: Record<string, string>
  sobre: string | null
  altas: MutableRefObject<Record<string, HTMLInputElement | null>>
  onCrear: (proyectoId: string, entregableId: string | null, titulo: string, campo: HTMLInputElement, parentId?: string | null) => Promise<void>
  onCambio: Dispatch<SetStateAction<FilaPlan[]>>
  onRenombrar: Dispatch<SetStateAction<EntregableVista[]>>
  onMover: (id: string, delta: number) => void
  actorId: string
  esAdmin?: boolean
}) {
  const clave = `${proyecto.id}:${entregable?.id || "sin"}`
  const pct = porcentajeEntregable(filas.map((fila) => ({ hecha: fila.estado === "HECHA" })))
  const marca = cumplimientoFecha(entregable?.fecha || proyecto.fin, pct, hoyIso())
  const [nombre, setNombre] = useState(entregable?.nombre || "")
  const [editando, setEditando] = useState(false)
  const [panelEntregable, setPanelEntregable] = useState(false)
  const [menuEntregable, setMenuEntregable] = useState(false)
  const [confirmarEntregable, setConfirmarEntregable] = useState(false)
  const [fechaCampo, setFechaCampo] = useState<null | "inicio" | "fin">(null)
  const [borradorFechaEntregable, setBorradorFechaEntregable] = useState("")
  const [inicioEntregable, setInicioEntregable] = useState(entregable?.inicio ?? null)
  const [finEntregable, setFinEntregable] = useState(entregable?.fecha ?? null)
  const puedeFecha = proyecto.puedeEditar ?? (todas.length === 0 || todas.some((fila) => fila.puedeEditar))
  const puedeCrear = proyecto.puedeCrear !== false
  const zona = useDroppable({ id: `grupo-${entregable?.id || "sin"}` })
  const marcado = sobre === `grupo-${entregable?.id || "sin"}` || filas.some((fila) => fila.id === sobre)
  return (
    <div ref={zona.setNodeRef} className={`border-b border-[#F0F2F5] ${marcado ? "bg-[#E7F0FB]" : ""}`}>
      <div className="flex items-center gap-2 bg-[#F8FAFD] px-3 py-1.5">
        {entregable ? (
          <button type="button" aria-expanded={!plegado} aria-label={plegado ? `Mostrar ${entregable.nombre}` : `Ocultar ${entregable.nombre}`} className="inline-flex size-6 shrink-0 items-center justify-center text-[#3d4a63]" onClick={onPlegar}>
            {plegado ? <ChevronRightIcon className="size-3.5" /> : <ChevronDownIcon className="size-3.5" />}
          </button>
        ) : <span className="size-6" />}
        {entregable ? (
          editando ? (
            <input autoFocus aria-label="Nombre del entregable" value={nombre} onChange={(event) => setNombre(event.target.value)} onBlur={() => { setEditando(false); void renombrarEntregableAction({ id: entregable.id, nombre }).then((resultado) => { if (!resultado.ok) toast.error(resultado.error); else onRenombrar((lista) => lista.map((item) => item.id === entregable.id ? { ...item, nombre } : item)) }) }} className="h-7 min-w-0 flex-1 rounded border border-[#1658B0] px-2 text-sm" />
          ) : (
            <button type="button" className="min-w-0 flex-1 truncate text-left text-sm font-medium" title={entregable.nombre} disabled={proyecto.puedeEditar === false} onClick={() => { if (proyecto.puedeEditar === false) return; setEditando(true) }}>{entregable.nombre}</button>
          )
        ) : <span className="min-w-0 flex-1 text-sm text-[#98A2B3]">Sin entregable</span>}
        {entregable ? (
          <button type="button" data-testid={`enlaces-entregable-${entregable.id}`} aria-label={`Enlaces de ${entregable.nombre}`} className="relative text-[#98A2B3]" onClick={() => setPanelEntregable((valor) => !valor)}>
            <Link2Icon className="size-3.5" />
            {(entregable.enlaces?.length ?? 0) > 0 ? <span className="absolute -top-1 -right-2 text-[9px] text-[#1658B0]">{entregable.enlaces?.length}</span> : null}
          </button>
        ) : null}
        {entregable ? (
          <>
            <EditorFecha campo="inicio" etiqueta="Inicio del entregable" abierta={fechaCampo === "inicio"} valor={inicioEntregable} color={CLASE_FECHA[colorFechaActividad(inicioEntregable, false)]} borrador={borradorFechaEntregable} onBorrador={setBorradorFechaEntregable} onAbrir={() => { if (!puedeFecha) return; setBorradorFechaEntregable(inicioEntregable ?? ""); setFechaCampo("inicio") }} onCerrar={() => setFechaCampo(null)} onGuardar={(valor) => { setFechaCampo(null); void renombrarEntregableAction({ id: entregable.id, nombre: entregable.nombre, fechaInicio: valor }).then((resultado) => { if (!resultado.ok) toast.error(resultado.error); else { setInicioEntregable(valor); onRenombrar((lista) => lista.map((item) => item.id === entregable.id ? { ...item, inicio: valor } : item)) } }) }} />
            <EditorFecha campo="fin" etiqueta="Fin del entregable" abierta={fechaCampo === "fin"} valor={finEntregable} color={CLASE_FECHA[colorFechaActividad(finEntregable, true)]} borrador={borradorFechaEntregable} onBorrador={setBorradorFechaEntregable} onAbrir={() => { if (!puedeFecha) return; setBorradorFechaEntregable(finEntregable ?? ""); setFechaCampo("fin") }} onCerrar={() => setFechaCampo(null)} onGuardar={(valor) => { setFechaCampo(null); void renombrarEntregableAction({ id: entregable.id, nombre: entregable.nombre, fecha: valor }).then((resultado) => { if (!resultado.ok) toast.error(resultado.error); else { setFinEntregable(valor); onRenombrar((lista) => lista.map((item) => item.id === entregable.id ? { ...item, fecha: valor } : item)) } }) }} />
          </>
        ) : null}
        <Barra valor={pct} />
        <span className={`text-xs ${COLOR[marca]}`}>{pct}% · {CUMPLIMIENTO_LABEL[marca]}</span>
        {esAdmin && entregable ? (
          <span className="relative">
            <button type="button" aria-label={`Más de ${entregable.nombre}`} aria-expanded={menuEntregable} className="inline-flex size-7 items-center justify-center rounded text-[#3d4a63]" onClick={() => setMenuEntregable((valor) => !valor)}>⋯</button>
            {menuEntregable || confirmarEntregable ? (
              <span role="menu" hidden={!menuEntregable} className={menuEntregable ? "absolute right-0 z-30 mt-1 grid w-40 rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow" : undefined}>
                <EliminarRecurso tipo="entregable" id={entregable.id} nombre={entregable.nombre} onAbrir={() => { setMenuEntregable(false); setConfirmarEntregable(true) }} onCerrar={() => setConfirmarEntregable(false)} onHecho={() => { setConfirmarEntregable(false); onRenombrar((lista) => lista.filter((item) => item.id !== entregable.id)); onCambio((lista) => lista.filter((fila) => fila.entregableId !== entregable.id)) }} />
              </span>
            ) : null}
          </span>
        ) : null}
      </div>
      {entregable && panelEntregable && !plegado ? (
        <PanelActividad
          entregableId={entregable.id}
          actorId={actorId}
          puedeEditar={todas.length === 0 || todas.some((fila) => fila.puedeEditar)}
          observaciones={entregable.observaciones ?? []}
          enlaces={entregable.enlaces ?? []}
          onObservaciones={(lista) => onRenombrar((items) => items.map((item) => item.id === entregable.id ? { ...item, observaciones: lista } : item))}
          onEnlaces={(lista) => onRenombrar((items) => items.map((item) => item.id === entregable.id ? { ...item, enlaces: lista } : item))}
        />
      ) : null}
      {plegado ? null : ordenarPorUrgencia(filas).map((fila) => (
        <Fila key={fila.id} fila={fila} hijas={todas.filter((item) => item.parentId === fila.id)} nivel={0} proyecto={proyecto} proyectos={proyectos} entregables={entregables} responsables={responsables} marcas={marcas} sobre={sobre} onCambio={onCambio} onCrear={onCrear} onMover={onMover} actorId={actorId} />
      ))}
      {plegado || !puedeCrear ? null : <div className="px-3 py-1.5">
        <input
          ref={(nodo) => { altas.current[clave] = nodo }}
          aria-label={`Agregar actividad en ${proyecto.name}`}
          placeholder="Escriba y pulse Enter"
          className="h-8 w-full rounded-md border border-dashed border-[#1658B0] px-2 text-sm"
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            const campo = event.currentTarget
            const texto = campo.value.trim()
            if (texto.length < 3) { toast.error("Escriba al menos 3 caracteres."); return }
            void onCrear(proyecto.id, entregable?.id || null, texto, campo, null)
          }}
        />
      </div>}
    </div>
  )
}

function Fila({
  fila, hijas, nivel, proyecto, proyectos, entregables, responsables, marcas = {}, sobre, onCambio, onCrear, onMover, actorId,
}: {
  fila: FilaPlan
  hijas: FilaPlan[]
  nivel: number
  proyecto: ProyectoPlan
  proyectos: ProyectoPlan[]
  entregables: EntregableVista[]
  responsables: ResponsablePlan[]
  marcas?: Record<string, string>
  sobre: string | null
  onCambio: Dispatch<SetStateAction<FilaPlan[]>>
  onCrear: (proyectoId: string, entregableId: string | null, titulo: string, campo: HTMLInputElement, parentId?: string | null) => Promise<void>
  onMover: (id: string, delta: number) => void
  actorId: string
}) {
  const propia = fila.puedeEditar
  const marca = fila.puedeMarcar ?? fila.puedeEditar
  const puedeArrastrar = proyecto.puedeEditar ?? fila.puedeEditar
  const puedeCrear = proyecto.puedeCrear !== false
  const arrastre = useDraggable({ id: fila.id, disabled: !puedeArrastrar })
  const suelta = useDroppable({ id: fila.id })
  const [menu, setMenu] = useState<"cerrado" | "entregables" | "proyectos">("cerrado")
  const [fecha, setFecha] = useState<"inicio" | "fin" | null>(null)
  const [borradorFecha, setBorradorFecha] = useState("")
  const [kpi, setKpi] = useState(false)
  const [editandoExito, setEditandoExito] = useState(false)
  const [editandoOperacion, setEditandoOperacion] = useState(false)
  const anclaKpi = useRef<HTMLElement | null>(null)
  const [nuevoKpi, setNuevoKpi] = useState(false)
  const [nombreKpi, setNombreKpi] = useState("")
  const [metaKpi, setMetaKpi] = useState("")
  const [unidadKpi, setUnidadKpi] = useState("")
  const [borrar, setBorrar] = useState(false)
  const [estadoAbierto, setEstadoAbierto] = useState(false)
  const estadoPop = useCerrarPopover(estadoAbierto, () => setEstadoAbierto(false))
  const kpiPop = useCerrarPopover(kpi, () => { setKpi(false); setNuevoKpi(false) })
  const [abierta, setAbierta] = useState(hijas.length > 0)
  const texto = etiquetaKpi(fila)
  const personasFila = fila.asignados?.length ? fila.asignados : fila.responsableId ? [{ id: fila.responsableId, name: fila.responsable }] : []
  const horarioPersona = personasFila.flatMap((persona) => responsables.find((item) => item.id === persona.id)?.horario || [])
  const resumenPersona = personasFila.map((persona) => {
    const horario = responsables.find((item) => item.id === persona.id)?.horario || []
    return horario.length ? `${persona.name}: ${resumenHorario(horario)}` : ""
  }).filter(Boolean).join(" · ")
  const avisoFin = fila.fin && personasFila.some((persona) => {
    const horario = responsables.find((item) => item.id === persona.id)?.horario || []
    return horario.length > 0 && !trabajaEseDia(horario, fila.fin || "")
  }) ? "No trabaja este día" : ""
  const textoOperacion = medidaKpi({ kpiNombre: fila.kpiOperacion, kpiActual: fila.kpiOperacionActual, kpiMeta: fila.kpiOperacionMeta, kpiUnidad: fila.kpiOperacionUnidad })
  const grupos = ordenarKpisDisponibles(fila.kpisDisponibles ?? [], proyecto.name)
  const conservar = useContext(ConservarFila)
  const equiposActor = useContext(EquiposActor)
  async function guardar(patch: Partial<FilaPlan>, envio: Parameters<typeof guardarCeldaAction>[0]) {
    onCambio((lista) => lista.map((item) => (item.id === fila.id ? { ...item, ...patch } : item)))
    const resultado = await guardarCeldaAction(envio)
    if (!resultado.ok) { toast.error(resultado.error); onCambio((lista) => lista.map((item) => (item.id === fila.id ? fila : item))); return }
    conservar({ ...fila, ...patch })
  }
  async function crearKpi() {
    const nombre = nombreKpi.trim()
    if (nombre.length < 2) { toast.error("Indique el nombre del KPI."); return }
    const resultado = await crearKpiPlanAction({ tareaId: fila.id, nombre, meta: metaKpi, unidad: unidadKpi })
    if (!resultado.ok || !("kpi" in resultado)) { toast.error(resultado.ok ? "No se pudo crear el KPI." : resultado.error); return }
    const creado = { ...resultado.kpi, origen: resultado.kpi.origen }
    onCambio((lista) => lista.map((item) => item.proyectoId === fila.proyectoId ? { ...item, kpisDisponibles: [...(item.kpisDisponibles ?? []).filter((kpi) => kpi.id !== creado.id), creado], ...(item.id === fila.id ? { kpiId: creado.id } : {}) } : item))
    setNombreKpi("")
    setMetaKpi("")
    setUnidadKpi("")
    setNuevoKpi(false)
    setKpi(false)
    toast.success("KPI creado y vinculado.")
  }
  async function quitar(subtareas: "borrar" | "soltar") {
    const previo = fila
    const previas = hijas
    setBorrar(false)
    onCambio((lista) => lista.filter((item) => item.id !== fila.id && (subtareas === "soltar" || item.parentId !== fila.id)).map((item) => subtareas === "soltar" && item.parentId === fila.id ? { ...item, parentId: null } : item))
    const resultado = await eliminarActividadPlanAction({ id: fila.id, subtareas })
    if (!resultado.ok || !("foto" in resultado)) { toast.error(resultado.ok ? "No se pudo eliminar." : resultado.error); onCambio((lista) => [previo, ...(subtareas === "borrar" ? previas : []), ...lista.filter((item) => item.id !== fila.id)]); return }
    const foto = resultado.foto
    const fotosHijas = resultado.hijas
    toast.success("Actividad eliminada.", { duration: 5000, action: { label: "Deshacer", onClick: () => { void restaurarActividadPlanAction({ foto, hijas: fotosHijas }).then((restaurada) => { if (!restaurada.ok) toast.error(restaurada.error) }) } } })
  }
  async function moverEntregable(entregableId: string | null) {
    setMenu("cerrado")
    onCambio((lista) => lista.map((item) => (item.id === fila.id ? { ...item, entregableId } : item)))
    const resultado = await asignarEntregableAction({ id: fila.id, entregableId })
    if (!resultado.ok) { toast.error(resultado.error); onCambio((lista) => lista.map((item) => (item.id === fila.id ? fila : item))) }
  }
  async function moverProyecto(proyectoId: string) {
    const destino = proyectos.find((item) => item.id === proyectoId)
    if (!destino) return
    const previo = fila
    const previas = hijas
    setMenu("cerrado")
    onCambio((lista) => lista.map((item) => {
      if (item.id === fila.id) return { ...item, proyectoId, proyecto: destino.name, area: destino.area, parentId: null, entregableId: null }
      if (item.parentId === fila.id) return { ...item, proyectoId, proyecto: destino.name, area: destino.area, entregableId: null }
      return item
    }))
    const resultado = await moverActividadAction({ id: fila.id, projectId: proyectoId, parentId: null })
    if (!resultado.ok) {
      toast.error(resultado.error)
      onCambio((lista) => lista.map((item) => {
        if (item.id === previo.id) return previo
        return previas.find((hija) => hija.id === item.id) ?? item
      }))
    }
  }
  return (
    <div>
      <div ref={(nodo) => { arrastre.setNodeRef(nodo); suelta.setNodeRef(nodo) }} data-arrastre={fila.id} data-retenida={fila.retenida ? "1" : undefined} className={`group relative grid items-center gap-1 border-t px-2 py-1 text-sm hover:bg-[#F8FAFD] ${fila.retenida ? "bg-[#FFF8E8]" : ""} ${fecha ? "z-20" : ""} ${sobre === fila.id ? "border-t-2 border-[#1658B0]" : "border-[#F0F2F5]"} ${arrastre.isDragging ? "opacity-40" : ""}`} style={{ gridTemplateColumns: COLUMNAS_FILA, paddingLeft: nivel ? 28 : 8 }}>
        {puedeArrastrar ? <button type="button" className="cursor-grab text-[#98A2B3] active:cursor-grabbing" aria-label={`Arrastrar ${fila.actividad}`} aria-keyshortcuts="ArrowUp ArrowDown" {...arrastre.attributes} {...arrastre.listeners} onKeyDown={(event) => { if (event.key === "ArrowUp") { event.preventDefault(); onMover(fila.id, -1) } if (event.key === "ArrowDown") { event.preventDefault(); onMover(fila.id, 1) } }}><GripVerticalIcon className="size-3.5" /></button> : <span className="w-3.5" />}
        <span className="flex min-w-0 items-center gap-1">
          {nivel === 0 ? (
            <button type="button" aria-expanded={abierta} aria-label={`Subtareas de ${fila.actividad}`} className="text-[#98A2B3]" onClick={() => setAbierta((valor) => !valor)}>
              {abierta ? <ChevronDownIcon className="size-3.5" /> : <ChevronRightIcon className="size-3.5" />}
            </button>
          ) : <span className="w-3.5" />}
          <button type="button" disabled={!marca} aria-label={fila.estado === "HECHA" ? `Volver a pendiente ${fila.actividad}` : `Marcar hecha ${fila.actividad}`} aria-pressed={fila.estado === "HECHA"} className={`inline-flex size-4 shrink-0 items-center justify-center rounded border ${fila.estado === "HECHA" ? "border-[#16A34A] bg-[#16A34A] text-white" : "border-[#E4E7EC] text-transparent hover:text-[#16A34A]"} disabled:cursor-default disabled:hover:text-transparent`} onClick={() => { if (!marca) return; const siguiente = alternarHecha(fila.estado); void guardar({ estado: siguiente }, { id: fila.id, status: siguiente }) }}>
            <CheckIcon className="size-3" />
          </button>
          <EnlaceTarea id={fila.id} className={`min-w-0 flex-1 truncate text-left text-[15px] ${fila.estado === "HECHA" ? "text-[#98A2B3] line-through" : "text-[#15122A]"}`} title={fila.actividad}>{fila.actividad}</EnlaceTarea>
          {fila.bloqueo ? <span title={fila.bloqueo} className="size-1.5 shrink-0 rounded-full bg-red-700" /> : null}
          {fila.invitacionPendiente ? <span data-testid="invitacion-pendiente" className="shrink-0 rounded bg-amber-50 px-1 text-[10px] font-medium text-amber-800">invitación pendiente</span> : null}
          <ChipUrgencia discreto valor={fila.urgencia} puedeEditar={propia} nombre={fila.actividad} onCambiar={(urgencia) => { void guardar({ urgencia }, { id: fila.id, urgencia }) }} />
        </span>
        <span className="flex items-center">
          <SelectorAsignados
            soloLectura={!propia}
            etiqueta={`Responsables: ${personasFila.map((persona) => persona.name).join(", ") || "Sin asignar"}`}
            asignados={personasFila}
            opciones={responsables.filter((persona) => !proyecto.team || persona.teams.includes(proyecto.team) || persona.teams.some((equipo) => equiposActor.includes(equipo)) || personasFila.some((actual) => actual.id === persona.id)).map((persona) => ({ id: persona.id, name: persona.name }))}
            onGuardar={(ids) => {
              const personas = ids.map((id) => responsables.find((persona) => persona.id === id)).filter((persona): persona is ResponsablePlan => Boolean(persona)).map((persona) => ({ id: persona.id, name: persona.name }))
              void guardar({ responsableId: personas[0]?.id ?? null, responsable: personas.map((persona) => persona.name).join(", ") || "Sin asignar", asignados: personas }, { id: fila.id, assigneeIds: ids })
            }}
          />
          {horarioPersona.length ? (
            <span className="group/hora relative flex h-full items-center">
              <span tabIndex={0} title={resumenPersona} aria-label={`Horario de ${fila.responsable}`} className="inline-flex text-[#667085]"><ClockIcon className="size-3" /></span>
              <span className="pointer-events-none absolute bottom-full left-0 z-30 mb-1 hidden whitespace-nowrap rounded bg-[#15122A] px-2 py-1 text-[10px] text-white group-hover/hora:block group-focus-within/hora:block">{resumenPersona}</span>
            </span>
          ) : null}
        </span>
        <span ref={(nodo) => { estadoPop.caja.current = nodo }} className="relative">
          <button ref={estadoPop.disparador} type="button" disabled={!marca} aria-expanded={estadoAbierto} aria-haspopup="menu" className={`inline-flex max-w-full items-center gap-1 truncate rounded-full px-1.5 py-0.5 text-[11px] font-medium disabled:cursor-default ${fila.estado === "HECHA" ? "bg-emerald-50 text-[#16A34A]" : fila.estado === "EN_CURSO" ? "bg-[#E7F0FB] text-[#1658B0]" : "bg-[#F3F4F6] text-[#3d4a63]"}`} onClick={() => { if (marca) setEstadoAbierto((valor) => !valor) }}>{ESTADO_TAREA_LABEL[fila.estado]}</button>
          {estadoAbierto ? (
            <span role="menu" aria-label={`Estado de ${fila.actividad}`} className="absolute left-0 z-30 mt-1 grid w-32 rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow" onKeyDown={(event) => { if (event.key === "Escape") setEstadoAbierto(false) }}>
              {ESTADOS_TAREA.map((estado) => (
                <button type="button" role="menuitem" key={estado} className="flex items-center gap-2 rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { setEstadoAbierto(false); if (estado !== fila.estado) void guardar({ estado }, { id: fila.id, status: estado }) }}>
                  <span className={`size-2 rounded-full ${ESTADO_TAREA_PUNTO[estado]}`} />
                  {ESTADO_TAREA_LABEL[estado]}
                </button>
              ))}
            </span>
          ) : null}
        </span>
        <EditorFecha campo="inicio" soloLectura={!propia} abierta={fecha === "inicio"} valor={fila.inicio} marca={fila.inicio ? marcas[fila.inicio] || "" : ""} color={CLASE_FECHA[colorFechaActividad(fila.inicio, false, fila.estado === "HECHA", hoyIso())]} borrador={borradorFecha} onBorrador={setBorradorFecha} onAbrir={() => { if (!propia) return; setBorradorFecha(fila.inicio ?? ""); setFecha("inicio") }} onCerrar={() => setFecha(null)} onGuardar={(valor) => { setFecha(null); void guardar({ inicio: valor }, { id: fila.id, fechaInicio: valor }) }} />
        <EditorFecha campo="fin" soloLectura={!propia} abierta={fecha === "fin"} valor={fila.fin} marca={fila.fin ? marcas[fila.fin] || "" : ""} fueraDeHorario={avisoFin} color={CLASE_FECHA[colorFechaActividad(fila.fin, true, fila.estado === "HECHA", hoyIso())]} borrador={borradorFecha} onBorrador={setBorradorFecha} onAbrir={() => { if (!propia) return; setBorradorFecha(fila.fin ?? ""); setFecha("fin") }} onCerrar={() => setFecha(null)} onGuardar={(valor) => { setFecha(null); void guardar({ fin: valor }, { id: fila.id, fechaFin: valor }) }} />
        <span ref={(nodo) => { kpiPop.caja.current = nodo }} className="relative min-w-0">
          <span className="flex min-w-0 flex-col">
            <button ref={kpiPop.disparador} type="button" disabled={!propia} className={`flex w-full min-w-0 items-center gap-1 text-left text-[11px] leading-tight disabled:cursor-default ${texto ? "text-[#1658B0]" : "text-[#98A2B3]"}`} title={texto || "KPI de éxito"} aria-label={texto ? `KPI de éxito ${texto}` : "KPI de éxito"} onClick={(event) => { if (!propia) return; anclaKpi.current = event.currentTarget; if (texto || !puedeArrastrar) { setEditandoExito(true); setKpi(false) } else setKpi((valor) => !valor) }}>
              <TargetIcon className="size-3 shrink-0" />
              <span className="truncate">{texto || "KPI de éxito"}</span>
            </button>
            {textoOperacion ? (
            <button type="button" disabled={!propia} className="flex w-full min-w-0 items-center gap-1 text-left text-[11px] leading-tight text-[#98A2B3] disabled:cursor-default" title={textoOperacion} aria-label={`KPI de operación ${textoOperacion}`} onClick={(event) => { if (!propia) return; anclaKpi.current = event.currentTarget; setEditandoOperacion(true) }}>
                <SettingsIcon className="size-3 shrink-0" />
                <span className="truncate">{textoOperacion}</span>
              </button>
            ) : (
              <button type="button" disabled={!propia} aria-label="+ KPI operación" className="hidden items-center gap-1 text-[11px] text-[#667085] group-hover:flex disabled:hidden" onClick={(event) => { if (!propia) return; anclaKpi.current = event.currentTarget; setEditandoOperacion(true) }}>
                <SettingsIcon className="size-3 shrink-0" /> + KPI operación
              </button>
            )}
          </span>
          {editandoExito ? <EditorMedida ancla={anclaKpi.current} etiqueta="KPI de éxito" nombre={fila.kpiNombre} actual={fila.kpiActual} meta={fila.kpiMeta} unidad={fila.kpiUnidad} onCerrar={() => setEditandoExito(false)} onGuardar={(valor) => { setEditandoExito(false); void guardar({ kpiNombre: valor.nombre, kpiMeta: numeroCelda(valor.meta), kpiUnidad: valor.unidad, kpiActual: numeroCelda(valor.actual) }, { id: fila.id, kpiNombre: valor.nombre, kpiMeta: valor.meta, kpiUnidad: valor.unidad, kpiActual: valor.actual }) }} /> : null}
          {editandoOperacion ? <EditorMedida ancla={anclaKpi.current} etiqueta="KPI de operación" nombre={fila.kpiOperacion} actual={fila.kpiOperacionActual} meta={fila.kpiOperacionMeta} unidad={fila.kpiOperacionUnidad} onCerrar={() => setEditandoOperacion(false)} onGuardar={(valor) => { setEditandoOperacion(false); void guardar({ kpiOperacion: valor.nombre, kpiOperacionMeta: numeroCelda(valor.meta), kpiOperacionUnidad: valor.unidad, kpiOperacionActual: numeroCelda(valor.actual) }, { id: fila.id, kpiOperacion: valor.nombre, kpiOperacionMeta: valor.meta, kpiOperacionUnidad: valor.unidad, kpiOperacionActual: valor.actual }) }} /> : null}
          {kpi ? (
            <span role="listbox" aria-label="Elegir KPI" className="absolute right-0 z-30 mt-1 grid max-h-64 w-64 overflow-auto rounded border border-[#1658B0] bg-white p-1 text-xs shadow">
              {nuevoKpi ? (
                <span className="mb-1 flex flex-wrap items-center gap-1">
                  <input autoFocus aria-label="Nombre del KPI nuevo" placeholder="+ Nuevo KPI" value={nombreKpi} onChange={(event) => setNombreKpi(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void crearKpi() } if (event.key === "Escape") { setNuevoKpi(false); setKpi(false) } }} className="h-7 min-w-24 flex-1 rounded border border-[#1658B0] px-1" />
                  <input aria-label="Meta del KPI nuevo" placeholder="Meta" value={metaKpi} onChange={(event) => setMetaKpi(event.target.value)} className="h-7 w-12 rounded border border-[#E4E7EC] px-1" />
                  <input aria-label="Unidad del KPI nuevo" placeholder="Unidad" value={unidadKpi} onChange={(event) => setUnidadKpi(event.target.value)} className="h-7 w-14 rounded border border-[#E4E7EC] px-1" />
                  <button type="button" aria-label="Guardar KPI nuevo" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void crearKpi() }}><CheckIcon className="size-3.5" /></button>
                  <button type="button" aria-label="Cancelar KPI nuevo" className="inline-flex size-7 items-center justify-center rounded border border-[#E4E7EC]" onClick={() => setNuevoKpi(false)}><XIcon className="size-3.5" /></button>
                </span>
              ) : <button type="button" className="mb-1 rounded px-2 py-1 text-left text-[#1658B0]" onClick={() => setNuevoKpi(true)}>+ Nuevo KPI</button>}
              <button type="button" className="rounded px-2 py-1 text-left text-[#98A2B3] hover:bg-[#E7F0FB]" onClick={() => { setKpi(false); onCambio((lista) => lista.map((item) => item.id === fila.id ? { ...item, kpiId: null } : item)); void vincularKpiAction({ id: fila.id, kpiId: null }).then((resultado) => { if (!resultado.ok) toast.error(resultado.error) }) }}>Sin KPI</button>
              {grupos.delProyecto.length > 0 ? <span className="px-2 pt-1 text-[10px] uppercase tracking-wide text-[#98A2B3]">De este proyecto</span> : null}
              {grupos.delProyecto.map((item) => <OpcionKpi key={item.id} item={item} onElegir={(kpiId) => { setKpi(false); onCambio((lista) => lista.map((filaActual) => filaActual.id === fila.id ? { ...filaActual, kpiId } : filaActual)); void vincularKpiAction({ id: fila.id, kpiId }).then((resultado) => { if (!resultado.ok) toast.error(resultado.error) }) }} />)}
              <span className="px-2 pt-1 text-[10px] uppercase tracking-wide text-[#98A2B3]">Del objetivo y el área</span>
              {grupos.delAmbito.map((item) => <OpcionKpi key={item.id} item={item} onElegir={(kpiId) => { setKpi(false); onCambio((lista) => lista.map((filaActual) => filaActual.id === fila.id ? { ...filaActual, kpiId } : filaActual)); void vincularKpiAction({ id: fila.id, kpiId }).then((resultado) => { if (!resultado.ok) toast.error(resultado.error) }) }} />)}
            </span>
          ) : null}
        </span>
        <EnlaceTarea id={fila.id} data-testid={`abrir-tarea-${fila.id}`} aria-label={`Abrir ${fila.actividad}`} className="inline-flex items-center justify-end gap-1 text-[#98A2B3] hover:text-[#1658B0]">
          {(fila.adjuntos ?? 0) > 0 ? <span className="text-[10px] tabular-nums text-[#98A2B3]">{fila.adjuntos}</span> : null}
          <ChevronRightIcon className="size-4" />
        </EnlaceTarea>
        <span className="relative">
          {puedeArrastrar ? <button type="button" aria-label="Mover" title="Mover" aria-expanded={menu !== "cerrado"} aria-haspopup="menu" className="inline-flex size-7 shrink-0 items-center justify-center whitespace-nowrap rounded-md border border-[#E4E7EC] bg-white text-[#1658B0]" onClick={() => setMenu((valor) => valor === "cerrado" ? "entregables" : "cerrado")}>
            <MoveHorizontalIcon className="size-3.5" />
          </button> : null}
          {menu === "entregables" ? (
            <span role="menu" className="absolute right-0 z-30 mt-1 grid w-48 rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow">
              <button type="button" role="menuitem" className="rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { void moverEntregable(null) }}>Sin entregable</button>
              {entregables.map((item) => <button type="button" role="menuitem" key={item.id} className="truncate rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { void moverEntregable(item.id) }}>{item.nombre}</button>)}
              <button type="button" role="menuitem" className="rounded px-2 py-1 text-left font-medium text-[#1658B0] hover:bg-[#E7F0FB]" onClick={() => setMenu("proyectos")}>Otro proyecto…</button>
            </span>
          ) : null}
          {menu === "proyectos" ? (
            <span role="menu" className="absolute right-0 z-30 mt-1 grid max-h-64 w-52 overflow-auto rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow">
              {proyectos.filter((item) => item.id !== proyecto.id).map((item) => <button type="button" role="menuitem" key={item.id} className="truncate rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { void moverProyecto(item.id) }}>{item.name}</button>)}
            </span>
          ) : null}
        </span>
        <span className="relative">
          {borrar ? (
            <span className="absolute right-0 bottom-full z-30 mb-1 w-44 rounded-md border border-[#E4E7EC] bg-white p-2 text-[11px] shadow">
              {hijas.length > 0 ? <span className="mb-1 block">Esta actividad tiene subtareas.</span> : <span className="mb-1 block">¿Eliminar esta actividad?</span>}
              <span className="flex flex-wrap gap-1">
                <button type="button" aria-label="Confirmar eliminar" className="inline-flex size-7 items-center justify-center rounded bg-red-700 text-white" onClick={() => { void quitar(hijas.length > 0 ? "borrar" : "soltar") }}><CheckIcon className="size-3.5" /></button>
                {hijas.length > 0 ? <button type="button" className="h-7 rounded border border-[#E4E7EC] px-1" onClick={() => { void quitar("soltar") }}>Soltar</button> : null}
                <button type="button" aria-label="Cancelar eliminar" className="inline-flex size-7 items-center justify-center rounded border border-[#E4E7EC]" onClick={() => setBorrar(false)}><XIcon className="size-3.5" /></button>
              </span>
            </span>
          ) : null}
          {fila.puedeEliminar === false ? null : <button type="button" aria-label={`Eliminar ${fila.actividad}`} className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-[#98A2B3] opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => setBorrar(true)}><Trash2Icon className="size-3.5" /></button>}
        </span>
      </div>
      {nivel === 0 && abierta ? (
        <div>
          {ordenarPorUrgencia(hijas).map((hija) => <Fila key={hija.id} fila={hija} hijas={[]} nivel={1} proyecto={proyecto} proyectos={proyectos} entregables={entregables} responsables={responsables} marcas={marcas} sobre={sobre} onCambio={onCambio} onCrear={onCrear} onMover={onMover} actorId={actorId} />)}
          {puedeCrear ? <div className="px-3 py-1" style={{ paddingLeft: 36 }}>
            <input
              aria-label={`Subtarea de ${fila.actividad}`}
              placeholder="Subtarea y Enter"
              className="h-7 w-full rounded-md border border-dashed border-[#4FB3DB] px-2 text-xs"
              onKeyDown={(event) => {
                if (event.key !== "Enter") return
                const campo = event.currentTarget
                const textoSub = campo.value.trim()
                if (textoSub.length < 3) { toast.error("Escriba al menos 3 caracteres."); return }
                void onCrear(proyecto.id, fila.entregableId ?? null, textoSub, campo, fila.id)
              }}
            />
          </div> : null}
        </div>
      ) : null}
    </div>
  )
}

function numeroCelda(valor: string) {
  if (!valor.trim()) return null
  const numero = Number(valor.replace(",", "."))
  return Number.isFinite(numero) ? numero : null
}

function EditorMedida({ ancla, etiqueta, nombre, actual, meta, unidad, onCerrar, onGuardar }: { ancla: HTMLElement | null; etiqueta: string; nombre: string; actual: number | null; meta: number | null; unidad: string; onCerrar: () => void; onGuardar: (valor: { nombre: string; actual: string; meta: string; unidad: string }) => void }) {
  const caja = useRef<HTMLSpanElement>(null)
  const [texto, setTexto] = useState(nombre)
  const [avance, setAvance] = useState(actual == null ? "" : String(actual))
  const [objetivo, setObjetivo] = useState(meta == null ? "" : String(meta))
  const [medida, setMedida] = useState(unidad)
  const [lugar, setLugar] = useState({ top: 8, left: 8 })
  function guardar() { onGuardar({ nombre: texto.trim(), actual: avance.trim(), meta: objetivo.trim(), unidad: medida.trim() }) }
  function tecla(event: KeyboardEvent) {
    if (event.key === "Enter") { event.preventDefault(); guardar() }
    if (event.key === "Escape") onCerrar()
  }
  useLayoutEffect(() => {
    const rect = ancla?.getBoundingClientRect()
    const ancho = 460
    const alto = caja.current?.offsetHeight || 48
    const left = Math.min(Math.max(8, rect?.left ?? 8), Math.max(8, window.innerWidth - ancho - 8))
    let top = (rect?.bottom ?? 8) + 6
    if (top + alto > window.innerHeight - 8) top = Math.max(8, (rect?.top ?? alto) - alto - 6)
    setLugar({ top, left })
  }, [ancla])
  return (
    <span ref={caja} data-testid="popover-kpi" style={{ top: lugar.top, left: lugar.left, width: 460 }} className="fixed z-50 flex flex-nowrap items-center gap-1 rounded-lg border border-[#1658B0] bg-white p-1.5 text-xs shadow-lg">
      <input autoFocus aria-label={etiqueta} value={texto} placeholder={etiqueta} onChange={(event) => setTexto(event.target.value)} onKeyDown={tecla} className="h-7 min-w-0 flex-1 rounded border border-[#1658B0] px-1" />
      <input aria-label={`Avance de ${etiqueta}`} value={avance} placeholder="Avance" onChange={(event) => setAvance(event.target.value)} onKeyDown={tecla} className="h-7 w-16 shrink-0 rounded border border-[#E4E7EC] px-1" />
      <input aria-label={`Meta de ${etiqueta}`} value={objetivo} placeholder="Meta" onChange={(event) => setObjetivo(event.target.value)} onKeyDown={tecla} className="h-7 w-16 shrink-0 rounded border border-[#E4E7EC] px-1" />
      <input aria-label={`Unidad de ${etiqueta}`} value={medida} placeholder="Unidad" onChange={(event) => setMedida(event.target.value)} onKeyDown={tecla} className="h-7 w-16 shrink-0 rounded border border-[#E4E7EC] px-1" />
      <button type="button" aria-label={`Guardar ${etiqueta}`} className="inline-flex size-7 shrink-0 items-center justify-center rounded bg-[#1658B0] text-white" onClick={guardar}><CheckIcon className="size-3.5" /></button>
    </span>
  )
}

function OpcionKpi({ item, onElegir }: { item: { id: string; nombre: string; actual: number | null; meta: number | null; unidad: string }; onElegir: (id: string) => void }) {
  const medida = medidaKpi({ kpiNombre: item.nombre, kpiActual: item.actual, kpiMeta: item.meta, kpiUnidad: item.unidad })
  return <button type="button" role="option" aria-selected={false} title={medida} className="truncate rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => onElegir(item.id)}>{medida}</button>
}

function AltaEntregable({ proyectoId, onCreado }: { proyectoId: string; onCreado: (item: EntregableVista) => void }) {
  return (
    <input aria-label="Nuevo entregable" placeholder="+ Entregable y Enter" className="h-8 w-full border-0 px-3 text-sm text-[#1658B0]" onKeyDown={(event) => {
      if (event.key !== "Enter") return
      const campo = event.currentTarget
      const nombre = campo.value.trim()
      if (nombre.length < 3) { toast.error("Escriba al menos 3 caracteres."); return }
      campo.value = ""
      void crearEntregableAction({ proyectoId, nombre }).then((resultado) => {
        if (!resultado.ok || !resultado.id) { toast.error(resultado.ok ? "No se pudo crear." : resultado.error); return }
        onCreado({ id: resultado.id, proyectoId, nombre, fecha: null, orden: 999, observaciones: [], enlaces: [] })
        campo.focus()
      })
    }} />
  )
}

function AsaSeccion({ team, nombre }: { team: string; nombre: string }) {
  const arrastre = useDraggable({ id: `sec:${team}` })
  return (
    <button type="button" ref={arrastre.setNodeRef} aria-label={`Arrastrar ${nombre}`} className="inline-flex size-6 cursor-grab items-center justify-center text-[#98A2B3] active:cursor-grabbing" {...arrastre.attributes} {...arrastre.listeners}>
      <GripVerticalIcon className="size-4" />
    </button>
  )
}

function CabezaSeccion({ team, children }: { team: string; children: ReactNode }) {
  const suelta = useDroppable({ id: `destino-sec:${team}` })
  return <header ref={suelta.setNodeRef} className={`flex items-center gap-2 border-b border-[#E4E7EC] px-1 pb-2 ${suelta.isOver ? "bg-[#F4F8FE]" : ""}`}>{children}</header>
}

function AsaProyecto({ id, nombre }: { id: string; nombre: string }) {
  const arrastre = useDraggable({ id: `proy:${id}` })
  return (
    <button type="button" ref={arrastre.setNodeRef} aria-label={`Arrastrar proyecto ${nombre}`} className="inline-flex size-6 cursor-grab items-center justify-center text-[#98A2B3] active:cursor-grabbing" {...arrastre.attributes} {...arrastre.listeners}>
      <GripVerticalIcon className="size-4" />
    </button>
  )
}

function CabezaProyecto({ id, children }: { id: string; children: ReactNode }) {
  const suelta = useDroppable({ id: `destino-proy:${id}` })
  return <header ref={suelta.setNodeRef} className={`flex items-center gap-3 border-b border-[#E4E7EC] bg-[#F4F8FE] px-3 py-2 ${suelta.isOver ? "ring-2 ring-[#1658B0]" : ""}`}>{children}</header>
}
