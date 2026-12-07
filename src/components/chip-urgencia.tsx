"use client"

import { useState } from "react"
import { ArrowRightIcon, Clock3Icon, FlameIcon } from "lucide-react"
import { useCerrarPopover } from "@/components/use-cerrar-popover"
import { CLASE_URGENCIA, ETIQUETA_URGENCIA, URGENCIAS, esUrgencia, type Urgencia } from "@/lib/urgencia"

const ICONO = {
  URGENTE: FlameIcon,
  SIGUIENTE: ArrowRightIcon,
  DESPUES: Clock3Icon,
} as const

export function ChipUrgencia({
  valor,
  puedeEditar,
  onCambiar,
  nombre = "la tarea",
}: {
  valor?: string | null
  puedeEditar: boolean
  onCambiar: (valor: Urgencia | null) => void
  nombre?: string
}) {
  const actual = esUrgencia(valor) ? valor : null
  const [abierto, setAbierto] = useState(false)
  const pop = useCerrarPopover(abierto, () => setAbierto(false))
  if (!actual && !puedeEditar) return null
  const Icono = actual ? ICONO[actual] : null
  const clase = actual ? CLASE_URGENCIA[actual] : "border border-dashed border-[#E4E7EC] bg-white text-[#98A2B3]"
  return (
    <span ref={(nodo) => { pop.caja.current = nodo }} className="relative inline-flex shrink-0">
      <button
        ref={pop.disparador}
        type="button"
        disabled={!puedeEditar}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label={`Urgencia de ${nombre}${actual ? `: ${ETIQUETA_URGENCIA[actual]}` : ""}`}
        className={`inline-flex max-w-full items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium disabled:cursor-default ${clase}`}
        onClick={() => { if (puedeEditar) setAbierto((valorAbierto) => !valorAbierto) }}
      >
        {Icono ? <Icono className="size-3 shrink-0" aria-hidden /> : null}
        {actual ? ETIQUETA_URGENCIA[actual] : "Urgencia"}
      </button>
      {abierto ? (
        <span role="menu" aria-label={`Elegir urgencia de ${nombre}`} className="absolute left-0 z-30 mt-1 grid w-36 rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow" onKeyDown={(event) => { if (event.key === "Escape") setAbierto(false) }}>
          {URGENCIAS.map((opcion) => {
            const Marca = ICONO[opcion]
            return (
              <button type="button" role="menuitem" key={opcion} className="flex items-center gap-2 rounded px-2 py-1 text-left hover:bg-[#F8FAFD]" onClick={() => { setAbierto(false); if (opcion !== actual) onCambiar(opcion) }}>
                <Marca className="size-3" aria-hidden /> {ETIQUETA_URGENCIA[opcion]}
              </button>
            )
          })}
          <button type="button" role="menuitem" className="rounded px-2 py-1 text-left text-[#98A2B3] hover:bg-[#F8FAFD]" onClick={() => { setAbierto(false); if (actual) onCambiar(null) }}>Sin urgencia</button>
        </span>
      ) : null}
    </span>
  )
}
