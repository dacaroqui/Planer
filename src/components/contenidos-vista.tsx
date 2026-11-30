"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import Link from "next/link"
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, Link2Icon, ListChecksIcon, PaperclipIcon, StickyNoteIcon } from "lucide-react"
import { toast } from "sonner"
import { CLASE_FECHA, colorFechaActividad } from "@/lib/entregables"
import { EditorFecha } from "@/components/plan-compacto"
import { IconoEnlace } from "@/components/icono-enlace"
import { PanelActividad } from "@/components/panel-actividad"
import { useCerrarPopover } from "@/components/use-cerrar-popover"
import {
  FRENTE_COLOR,
  FRENTE_LABEL,
  FRENTES,
  TIPOS_CONTENIDO,
  atrasada,
  contarVideos,
  diasHabiles,
  etiquetaDia,
  etiquetaRango,
  hoyBogota,
  lunesDe,
  progresoPersona,
  sumarDias,
  type FilaContenido,
  type FrenteContenido,
} from "@/lib/contenidos"
import { alternarHecha } from "@/lib/plan-trabajo"
import { guardarCeldaAction, guardarFechaContenidoAction, guardarMetaContenidoAction } from "@/server/plan-actions"

type Responsable = { id: string; name: string; teams: string[] }

export function ContenidosVista({ filas: iniciales, responsables, actorId }: { filas: FilaContenido[]; responsables: Responsable[]; actorId: string }) {
  const [filas, setFilas] = useState(iniciales)
  const [lunes, setLunes] = useState(() => lunesDe(hoyBogota()))
  const [frente, setFrente] = useState("")
  const [persona, setPersona] = useState("")
  const [estado, setEstado] = useState("")
  const [canal, setCanal] = useState("")
  const [tipo, setTipo] = useState("")
  const [panel, setPanel] = useState<string | null>(null)
  const [foco, setFoco] = useState<"notas" | "criterio">("notas")
  const hoy = hoyBogota()
  const domingo = sumarDias(lunes, 6)
  useEffect(() => { setFilas(iniciales) }, [iniciales])
  const canales = [...new Set(filas.map((fila) => fila.canal).filter(Boolean))].sort()
  const visibles = filas.filter((fila) => {
    if (fila.fechaEntrega < lunes || fila.fechaEntrega > domingo) return false
    if (frente && fila.frente !== frente) return false
    if (persona && fila.responsableId !== persona) return false
    if (tipo && fila.tipo !== tipo) return false
    if (canal && fila.canal !== canal) return false
    if (estado === "hecho" && fila.estado !== "HECHA") return false
    if (estado === "pendiente" && fila.estado === "HECHA") return false
    if (estado === "atrasado" && !atrasada(fila.fechaEntrega, fila.estado, hoy)) return false
    return true
  })
  const dias = [...new Set(visibles.map((fila) => fila.fechaEntrega))].sort()
  const personasHoy = resumenDia(filas.filter((fila) => fila.fechaEntrega === hoy), hoy)
  const habiles = diasHabiles(lunes, domingo)
  const metas = new Map<string, number>()
  for (const fila of visibles) {
    if (fila.tipo !== "Video" || !fila.responsableId) continue
    metas.set(fila.responsableId, fila.videosPorDia)
  }
  const hechosSemana = visibles.filter((fila) => fila.tipo === "Video" && fila.estado === "HECHA").length
  const metaSemana = [...metas.values()].reduce((suma, videos) => suma + videos * habiles, 0)
  const semana = { hechos: hechosSemana, meta: metaSemana, porcentaje: metaSemana ? Math.min(100, Math.round((hechosSemana / metaSemana) * 100)) : 0 }
  function actualizar(tareaId: string, patch: Partial<FilaContenido>) {
    setFilas((lista) => lista.map((fila) => fila.tareaId === tareaId ? { ...fila, ...patch } : fila))
  }
  return (
    <div data-testid="vista-contenidos" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" data-testid="semana-anterior" aria-label="Semana anterior" className="inline-flex size-8 items-center justify-center rounded-md border border-[#E4E7EC]" onClick={() => setLunes(sumarDias(lunes, -7))}><ChevronLeftIcon className="size-4" /></button>
        <span className="text-sm font-medium">{etiquetaRango(lunes, domingo)}</span>
        <button type="button" data-testid="semana-siguiente" aria-label="Semana siguiente" className="inline-flex size-8 items-center justify-center rounded-md border border-[#E4E7EC]" onClick={() => setLunes(sumarDias(lunes, 7))}><ChevronRightIcon className="size-4" /></button>
        <button type="button" data-testid="hoy" className="h-8 rounded-md border border-[#E4E7EC] px-2 text-sm text-[#1658B0]" onClick={() => setLunes(lunesDe(hoy))}>Hoy</button>
      </div>
      <div className="flex flex-wrap gap-1">
        <Chip prueba="filtro-frente" etiqueta="Frente" valor={frente ? FRENTE_LABEL[frente as FrenteContenido] : ""} onLimpiar={() => setFrente("")} opciones={FRENTES.map((item) => ({ id: item, label: FRENTE_LABEL[item] }))} onElegir={setFrente} />
        <Chip prueba="filtro-responsable" etiqueta="Responsable" valor={responsables.find((item) => item.id === persona)?.name || ""} onLimpiar={() => setPersona("")} opciones={responsables.map((item) => ({ id: item.id, label: item.name }))} onElegir={setPersona} />
        <Chip prueba="filtro-estado" etiqueta="Estado" valor={estado === "hecho" ? "Hecho" : estado === "pendiente" ? "Pendiente" : estado === "atrasado" ? "Atrasado" : ""} onLimpiar={() => setEstado("")} opciones={[{ id: "pendiente", label: "Pendiente" }, { id: "hecho", label: "Hecho" }, { id: "atrasado", label: "Atrasado" }]} onElegir={setEstado} />
        <Chip prueba="filtro-canal" etiqueta="Canal" valor={canal} onLimpiar={() => setCanal("")} opciones={canales.map((item) => ({ id: item, label: item }))} onElegir={setCanal} />
        <Chip prueba="filtro-tipo" etiqueta="Tipo" valor={tipo} onLimpiar={() => setTipo("")} opciones={TIPOS_CONTENIDO.map((item) => ({ id: item, label: item }))} onElegir={setTipo} />
      </div>
      <div data-testid="resumen-hoy" className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-sm">
        <p className="text-[11px] font-medium tracking-wide text-[#98A2B3] uppercase">Hoy</p>
        <p>{personasHoy.length ? personasHoy.map((item) => `${item.nombre} ${item.hechos}/${item.meta}`).join(" · ") : "Sin videos para hoy."}</p>
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between text-xs text-[#3d4a63]">
          <span>Semana · {semana.hechos}/{semana.meta} videos</span>
        </div>
        <span className="block h-1.5 overflow-hidden rounded-full bg-[#E7F0FB]" data-testid="avance-semana"><span className="block h-full bg-[#1658B0]" style={{ width: `${semana.porcentaje}%` }} /></span>
      </div>
      {dias.length === 0 ? <p className="rounded-lg border border-dashed border-[#E4E7EC] px-3 py-6 text-sm text-[#98A2B3]">No hay piezas en esta semana.</p> : dias.map((dia) => {
        const delDia = visibles.filter((fila) => fila.fechaEntrega === dia)
        const resumen = resumenDia(delDia, dia)
        return (
          <section key={dia}>
            <header className="flex flex-wrap items-center gap-2 border-b border-[#E4E7EC] py-1 text-sm">
              <span className="font-medium">{etiquetaDia(dia)}</span>
              {resumen.map((item) => (
                <MetaPersona key={item.id} item={item} puede={delDia.some((fila) => fila.responsableId === item.id && fila.puedeEditar)} onGuardar={(videosPorDia) => {
                  const fila = delDia.find((actual) => actual.responsableId === item.id)
                  if (!fila?.proyectoId) return
                  void guardarMetaContenidoAction({ userId: item.id, proyectoId: fila.proyectoId, videosPorDia }).then((resultado) => {
                    if (!resultado.ok) { toast.error(resultado.error); return }
                    setFilas((lista) => lista.map((actual) => actual.responsableId === item.id && actual.proyectoId === fila.proyectoId ? { ...actual, videosPorDia } : actual))
                  })
                }} />
              ))}
            </header>
            {delDia.map((fila) => (
              <article key={fila.tareaId} data-testid={`pieza-${fila.codigo}`} className="border-b border-[#F0F2F5]">
                <div className="grid items-center gap-2 px-1 py-1.5 text-sm" style={{ gridTemplateColumns: "22px 72px minmax(0,1fr) 120px 28px 28px 96px 22px 22px 22px 22px" }}>
                  <button type="button" aria-label={fila.estado === "HECHA" ? `Volver a pendiente ${fila.codigo}` : `Marcar hecha ${fila.codigo}`} aria-pressed={fila.estado === "HECHA"} className={`inline-flex size-4 items-center justify-center rounded border ${fila.estado === "HECHA" ? "border-[#16A34A] bg-[#16A34A] text-white" : "border-[#E4E7EC] text-transparent"}`} onClick={() => {
                    const siguiente = alternarHecha(fila.estado)
                    actualizar(fila.tareaId, { estado: siguiente })
                    void guardarCeldaAction({ id: fila.tareaId, status: siguiente }).then((resultado) => { if (!resultado.ok) { toast.error(resultado.error); actualizar(fila.tareaId, { estado: fila.estado }) } })
                  }}><CheckIcon className="size-3" /></button>
                  <span className="font-mono text-xs">{fila.codigo}</span>
                  <Link href={`/plan/tarea/${fila.tareaId}`} className={`truncate ${fila.estado === "HECHA" ? "text-[#98A2B3] line-through" : ""}`}>{fila.titulo}</Link>
                  <span className="flex items-center gap-1">
                    <span className={`truncate rounded-full px-1.5 py-0.5 text-[10px] font-medium ${FRENTE_COLOR[fila.frente as FrenteContenido] || "bg-[#F3F4F6]"}`}>{FRENTE_LABEL[fila.frente as FrenteContenido] || fila.frente}</span>
                  </span>
                  <IconoEnlace url={urlCanal(fila.canal)} />
                  <ResponsablePieza fila={fila} responsables={responsables} onElegir={(responsableId, responsable) => {
                    const videosPorDia = filas.find((item) => item.responsableId === responsableId && item.proyectoId === fila.proyectoId)?.videosPorDia ?? 3
                    actualizar(fila.tareaId, { responsableId, responsable, videosPorDia })
                    void guardarCeldaAction({ id: fila.tareaId, assigneeId: responsableId }).then((resultado) => { if (!resultado.ok) toast.error(resultado.error) })
                  }} />
                  <FechaPieza fila={fila} onGuardar={(fechaEntrega) => {
                    if (!fechaEntrega) return
                    actualizar(fila.tareaId, { fechaEntrega })
                    void guardarFechaContenidoAction({ tareaId: fila.tareaId, fechaEntrega }).then((resultado) => { if (!resultado.ok) toast.error(resultado.error) })
                  }} />
                  <button type="button" data-notas data-testid={`abrir-criterio-${fila.tareaId}`} aria-label={`Criterio de ${fila.codigo}`} className={fila.criterioAceptacion?.trim() ? "text-emerald-600" : "text-[#98A2B3]"} onClick={() => { setFoco("criterio"); setPanel((actual) => actual === fila.tareaId && foco === "criterio" ? null : fila.tareaId) }}><ListChecksIcon className="size-3.5" /></button>
                  <button type="button" data-notas data-testid={`abrir-notas-${fila.tareaId}`} aria-label={`Observaciones de ${fila.codigo}`} className="relative text-[#98A2B3]" onClick={() => { setFoco("notas"); setPanel((actual) => actual === fila.tareaId && foco === "notas" ? null : fila.tareaId) }}>
                    <StickyNoteIcon className="size-3.5" />
                    {fila.observaciones.length > 0 ? <span className="absolute -top-1 text-[9px] text-[#1658B0]">{fila.observaciones.length}</span> : null}
                  </button>
                  <button type="button" data-notas data-testid={`abrir-enlaces-${fila.tareaId}`} aria-label={`Enlaces de ${fila.codigo}`} className="relative text-[#98A2B3]" onClick={() => setPanel((actual) => actual === fila.tareaId ? null : fila.tareaId)}>
                    <Link2Icon className="size-3.5" />
                    {fila.enlaces.length > 0 ? <span className="absolute -top-1 text-[9px] text-[#1658B0]">{fila.enlaces.length}</span> : null}
                  </button>
                  <Link data-testid={`evidencias-${fila.tareaId}`} aria-label={`Evidencias de ${fila.codigo}`} href={`/plan/tarea/${fila.tareaId}#evidencias`} className="relative text-[#98A2B3]">
                    <PaperclipIcon className="size-3.5" />
                    {(fila.adjuntos ?? 0) > 0 ? <span className="absolute -top-1 text-[9px] text-[#1658B0]">{fila.adjuntos}</span> : null}
                  </Link>
                </div>
                {panel === fila.tareaId ? (
                  <PanelFila onCerrar={() => setPanel(null)}>
                    <PanelActividad tareaId={fila.tareaId} actorId={actorId} puedeEditar={fila.puedeEditar} observaciones={fila.observaciones} enlaces={fila.enlaces} criterio={fila.criterioAceptacion} enfocarCriterio={foco === "criterio"} onCriterio={(valor) => actualizar(fila.tareaId, { criterioAceptacion: valor })} onObservaciones={(lista) => actualizar(fila.tareaId, { observaciones: lista })} onEnlaces={(lista) => actualizar(fila.tareaId, { enlaces: lista })} />
                  </PanelFila>
                ) : null}
              </article>
            ))}
          </section>
        )
      })}
    </div>
  )
}

function urlCanal(canal: string) {
  const texto = canal.toLowerCase()
  if (texto.includes("tiktok")) return "https://tiktok.com"
  if (texto.includes("instagram")) return "https://instagram.com"
  if (texto.includes("youtube")) return "https://youtube.com"
  if (texto.includes("drive")) return "https://drive.google.com"
  return "https://ejemplo.com"
}

function resumenDia(filas: FilaContenido[], fecha: string) {
  const videos = contarVideos(filas, fecha)
  const ids = [...new Set(videos.map((fila) => fila.responsableId).filter((id): id is string => Boolean(id)))]
  return ids.map((id) => {
    const propias = videos.filter((fila) => fila.responsableId === id)
    const nombre = filas.find((fila) => fila.responsableId === id)?.responsable || "Sin asignar"
    const progreso = progresoPersona(propias.filter((fila) => fila.estado === "HECHA").length, propias[0]?.videosPorDia ?? 3)
    return { id, nombre: nombre.split(" ")[0], ...progreso }
  })
}

function MetaPersona({ item, puede, onGuardar }: { item: { id: string; nombre: string; hechos: number; meta: number }; puede: boolean; onGuardar: (valor: number) => void }) {
  const [edita, setEdita] = useState(false)
  const [valor, setValor] = useState(String(item.meta))
  if (!edita) return <button type="button" data-testid={`meta-${item.id}`} className="rounded-full bg-[#F4F8FE] px-2 py-0.5 text-xs" onClick={() => puede && setEdita(true)}>{item.nombre} {item.hechos}/{item.meta}</button>
  return <input autoFocus aria-label={`Meta de ${item.nombre}`} value={valor} className="h-7 w-16 rounded border border-[#1658B0] px-1 text-xs" onChange={(event) => setValor(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { const numero = Number(valor); if (numero >= 1) onGuardar(numero); setEdita(false) } if (event.key === "Escape") setEdita(false) }} onBlur={() => setEdita(false)} />
}

function FechaPieza({ fila, onGuardar }: { fila: FilaContenido; onGuardar: (valor: string | null) => void }) {
  const [abierta, setAbierta] = useState(false)
  const [borrador, setBorrador] = useState(fila.fechaEntrega)
  return <EditorFecha campo="fin" etiqueta="Entrega" abierta={abierta} valor={fila.fechaEntrega} color={CLASE_FECHA[colorFechaActividad(fila.fechaEntrega, true, fila.estado === "HECHA", hoyBogota())]} borrador={borrador} onBorrador={setBorrador} onAbrir={() => { setBorrador(fila.fechaEntrega); setAbierta(true) }} onCerrar={() => setAbierta(false)} onGuardar={(valor) => { setAbierta(false); onGuardar(valor) }} />
}

function ResponsablePieza({ fila, responsables, onElegir }: { fila: FilaContenido; responsables: Responsable[]; onElegir: (id: string | null, nombre: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const pop = useCerrarPopover(abierto, () => setAbierto(false))
  const iniciales = fila.responsable === "Sin asignar" ? "?" : fila.responsable.slice(0, 1)
  return (
    <span ref={(nodo) => { pop.caja.current = nodo }} className="relative">
      <button ref={pop.disparador} type="button" aria-label={`Responsable ${fila.responsable}`} className="inline-flex size-6 items-center justify-center rounded-full bg-[#E7F0FB] text-[10px] font-semibold text-[#1658B0]" onClick={() => fila.puedeEditar && setAbierto((valor) => !valor)}>{iniciales}</button>
      {abierto ? (
        <span className="absolute left-0 z-30 mt-1 grid max-h-48 w-44 overflow-auto rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow">
          <button type="button" className="rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { setAbierto(false); onElegir(null, "Sin asignar") }}>Sin asignar</button>
          {responsables.map((persona) => <button type="button" key={persona.id} className="truncate rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { setAbierto(false); onElegir(persona.id, persona.name) }}>{persona.name}</button>)}
        </span>
      ) : null}
    </span>
  )
}

function PanelFila({ children, onCerrar }: { children: ReactNode; onCerrar: () => void }) {
  const pop = useCerrarPopover(true, onCerrar, { ignorarMousedown: (event) => Boolean((event.target as HTMLElement | null)?.closest?.("[data-notas]")) })
  return <div ref={(nodo) => { pop.caja.current = nodo }}>{children}</div>
}

function Chip({ prueba, etiqueta, valor, opciones, onElegir, onLimpiar }: { prueba: string; etiqueta: string; valor: string; opciones: { id: string; label: string }[]; onElegir: (id: string) => void; onLimpiar: () => void }) {
  const [abierto, setAbierto] = useState(false)
  const pop = useCerrarPopover(abierto, () => setAbierto(false))
  const lista = useMemo(() => opciones, [opciones])
  return (
    <span ref={(nodo) => { pop.caja.current = nodo }} className="relative">
      <button ref={pop.disparador} type="button" data-testid={prueba} className={`h-7 rounded-full border px-2 text-xs ${valor ? "border-[#1658B0] bg-[#E7F0FB] text-[#1658B0]" : "border-[#E4E7EC] text-[#3d4a63]"}`} onClick={() => setAbierto((item) => !item)}>{etiqueta}{valor ? `: ${valor}` : ""}</button>
      {valor ? <button type="button" aria-label={`Quitar ${etiqueta}`} className="ml-1 text-xs text-[#98A2B3]" onClick={onLimpiar}>×</button> : null}
      {abierto ? (
        <span className="absolute left-0 z-30 mt-1 grid max-h-48 w-44 overflow-auto rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow">
          {lista.map((opcion) => <button type="button" key={opcion.id} className="truncate rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { onElegir(opcion.id); setAbierto(false) }}>{opcion.label}</button>)}
        </span>
      ) : null}
    </span>
  )
}
