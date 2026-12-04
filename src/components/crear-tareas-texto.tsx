"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { CheckIcon, SparklesIcon, Trash2Icon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { CampoFecha } from "@/components/campo-fecha"
import { LIMITE_TEXTO, type TareaLista } from "@/lib/tareas-texto"
import { crearTareasTextoAction, proponerTareasTextoAction } from "@/server/tareas-texto-actions"

type Persona = { id: string; name: string }

const vacia = (inicio: string, fin: string): TareaLista => ({
  titulo: "",
  descripcion: "",
  entregable: "",
  responsableId: "",
  fechaInicio: inicio,
  fechaFin: fin,
  kpiExitoNombre: "",
  kpiExitoMeta: "",
  kpiExitoUnidad: "",
  kpiOperacionNombre: "",
  kpiOperacionMeta: "",
  kpiOperacionUnidad: "",
})

export function CrearTareasTexto({
  proyectoId,
  inicio,
  fin,
  personas,
  entregables,
  abierto: abiertoProp,
  onCerrar,
}: {
  proyectoId: string
  inicio: string
  fin: string
  personas: Persona[]
  entregables: string[]
  abierto?: boolean
  onCerrar?: () => void
}) {
  const router = useRouter()
  const controlado = abiertoProp !== undefined
  const [interno, setInterno] = useState(false)
  const abierto = controlado ? Boolean(abiertoProp) : interno
  const [texto, setTexto] = useState("")
  const [tareas, setTareas] = useState<TareaLista[] | null>(null)
  const [gente, setGente] = useState(personas)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState("")
  const [abiertas, setAbiertas] = useState<number[]>([])
  function cerrar() {
    if (controlado) onCerrar?.()
    else setInterno(false)
    setTareas(null)
    setTexto("")
    setAviso("")
  }
  useEffect(() => {
    if (!abierto) return
    function tecla(event: KeyboardEvent) {
      if (event.key === "Escape") cerrar()
    }
    window.addEventListener("keydown", tecla)
    return () => window.removeEventListener("keydown", tecla)
  }, [abierto])
  async function generar() {
    setOcupado(true)
    setAviso("")
    const resultado = await proponerTareasTextoAction({ proyectoId, texto })
    setOcupado(false)
    if (!resultado.ok) { setAviso(resultado.error); return }
    setGente(resultado.personas)
    setTareas(resultado.tareas)
  }
  async function crear() {
    const listas = (tareas || []).filter((tarea) => tarea.titulo.trim().length >= 3)
    if (listas.length === 0) { toast.error("Escriba al menos una tarea."); return }
    setOcupado(true)
    const resultado = await crearTareasTextoAction({ proyectoId, tareas: listas })
    setOcupado(false)
    if (!resultado.ok) { toast.error(resultado.error); return }
    toast.success(resultado.creadas === 1 ? "Tarea creada." : `${resultado.creadas} tareas creadas.`)
    cerrar()
    router.refresh()
  }
  function cambiar(indice: number, parcial: Partial<TareaLista>) {
    setTareas((actual) => actual?.map((tarea, i) => i === indice ? { ...tarea, ...parcial } : tarea) || null)
  }
  const listas = tareas || []
  const confirmables = listas.filter((tarea) => tarea.titulo.trim().length >= 3).length
  return (
    <>
      {controlado ? null : (
        <button type="button" data-testid={`crear-tareas-${proyectoId}`} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#1658B0]" onClick={() => setInterno(true)}>
          <SparklesIcon className="size-3.5" /> Crear tareas desde texto
        </button>
      )}
      {abierto ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-[#15122A]/30 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) cerrar() }}>
          <div role="dialog" aria-modal="true" aria-label="Crear tareas desde texto" className="mt-8 max-h-[85vh] w-full max-w-3xl overflow-auto rounded-xl border border-[#E4E7EC] bg-white p-4 shadow-lg">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-heading text-xl text-[#15122A]">Crear tareas desde texto</h2>
              <button type="button" aria-label="Cerrar" className="inline-flex size-7 items-center justify-center rounded border border-[#E4E7EC]" onClick={cerrar}><XIcon className="size-3.5" /></button>
            </div>
            {tareas ? (
              <div data-testid="vista-previa-tareas" className="grid gap-3">
                <p className="text-sm text-[#3d4a63]">Nada se guarda hasta confirmar. Puede editar, quitar o agregar.</p>
                {listas.map((tarea, indice) => (
                  <div key={indice} className="grid gap-1 rounded-lg border border-[#E4E7EC] p-2">
                    <span className="flex flex-wrap items-center gap-1">
                      <input aria-label={`Título ${indice + 1}`} value={tarea.titulo} className="h-8 min-w-40 flex-1 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => cambiar(indice, { titulo: event.target.value })} />
                      <select aria-label={`Responsable ${indice + 1}`} value={tarea.responsableId} className="h-8 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => cambiar(indice, { responsableId: event.target.value })}>
                        <option value="">Sin responsable</option>
                        {gente.map((persona) => <option key={persona.id} value={persona.id}>{persona.name}</option>)}
                      </select>
                      <CampoFecha aria-label={`Inicio ${indice + 1}`} value={tarea.fechaInicio} className="h-8 w-28 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => cambiar(indice, { fechaInicio: event.target.value })} />
                      <CampoFecha aria-label={`Fin ${indice + 1}`} value={tarea.fechaFin} className="h-8 w-28 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => cambiar(indice, { fechaFin: event.target.value })} />
                      <button type="button" className="text-[11px] text-[#1658B0]" aria-expanded={abiertas.includes(indice)} onClick={() => setAbiertas((actual) => actual.includes(indice) ? actual.filter((item) => item !== indice) : [...actual, indice])}>{abiertas.includes(indice) ? "Menos" : "Más"}</button>
                      <button type="button" aria-label={`Quitar tarea ${indice + 1}`} className="inline-flex size-7 items-center justify-center text-[#98A2B3]" onClick={() => setTareas(listas.filter((_, i) => i !== indice))}><Trash2Icon className="size-3.5" /></button>
                    </span>
                    {abiertas.includes(indice) ? (
                      <>
                        <textarea aria-label={`Descripción ${indice + 1}`} value={tarea.descripcion} rows={2} className="rounded border border-[#E4E7EC] px-2 py-1 text-sm" onChange={(event) => cambiar(indice, { descripcion: event.target.value })} />
                        <input aria-label={`Entregable ${indice + 1}`} value={tarea.entregable} placeholder="Entregable" list={`entregables-${proyectoId}`} className="h-8 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => cambiar(indice, { entregable: event.target.value })} />
                        <span className="flex flex-wrap gap-1">
                          <input aria-label={`KPI de éxito ${indice + 1}`} value={tarea.kpiExitoNombre} placeholder="KPI de éxito" className="h-8 min-w-32 flex-1 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => cambiar(indice, { kpiExitoNombre: event.target.value })} />
                          <input aria-label={`Meta de éxito ${indice + 1}`} value={tarea.kpiExitoMeta} placeholder="Meta" className="h-8 w-20 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => cambiar(indice, { kpiExitoMeta: event.target.value })} />
                          <input aria-label={`Unidad de éxito ${indice + 1}`} value={tarea.kpiExitoUnidad} placeholder="Unidad" className="h-8 w-24 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => cambiar(indice, { kpiExitoUnidad: event.target.value })} />
                        </span>
                        <span className="flex flex-wrap gap-1">
                          <input aria-label={`KPI de operación ${indice + 1}`} value={tarea.kpiOperacionNombre} placeholder="KPI de operación" className="h-8 min-w-32 flex-1 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => cambiar(indice, { kpiOperacionNombre: event.target.value })} />
                          <input aria-label={`Meta de operación ${indice + 1}`} value={tarea.kpiOperacionMeta} placeholder="Meta" className="h-8 w-20 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => cambiar(indice, { kpiOperacionMeta: event.target.value })} />
                          <input aria-label={`Unidad de operación ${indice + 1}`} value={tarea.kpiOperacionUnidad} placeholder="Unidad" className="h-8 w-24 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => cambiar(indice, { kpiOperacionUnidad: event.target.value })} />
                        </span>
                      </>
                    ) : null}
                  </div>
                ))}
                <datalist id={`entregables-${proyectoId}`}>{entregables.map((nombre) => <option key={nombre} value={nombre} />)}</datalist>
                <span className="flex items-center gap-2">
                  <button type="button" className="text-sm text-[#1658B0]" onClick={() => setTareas([...listas, vacia(inicio, fin)])}>+ Agregar tarea</button>
                  <button type="button" disabled={ocupado} className="ml-auto inline-flex h-8 items-center gap-1 rounded bg-[#1658B0] px-3 text-sm text-white disabled:opacity-50" onClick={() => { void crear() }}>
                    <CheckIcon className="size-3.5" /> {confirmables === 1 ? "Crear 1 tarea" : `Crear ${confirmables} tareas`}
                  </button>
                </span>
              </div>
            ) : (
              <div className="grid gap-2">
                <textarea autoFocus aria-label="Descripción para generar tareas" value={texto} maxLength={LIMITE_TEXTO} rows={8} placeholder="Describa el proyecto, los entregables y lo que hay que hacer." className="rounded-lg border border-[#E4E7EC] px-3 py-2 text-sm" onChange={(event) => setTexto(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void generar() } }} />
                <span className="flex items-center justify-between gap-2 text-xs text-[#98A2B3]">
                  <span>{texto.length}/{LIMITE_TEXTO} · Ctrl+Enter genera</span>
                  <button type="button" disabled={ocupado} className="inline-flex h-8 items-center gap-1 rounded bg-[#1658B0] px-3 text-sm text-white disabled:opacity-50" onClick={() => { void generar() }}>
                    <SparklesIcon className="size-3.5" /> Generar
                  </button>
                </span>
                {aviso ? <p role="status" className="rounded-lg border border-[#E4E7EC] bg-[#F8FAFD] px-3 py-2 text-sm text-[#3d4a63]">{aviso}</p> : null}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  )
}
