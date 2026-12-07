"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { usePathname } from "next/navigation"
import { ChevronLeftIcon, ChevronRightIcon, Maximize2Icon, XIcon } from "lucide-react"
import { TareaDetalle, type TareaVista } from "@/components/tarea-detalle"
import { ProveedorCajon } from "@/components/enlace-tarea"
import { EVENTO_TAREA, MARCA_HISTORIAL, guardarOrigen, idTarea, olvidarOrigen, urlConTarea, vecino, leerOrigen } from "@/lib/cajon-tarea"
import { leerTareaAction } from "@/server/plan-actions"
import { ChipEquipo } from "@/components/chip-equipo"

export function CajonTarea({ children, actorId, actorNombre = "" }: { children: ReactNode; actorId: string; actorNombre?: string }) {
  const [tareaId, setTareaId] = useState<string | null>(null)
  const [lista, setLista] = useState<string[]>([])
  const listaRef = useRef<string[]>([])
  const abierta = useRef(false)

  const escribir = useCallback((id: string | null, modo: "abrir" | "mover" | "cerrar") => {
    const href = urlConTarea(window.location.pathname + window.location.search, id)
    const marca = id ? { [MARCA_HISTORIAL]: id } : {}
    if (modo === "abrir" && !abierta.current) window.history.pushState(marca, "", href)
    else window.history.replaceState(modo === "cerrar" ? {} : marca, "", href)
    abierta.current = Boolean(id)
    setTareaId(id)
  }, [])

  const abrir = useCallback((id: string) => {
    escribir(id, abierta.current ? "mover" : "abrir")
  }, [escribir])

  const registrar = useCallback((ids: string[]) => {
    const previo = listaRef.current
    if (previo.length === ids.length && previo.every((item, indice) => item === ids[indice])) return
    listaRef.current = ids
    setLista(ids)
  }, [])

  useEffect(() => {
    const inicial = idTarea(window.location.search)
    if (inicial) {
      abierta.current = true
      setTareaId(inicial)
    }
    function alHistorial() {
      const id = idTarea(window.location.search)
      abierta.current = Boolean(id)
      setTareaId(id)
    }
    window.addEventListener("popstate", alHistorial)
    return () => window.removeEventListener("popstate", alHistorial)
  }, [])

  function cerrar() {
    escribir(null, "cerrar")
  }

  function ir(delta: -1 | 1) {
    if (!tareaId) return
    const siguiente = vecino(listaRef.current.length ? listaRef.current : lista, tareaId, delta)
    if (siguiente) escribir(siguiente, "mover")
  }

  return (
    <ProveedorCajon value={{ abrir, registrar }}>
      {children}
      {tareaId ? <Panel id={tareaId} actorId={actorId} actorNombre={actorNombre} lista={lista} onCerrar={cerrar} onIr={ir} /> : null}
    </ProveedorCajon>
  )
}

function Panel({ id, actorId, actorNombre, lista, onCerrar, onIr }: { id: string; actorId: string; actorNombre: string; lista: string[]; onCerrar: () => void; onIr: (delta: -1 | 1) => void }) {
  const [tarea, setTarea] = useState<TareaVista | null>(null)
  const [error, setError] = useState("")
  const anterior = vecino(lista, id, -1)
  const siguiente = vecino(lista, id, 1)

  useEffect(() => {
    let vivo = true
    setError("")
    void leerTareaAction(id).then((resultado) => {
      if (!vivo) return
      if (!resultado.ok || !("tarea" in resultado)) {
        setTarea(null)
        setError(resultado.ok ? "La tarea no existe." : resultado.error)
        return
      }
      setTarea(resultado.tarea)
    })
    return () => { vivo = false }
  }, [id])

  useEffect(() => {
    function tecla(event: KeyboardEvent) {
      const campo = event.target instanceof HTMLElement && (event.target.tagName === "INPUT" || event.target.tagName === "TEXTAREA" || event.target.tagName === "SELECT" || event.target.isContentEditable)
      if (event.key === "Escape" && !campo) {
        event.preventDefault()
        onCerrar()
      }
      if ((event.key === "ArrowUp" || event.key === "ArrowDown") && !campo) {
        event.preventDefault()
        onIr(event.key === "ArrowUp" ? -1 : 1)
      }
    }
    window.addEventListener("keydown", tecla)
    return () => window.removeEventListener("keydown", tecla)
  }, [onCerrar, onIr])

  useEffect(() => {
    function oir(event: Event) {
      const cambio = (event as CustomEvent<Record<string, unknown>>).detail
      if (!cambio || cambio.id !== id) return
      setTarea((actual) => actual ? {
        ...actual,
        ...(typeof cambio.title === "string" ? { titulo: cambio.title } : {}),
        ...(typeof cambio.status === "string" ? { estado: cambio.status as TareaVista["estado"] } : {}),
        ...(cambio.fechaInicio !== undefined ? { inicio: (cambio.fechaInicio as string | null) || null } : {}),
        ...(cambio.fechaFin !== undefined ? { fin: (cambio.fechaFin as string | null) || null } : {}),
        ...(cambio.assigneeId !== undefined ? { responsableId: (cambio.assigneeId as string | null) || null } : {}),
        ...(typeof cambio.responsable === "string" ? { responsable: cambio.responsable } : {}),
      } : actual)
    }
    window.addEventListener(EVENTO_TAREA, oir)
    return () => window.removeEventListener(EVENTO_TAREA, oir)
  }, [id])

  return (
    <div className="fixed inset-0 z-50 flex justify-end" data-testid="cajon-tarea">
      <button type="button" aria-label="Cerrar tarea" className="absolute inset-0 bg-[#15122A]/20" onClick={onCerrar} />
      <aside role="dialog" aria-modal="true" aria-label={tarea?.titulo || "Tarea"} className="relative flex h-full w-full flex-col border-l border-[#E4E7EC] bg-[#F8FAFD] shadow-xl md:w-[42vw] md:min-w-[24rem] md:max-w-[44rem]">
        <header className="flex items-center gap-1 border-b border-[#E4E7EC] bg-white px-3 py-2">
          <button type="button" aria-label="Tarea anterior" disabled={!anterior} className="inline-flex size-8 items-center justify-center rounded-md text-[#1658B0] disabled:text-[#D0D5DD]" onClick={() => onIr(-1)}><ChevronLeftIcon className="size-4" /></button>
          <button type="button" aria-label="Tarea siguiente" disabled={!siguiente} className="inline-flex size-8 items-center justify-center rounded-md text-[#1658B0] disabled:text-[#D0D5DD]" onClick={() => onIr(1)}><ChevronRightIcon className="size-4" /></button>
          <span className="flex min-w-0 flex-1 items-center gap-2 truncate text-sm text-[#3d4a63]">{tarea?.proyecto} <ChipEquipo team={tarea?.equipo} admin={tarea?.verSinEquipo} /></span>
          <a href={`/plan/tarea/${id}`} aria-label="Abrir en página completa" className="inline-flex size-8 items-center justify-center rounded-md text-[#1658B0] hover:bg-[#E7F0FB]" onClick={() => {
            const main = document.querySelector("main")
            guardarOrigen({ href: urlConTarea(window.location.pathname + window.location.search, null), scroll: main?.scrollTop ?? window.scrollY })
          }}><Maximize2Icon className="size-4" /></a>
          <button type="button" aria-label="Cerrar" className="inline-flex size-8 items-center justify-center rounded-md text-[#3d4a63] hover:bg-[#F3F4F6]" onClick={onCerrar}><XIcon className="size-4" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {error ? <p className="text-sm text-[#3d4a63]" role="alert">{error}</p> : null}
          {tarea ? <TareaDetalle tarea={tarea} actorId={actorId} actorNombre={actorNombre} presentacion="cajon" /> : error ? null : <p className="text-sm text-[#98A2B3]">Cargando…</p>}
        </div>
      </aside>
    </div>
  )
}

export function RestaurarScroll() {
  const path = usePathname()
  useEffect(() => {
    const origen = leerOrigen()
    if (!origen || !origen.href.startsWith(path)) return
    const main = document.querySelector("main")
    if (main) main.scrollTop = origen.scroll
    else window.scrollTo(0, origen.scroll)
    olvidarOrigen()
  }, [path])
  return null
}
