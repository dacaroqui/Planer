"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, Trash2Icon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { DateTime } from "luxon"
import type { EspacioFecha, TipoFecha } from "@/lib/fechas-especiales"
import { fechaVisible } from "@/lib/fecha-es"
import { CampoFecha } from "@/components/campo-fecha"
import { eliminarFechaEspecialAction, guardarFechaEspecialAction } from "@/server/fechas-acciones"

export type FilaFecha = {
  id: string
  fecha: string
  nombre: string
  tipo: TipoFecha
  espacio: EspacioFecha
  recurrente: boolean
  nota: string
}

const TIPOS: { id: TipoFecha; label: string }[] = [
  { id: "FESTIVO", label: "Festivo" },
  { id: "COMERCIAL", label: "Comercial" },
  { id: "PROPIA", label: "Propia" },
]
const ESPACIOS: { id: EspacioFecha; label: string }[] = [
  { id: "AMBOS", label: "Ambos" },
  { id: "CIFES", label: "CIFES" },
  { id: "LUVANIA", label: "Luvania" },
]

function mesVecino(mes: string, delta: number) {
  return DateTime.fromISO(`${mes}-01`, { zone: "utc" }).plus({ months: delta }).toFormat("yyyy-MM")
}

export function FechasMes({ mes, filas, puedeEditar }: { mes: string; filas: FilaFecha[]; puedeEditar: boolean }) {
  const router = useRouter()
  const titulo = DateTime.fromISO(`${mes}-01`, { zone: "utc" }).setLocale("es").toFormat("LLLL yyyy")
  const [nueva, setNueva] = useState(false)
  const [editando, setEditando] = useState<string | null>(null)
  async function guardar(valor: FilaFecha) {
    const resultado = await guardarFechaEspecialAction(valor)
    if (!resultado.ok) { toast.error(resultado.error); return }
    setNueva(false)
    setEditando(null)
    router.refresh()
  }
  async function quitar(id: string) {
    const resultado = await eliminarFechaEspecialAction(id)
    if (!resultado.ok) { toast.error(resultado.error); return }
    router.refresh()
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/fechas?mes=${mesVecino(mes, -1)}`} aria-label="Mes anterior" className="inline-flex size-8 items-center justify-center rounded-md border border-[#E4E7EC]"><ChevronLeftIcon className="size-4" /></Link>
        <h1 className="font-heading text-3xl capitalize text-[#15122A]">{titulo}</h1>
        <Link href={`/fechas?mes=${mesVecino(mes, 1)}`} aria-label="Mes siguiente" className="inline-flex size-8 items-center justify-center rounded-md border border-[#E4E7EC]"><ChevronRightIcon className="size-4" /></Link>
      </div>
      <p className="text-sm text-[#3d4a63]">Festivos de Colombia, fechas comerciales y las que agregue el equipo.</p>
      <ul className="grid gap-2">
        {filas.length === 0 ? <li className="rounded-lg border border-dashed border-[#E4E7EC] px-3 py-6 text-sm text-[#98A2B3]">No hay fechas en este mes.</li> : null}
        {filas.map((fila) => editando === fila.id ? (
          <li key={fila.id}><EditorFechaEspecial inicial={fila} onCerrar={() => setEditando(null)} onGuardar={(valor) => { void guardar({ ...fila, ...valor }) }} /></li>
        ) : (
          <li key={fila.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-sm">
            <span className="w-24 text-[#3d4a63]">{fechaVisible(fila.fecha)}</span>
            <button type="button" className="min-w-0 flex-1 text-left font-medium text-[#15122A]" disabled={!puedeEditar} onClick={() => setEditando(fila.id)}>{fila.nombre}</button>
            <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[11px] text-[#3d4a63]">{TIPOS.find((item) => item.id === fila.tipo)?.label}</span>
            <span className="text-xs text-[#98A2B3]">{ESPACIOS.find((item) => item.id === fila.espacio)?.label}{fila.recurrente ? " · cada año" : ""}{fila.nota ? ` · ${fila.nota}` : ""}</span>
            {puedeEditar ? <button type="button" aria-label={`Quitar ${fila.nombre}`} className="text-[#98A2B3]" onClick={() => { void quitar(fila.id) }}><Trash2Icon className="size-3.5" /></button> : null}
          </li>
        ))}
      </ul>
      {puedeEditar && nueva ? <EditorFechaEspecial inicial={{ id: "", fecha: `${mes}-01`, nombre: "", tipo: "PROPIA", espacio: "AMBOS", recurrente: false, nota: "" }} onCerrar={() => setNueva(false)} onGuardar={(valor) => { void guardar({ id: "", ...valor }) }} /> : null}
      {puedeEditar && !nueva ? <button type="button" className="text-sm text-[#1658B0]" onClick={() => setNueva(true)}>+ Agregar fecha</button> : null}
    </div>
  )
}

function EditorFechaEspecial({ inicial, onCerrar, onGuardar }: { inicial: FilaFecha; onCerrar: () => void; onGuardar: (valor: Omit<FilaFecha, "id">) => void }) {
  const [fecha, setFecha] = useState(inicial.fecha)
  const [nombre, setNombre] = useState(inicial.nombre)
  const [tipo, setTipo] = useState<TipoFecha>(inicial.tipo)
  const [espacio, setEspacio] = useState<EspacioFecha>(inicial.espacio)
  const [recurrente, setRecurrente] = useState(inicial.recurrente)
  const [nota, setNota] = useState(inicial.nota)
  function guardar() { onGuardar({ fecha, nombre, tipo, espacio, recurrente, nota }) }
  return (
    <span className="flex flex-wrap items-center gap-1 rounded-lg border border-[#1658B0] bg-white p-2" onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); guardar() } if (event.key === "Escape") onCerrar() }}>
      <CampoFecha aria-label="Fecha" value={fecha} className="h-8 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => setFecha(event.target.value)} />
      <input autoFocus aria-label="Nombre de la fecha" value={nombre} placeholder="Nombre" className="h-8 min-w-40 flex-1 rounded border border-[#1658B0] px-2 text-sm" onChange={(event) => setNombre(event.target.value)} />
      <select aria-label="Tipo" value={tipo} className="h-8 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => setTipo(event.target.value as TipoFecha)}>{TIPOS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
      <select aria-label="Espacio" value={espacio} className="h-8 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => setEspacio(event.target.value as EspacioFecha)}>{ESPACIOS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
      <label className="inline-flex items-center gap-1 text-xs text-[#3d4a63]"><input type="checkbox" aria-label="Cada año" checked={recurrente} onChange={(event) => setRecurrente(event.target.checked)} /> Cada año</label>
      <input aria-label="Nota de la fecha" value={nota} placeholder="Nota" className="h-8 w-36 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => setNota(event.target.value)} />
      <button type="button" aria-label="Guardar fecha" className="inline-flex size-8 items-center justify-center rounded bg-[#1658B0] text-white" onClick={guardar}><CheckIcon className="size-3.5" /></button>
      <button type="button" aria-label="Cancelar fecha" className="inline-flex size-8 items-center justify-center rounded border border-[#E4E7EC]" onClick={onCerrar}><XIcon className="size-3.5" /></button>
    </span>
  )
}
