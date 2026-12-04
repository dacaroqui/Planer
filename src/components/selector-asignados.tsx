"use client"

import { useState } from "react"
import { CheckIcon } from "lucide-react"
import { Avatar } from "@/components/iconos-planer"
import { useCerrarPopover } from "@/components/use-cerrar-popover"

export type PersonaAsignada = { id: string; name: string }

export function ChipsAsignados({ personas }: { personas: PersonaAsignada[] }) {
  if (personas.length === 0) return <Avatar nombre="?" />
  const visibles = personas.slice(0, 3)
  const resto = personas.length - visibles.length
  return (
    <span className="inline-flex items-center">
      {visibles.map((persona, indice) => (
        <span key={persona.id} className={indice ? "-ml-1.5" : ""} title={persona.name}><Avatar nombre={persona.name} /></span>
      ))}
      {resto > 0 ? <span className="ml-1 text-[10px] font-medium text-[#667085]">+{resto}</span> : null}
    </span>
  )
}

export function SelectorAsignados({
  asignados,
  opciones,
  etiqueta,
  onGuardar,
  soloLectura = false,
}: {
  asignados: PersonaAsignada[]
  opciones: PersonaAsignada[]
  etiqueta?: string
  soloLectura?: boolean
  onGuardar: (ids: string[]) => void
}) {
  const [abierto, setAbierto] = useState(false)
  const [busca, setBusca] = useState("")
  const [elegidos, setElegidos] = useState<string[]>(asignados.map((persona) => persona.id))
  const pop = useCerrarPopover(abierto, () => setAbierto(false))
  const nombres = asignados.map((persona) => persona.name).join(", ") || "Sin asignar"
  function guardar() {
    setAbierto(false)
    onGuardar(elegidos)
  }
  return (
    <span ref={(nodo) => { pop.caja.current = nodo }} className="relative inline-flex items-center">
      <button ref={pop.disparador} type="button" disabled={soloLectura} aria-label={etiqueta || `Responsables: ${nombres}`} title={nombres} className="inline-flex items-center gap-1 disabled:cursor-default" onClick={() => { if (soloLectura) return; setElegidos(asignados.map((persona) => persona.id)); setBusca(""); setAbierto((valor) => !valor) }}>
        <ChipsAsignados personas={asignados} />
      </button>
      {abierto ? (
        <span className="absolute left-0 z-30 mt-8 grid w-56 rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow" onKeyDown={(event) => { if (event.key === "Escape") setAbierto(false); if (event.key === "Enter") { event.preventDefault(); guardar() } }}>
          <input autoFocus aria-label="Buscar responsable" value={busca} onChange={(event) => setBusca(event.target.value)} placeholder="Buscar" className="mb-1 h-7 rounded border border-[#E4E7EC] px-2" />
          <span className="grid max-h-52 overflow-auto">
            {opciones.filter((persona) => persona.name.toLowerCase().includes(busca.trim().toLowerCase())).map((persona) => {
              const marcado = elegidos.includes(persona.id)
              return (
                <button type="button" key={persona.id} aria-pressed={marcado} className="flex items-center gap-2 rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => setElegidos((lista) => marcado ? lista.filter((id) => id !== persona.id) : [...lista, persona.id])}>
                  <span className={`inline-flex size-3.5 items-center justify-center rounded border ${marcado ? "border-[#1658B0] bg-[#1658B0] text-white" : "border-[#E4E7EC]"}`}>{marcado ? <CheckIcon className="size-3" /> : null}</span>
                  <Avatar nombre={persona.name} /> {persona.name}
                </button>
              )
            })}
          </span>
          <button type="button" aria-label="Guardar responsables" className="mt-1 inline-flex h-7 items-center justify-center gap-1 rounded bg-[#1658B0] text-white" onClick={guardar}><CheckIcon className="size-3.5" /> Guardar</button>
        </span>
      ) : null}
    </span>
  )
}
