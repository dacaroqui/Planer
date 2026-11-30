"use client"

import { useEffect, useState } from "react"
import { CheckIcon, Trash2Icon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { IconoEnlace } from "@/components/icono-enlace"
import { dominioEnlace, urlPublica, type EnlaceVista, type ObservacionVista } from "@/lib/contenidos"
import { tiempoRelativo } from "@/lib/planer-ui"
import { crearEnlaceAction, crearEnlaceEntregableAction, crearObservacionAction, crearObservacionEntregableAction, eliminarEnlaceAction, eliminarEnlaceEntregableAction, eliminarObservacionAction, eliminarObservacionEntregableAction, guardarCeldaAction } from "@/server/plan-actions"

export function PanelActividad({
  tareaId, entregableId, actorId, puedeEditar, observaciones, enlaces, onObservaciones, onEnlaces, criterio, onCriterio, enfocarCriterio,
}: {
  tareaId?: string
  entregableId?: string
  actorId: string
  puedeEditar: boolean
  observaciones: ObservacionVista[]
  enlaces: EnlaceVista[]
  onObservaciones: (lista: ObservacionVista[]) => void
  onEnlaces: (lista: EnlaceVista[]) => void
  criterio?: string
  onCriterio?: (valor: string) => void
  enfocarCriterio?: boolean
}) {
  const [texto, setTexto] = useState("")
  const [revisado, setRevisado] = useState(false)
  const [url, setUrl] = useState("")
  const [titulo, setTitulo] = useState("")
  const [editandoCriterio, setEditandoCriterio] = useState(Boolean(enfocarCriterio))
  const [borradorCriterio, setBorradorCriterio] = useState(criterio || "")
  useEffect(() => { if (enfocarCriterio) setEditandoCriterio(true) }, [enfocarCriterio])
  async function guardarCriterio() {
    if (!tareaId) return
    const valor = borradorCriterio.trim()
    const resultado = await guardarCeldaAction({ id: tareaId, criterioAceptacion: valor })
    if (!resultado.ok) { toast.error(resultado.error); return }
    onCriterio?.(valor)
    setEditandoCriterio(false)
  }
  async function guardarNota() {
    const cuerpo = texto.trim()
    if (cuerpo.length < 2) { toast.error("Escriba la observación."); return }
    const resultado = tareaId
      ? await crearObservacionAction({ tareaId, cuerpo, revisado })
      : await crearObservacionEntregableAction({ entregableId: entregableId || "", cuerpo, revisado })
    if (!resultado.ok || !("observacion" in resultado)) {
      if (!resultado.ok && resultado.codigo === "dato-personal") setRevisado(true)
      toast.error(resultado.ok ? "No se pudo guardar." : resultado.error)
      return
    }
    onObservaciones([...observaciones, resultado.observacion])
    setTexto("")
    setRevisado(false)
  }
  async function guardarEnlace() {
    const limpia = urlPublica(url)
    if (!limpia) { toast.error("El enlace debe empezar por http:// o https://."); return }
    const resultado = tareaId
      ? await crearEnlaceAction({ tareaId, url: limpia, titulo })
      : await crearEnlaceEntregableAction({ entregableId: entregableId || "", url: limpia, titulo })
    if (!resultado.ok || !("enlace" in resultado)) { toast.error(resultado.ok ? "No se pudo guardar." : resultado.error); return }
    onEnlaces([...enlaces, resultado.enlace])
    setUrl("")
    setTitulo("")
  }
  return (
    <div data-testid="panel-actividad" className="grid gap-3 border-t border-[#E7F0FB] bg-[#F8FAFD] px-3 py-2">
      {tareaId ? (
        <section data-testid="criterio-aceptacion">
          <p className="mb-1 text-[11px] font-medium tracking-wide text-[#98A2B3] uppercase">Criterio de aceptación</p>
          {editandoCriterio ? (
            <span className="grid gap-1">
              <textarea autoFocus data-testid="editor-criterio" aria-label="Criterio de aceptación" value={borradorCriterio} rows={3} className="rounded border border-[#1658B0] px-2 py-1 text-sm" onChange={(event) => setBorradorCriterio(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void guardarCriterio() } if (event.key === "Escape") { setBorradorCriterio(criterio || ""); setEditandoCriterio(false) } }} />
              <span className="flex gap-1">
                <button type="button" aria-label="Guardar criterio" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void guardarCriterio() }}><CheckIcon className="size-3.5" /></button>
                <button type="button" aria-label="Cancelar criterio" className="inline-flex size-7 items-center justify-center rounded border border-[#E4E7EC]" onClick={() => { setBorradorCriterio(criterio || ""); setEditandoCriterio(false) }}><XIcon className="size-3.5" /></button>
              </span>
            </span>
          ) : (
            <button type="button" className="text-left text-sm" onClick={() => { if (!puedeEditar) return; setBorradorCriterio(criterio || ""); setEditandoCriterio(true) }}>{criterio?.trim() || "Sin criterio. Pulse para escribir."}</button>
          )}
        </section>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
      <section>
        <p className="mb-1 text-[11px] font-medium tracking-wide text-[#98A2B3] uppercase">Observaciones</p>
        <ol className="grid gap-1">
          {observaciones.map((nota) => (
            <li key={nota.id} className="flex items-start gap-2 text-sm">
              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#E7F0FB] text-[10px] font-semibold text-[#1658B0]" title={nota.autor}>{nota.autor.slice(0, 1)}</span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{nota.autor}</span>
                <span className="ml-2 text-[11px] text-[#98A2B3]">{tiempoRelativo(new Date(nota.createdAt))}</span>
                <span className="block whitespace-pre-wrap">{nota.cuerpo}</span>
              </span>
              {puedeEditar && nota.autorId === actorId ? (
                <button type="button" aria-label="Eliminar observación" data-testid={`borrar-nota-${nota.id}`} className="text-[#98A2B3]" onClick={() => { void (tareaId ? eliminarObservacionAction(nota.id) : eliminarObservacionEntregableAction(nota.id)).then((resultado) => { if (!resultado.ok) toast.error(resultado.error); else onObservaciones(observaciones.filter((item) => item.id !== nota.id)) }) }}><Trash2Icon className="size-3.5" /></button>
              ) : null}
            </li>
          ))}
        </ol>
        {puedeEditar ? (
          <span className="mt-1 flex flex-wrap items-center gap-1">
            <input data-testid="nueva-observacion" aria-label="Nueva observación" value={texto} placeholder="Escriba y pulse Enter" className="h-8 min-w-40 flex-1 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => { setTexto(event.target.value); setRevisado(false) }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void guardarNota() } if (event.key === "Escape") setTexto("") }} />
            <button type="button" aria-label="Guardar observación" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void guardarNota() }}><CheckIcon className="size-3.5" /></button>
            <button type="button" aria-label="Cancelar observación" className="inline-flex size-7 items-center justify-center rounded border border-[#E4E7EC]" onClick={() => setTexto("")}><XIcon className="size-3.5" /></button>
            {revisado ? <label className="flex items-center gap-1 text-[11px] text-amber-700"><input type="checkbox" checked={revisado} onChange={(event) => setRevisado(event.target.checked)} />Sin datos personales</label> : null}
          </span>
        ) : null}
      </section>
      <section>
        <p className="mb-1 text-[11px] font-medium tracking-wide text-[#98A2B3] uppercase">Enlaces</p>
        <ul className="grid gap-1">
          {enlaces.map((enlace) => (
            <li key={enlace.id} className="flex items-center gap-2 text-sm">
              <IconoEnlace url={enlace.url} />
              <a href={enlace.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-[#1658B0] hover:underline">{enlace.titulo || dominioEnlace(enlace.url)}</a>
              {puedeEditar ? <button type="button" aria-label="Eliminar enlace" data-testid={`borrar-enlace-${enlace.id}`} className="text-[#98A2B3]" onClick={() => { void (tareaId ? eliminarEnlaceAction(enlace.id) : eliminarEnlaceEntregableAction(enlace.id)).then((resultado) => { if (!resultado.ok) toast.error(resultado.error); else onEnlaces(enlaces.filter((item) => item.id !== enlace.id)) }) }}><Trash2Icon className="size-3.5" /></button> : null}
            </li>
          ))}
        </ul>
        {puedeEditar ? (
          <span className="mt-1 flex flex-wrap items-center gap-1">
            <input data-testid="nuevo-enlace" aria-label="URL del enlace" value={url} placeholder="https://" className="h-8 min-w-36 flex-1 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void guardarEnlace() } if (event.key === "Escape") { setUrl(""); setTitulo("") } }} />
            <input aria-label="Título del enlace" value={titulo} placeholder="Título" className="h-8 w-28 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => setTitulo(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void guardarEnlace() } }} />
            <button type="button" aria-label="Guardar enlace" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void guardarEnlace() }}><CheckIcon className="size-3.5" /></button>
            <button type="button" aria-label="Cancelar enlace" className="inline-flex size-7 items-center justify-center rounded border border-[#E4E7EC]" onClick={() => { setUrl(""); setTitulo("") }}><XIcon className="size-3.5" /></button>
          </span>
        ) : null}
      </section>
      </div>
    </div>
  )
}
