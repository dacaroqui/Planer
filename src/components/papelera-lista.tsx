"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { purgarPapeleraAction, restaurarPapeleraAction } from "@/server/papelera-actions"

export type ItemPapelera = {
  tipo: "proyecto" | "entregable"
  id: string
  nombre: string
  detalle: string
  deletedAt: string
  deletedBy: string
}

export function PapeleraLista({ items }: { items: ItemPapelera[] }) {
  const router = useRouter()
  const [purga, setPurga] = useState<ItemPapelera | null>(null)
  const [escrito, setEscrito] = useState("")
  const [pendiente, setPendiente] = useState(false)

  async function restaurar(item: ItemPapelera) {
    const resultado = await restaurarPapeleraAction({ tipo: item.tipo, id: item.id })
    if (!resultado.ok) { toast.error(resultado.error); return }
    toast.success("Restaurado.")
    router.refresh()
  }

  async function purgar() {
    if (!purga) return
    setPendiente(true)
    const resultado = await purgarPapeleraAction({ tipo: purga.tipo, id: purga.id, nombre: escrito })
    setPendiente(false)
    if (!resultado.ok) { toast.error(resultado.error); return }
    setPurga(null)
    setEscrito("")
    toast.success("Eliminado definitivamente.")
    router.refresh()
  }

  if (items.length === 0) return <p className="text-sm text-muted-foreground">La papelera está vacía.</p>
  return (
    <div className="grid gap-2">
      {items.map((item) => (
        <article key={`${item.tipo}-${item.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E7EC] bg-white px-4 py-3">
          <div>
            <p className="text-sm font-medium">{item.nombre}</p>
            <p className="text-xs text-[#667085]">{item.detalle} · {new Date(item.deletedAt).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })} · {item.deletedBy}</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="h-8 rounded-lg border border-[#E4E7EC] px-3 text-sm text-[#1658B0]" onClick={() => { void restaurar(item) }}>Restaurar</button>
            <button type="button" className="h-8 rounded-lg px-3 text-sm text-[#B42318]" onClick={() => { setPurga(item); setEscrito("") }}>Eliminar definitivamente</button>
          </div>
        </article>
      ))}
      {purga ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#15122A]/30 p-4" onKeyDown={(event) => { if (event.key === "Escape") setPurga(null) }}>
          <div role="dialog" aria-modal="true" aria-labelledby="purga-titulo" className="w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white p-4 shadow-lg">
            <h2 id="purga-titulo" className="font-heading text-lg">Eliminar definitivamente</h2>
            <p className="mt-2 text-sm text-[#3d4a63]">Escriba «{purga.nombre}» para confirmar. Esta acción no se puede deshacer.</p>
            <input aria-label="Confirmar nombre" value={escrito} onChange={(event) => setEscrito(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") setPurga(null) }} className="mt-3 h-10 w-full rounded-lg border border-[#E4E7EC] px-3 text-sm" />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="h-9 rounded-lg border border-[#E4E7EC] px-3 text-sm" onClick={() => setPurga(null)}>Cancelar</button>
              <button type="button" className="h-9 rounded-lg bg-[#B42318] px-3 text-sm font-medium text-white disabled:opacity-40" disabled={escrito.trim() !== purga.nombre || pendiente} onClick={() => { void purgar() }}>Eliminar definitivamente</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
