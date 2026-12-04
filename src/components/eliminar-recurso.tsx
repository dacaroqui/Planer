"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import { Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { eliminarPapeleraAction, prepararBorradoAction, restaurarPapeleraAction, type ResultadoPapelera } from "@/server/papelera-actions"

export function EliminarRecurso({
  tipo,
  id,
  nombre,
  onHecho,
  onAbrir,
  onCerrar,
}: {
  tipo: "proyecto" | "entregable"
  id: string
  nombre: string
  onHecho?: () => void
  onAbrir?: () => void
  onCerrar?: () => void
}) {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [resumen, setResumen] = useState<{ tareas: number; entregables: number; nombre: string } | null>(null)
  const [pendiente, setPendiente] = useState(false)

  const cerrarRef = useRef(onCerrar)
  cerrarRef.current = onCerrar
  useEffect(() => {
    if (!abierto) return
    function tecla(event: KeyboardEvent) {
      if (event.key !== "Escape") return
      setAbierto(false)
      cerrarRef.current?.()
    }
    window.addEventListener("keydown", tecla)
    return () => window.removeEventListener("keydown", tecla)
  }, [abierto])

  async function abrir(event: React.MouseEvent) {
    event.preventDefault()
    event.stopPropagation()
    const resultado = await prepararBorradoAction({ tipo, id })
    if (!resultado.ok || resultado.tareas == null || resultado.entregables == null) {
      toast.error(resultado.ok ? "No se pudo preparar." : resultado.error)
      return
    }
    setResumen({ nombre: resultado.nombre || nombre, tareas: resultado.tareas, entregables: resultado.entregables })
    setAbierto(true)
    onAbrir?.()
  }

  async function confirmar() {
    setPendiente(true)
    const resultado = await eliminarPapeleraAction({ tipo, id })
    setPendiente(false)
    if (!resultado.ok) { toast.error(resultado.error); return }
    setAbierto(false)
    onHecho?.()
    toast.success(resultado.message, {
      duration: 8000,
      action: {
        label: "Deshacer",
        onClick: () => {
          void restaurarPapeleraAction({ tipo, id }).then((vuelta: ResultadoPapelera) => {
            if (!vuelta.ok) toast.error(vuelta.error)
            else router.refresh()
          })
        },
      },
    })
    router.refresh()
  }

  const titulo = tipo === "proyecto" ? "este proyecto" : "este entregable"
  return (
    <>
      <button type="button" role="menuitem" aria-label={`Eliminar ${nombre}`} className="flex items-center gap-1 rounded px-2 py-1 text-left text-[#B42318] hover:bg-[#FEF3F2]" onClick={(event) => { void abrir(event) }}>
        <Trash2Icon className="size-3.5" /> Eliminar
      </button>
      {abierto && resumen ? createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#15122A]/30 p-4" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby={`borrar-${id}`} className="w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white p-4 shadow-lg">
            <h2 id={`borrar-${id}`} className="font-heading text-lg">Eliminar {titulo}</h2>
            <p className="mt-2 text-sm text-[#3d4a63]">
              ¿Eliminar «{resumen.nombre}»? Se ocultan {resumen.tareas} {resumen.tareas === 1 ? "tarea" : "tareas"} y {resumen.entregables} {resumen.entregables === 1 ? "entregable" : "entregables"}.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="h-9 rounded-lg border border-[#E4E7EC] px-3 text-sm" onClick={() => { setAbierto(false); onCerrar?.() }} disabled={pendiente}>Cancelar</button>
              <button type="button" className="h-9 rounded-lg bg-[#B42318] px-3 text-sm font-medium text-white" onClick={() => { void confirmar() }} disabled={pendiente}>Eliminar</button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  )
}
