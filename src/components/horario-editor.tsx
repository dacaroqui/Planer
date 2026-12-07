"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { CheckIcon, ClockIcon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { DIAS_SEMANA, horarioBase, resumenHorario, type DiaHorario } from "@/lib/horario"
import { CampoHora } from "@/components/campo-fecha"
import { guardarHorarioAction } from "@/server/horario-actions"

export function HorarioEditor({ userId, nombre, dias, puedeEditar }: { userId: string; nombre: string; dias: DiaHorario[]; puedeEditar: boolean }) {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [borrador, setBorrador] = useState<DiaHorario[]>(dias.length === 7 ? dias : horarioBase())
  const resumen = dias.length === 7 ? resumenHorario(dias) : ""
  function cambiar(dia: number, parcial: Partial<DiaHorario>) {
    setBorrador((actual) => actual.map((item) => item.dia === dia ? { ...item, ...parcial } : item))
  }
  async function guardar() {
    const resultado = await guardarHorarioAction({ userId, dias: borrador })
    if (!resultado.ok) { toast.error(resultado.error); return }
    toast.success(resultado.message)
    setAbierto(false)
    router.refresh()
  }
  if (!puedeEditar && !resumen) return null
  return (
    <span className="mt-1 block" data-testid={`horario-${userId}`} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
      <button type="button" className="inline-flex items-center gap-1 text-xs text-[#667085]" aria-label={`Horario de ${nombre}`} title={resumen || "Definir horario"} onClick={() => { if (!puedeEditar) return; setBorrador(dias.length === 7 ? dias : horarioBase()); setAbierto((valor) => !valor) }}>
        <ClockIcon className="size-3.5" />
        {resumen || "Definir horario"}
      </button>
      {abierto && puedeEditar ? (
        <span className="mt-2 grid gap-1 rounded-lg border border-[#E4E7EC] bg-[#F8FAFD] p-2" onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setAbierto(false) } if (event.key === "Enter") { event.preventDefault(); void guardar() } }}>
          {DIAS_SEMANA.map((dia) => {
            const item = borrador.find((fila) => fila.dia === dia.dia) || horarioBase()[dia.dia - 1]
            return (
              <span key={dia.dia} className="flex flex-wrap items-center gap-1 text-xs">
                <label className="inline-flex w-16 items-center gap-1 text-[#3d4a63]">
                  <input type="checkbox" aria-label={`Trabaja el ${dia.largo}`} checked={item.trabaja} onChange={(event) => cambiar(dia.dia, { trabaja: event.target.checked })} />
                  {dia.corto}
                </label>
                <CampoHora aria-label={`Inicio ${dia.largo}`} value={item.inicio} disabled={!item.trabaja} className="h-7 w-16 rounded border border-[#E4E7EC] bg-white px-1 disabled:opacity-40" onChange={(valor) => cambiar(dia.dia, { inicio: valor })} />
                <CampoHora aria-label={`Fin ${dia.largo}`} value={item.fin} disabled={!item.trabaja} className="h-7 w-16 rounded border border-[#E4E7EC] bg-white px-1 disabled:opacity-40" onChange={(valor) => cambiar(dia.dia, { fin: valor })} />
                <input aria-label={`Nota ${dia.largo}`} value={item.notas} placeholder="Nota" disabled={!item.trabaja} className="h-7 w-28 rounded border border-[#E4E7EC] bg-white px-1 disabled:opacity-40" onChange={(event) => cambiar(dia.dia, { notas: event.target.value })} />
              </span>
            )
          })}
          <span className="mt-1 flex gap-1">
            <button type="button" aria-label="Guardar horario" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void guardar() }}><CheckIcon className="size-3.5" /></button>
            <button type="button" aria-label="Cancelar horario" className="inline-flex size-7 items-center justify-center rounded border border-[#E4E7EC] bg-white" onClick={() => setAbierto(false)}><XIcon className="size-3.5" /></button>
          </span>
        </span>
      ) : null}
    </span>
  )
}
