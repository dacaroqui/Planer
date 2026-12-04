"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { guardarRuteoAction } from "@/server/ruteo-actions"

export function EditorRuteo({
  empresas,
  personas,
  inicial,
}: {
  empresas: { id: string; name: string }[]
  personas: { id: string; name: string; email: string }[]
  inicial: { empresaId: string; userIds: string[] }[]
}) {
  const escuela = empresas.find((item) => item.name === "Escuela")?.id ?? empresas[0]?.id ?? ""
  const [empresaId, setEmpresaId] = useState(escuela)
  const [porEmpresa, setPorEmpresa] = useState<Record<string, string[]>>(() => Object.fromEntries(inicial.map((item) => [item.empresaId, item.userIds])))
  const [personaId, setPersonaId] = useState("")
  const [pending, start] = useTransition()
  const ids = porEmpresa[empresaId] ?? []
  const nombre = (id: string) => personas.find((persona) => persona.id === id)?.name ?? "Persona"

  function guardarLista(lista: string[]) {
    setPorEmpresa((prev) => ({ ...prev, [empresaId]: lista }))
  }

  return (
    <form className="grid max-w-xl gap-4 rounded-xl border border-[#E4E7EC] bg-white p-4" onSubmit={(event) => {
      event.preventDefault()
      start(async () => {
        const resultado = await guardarRuteoAction({ empresaId, userIds: ids })
        if (!resultado.ok) toast.error(resultado.error)
        else toast.success("Ruteo guardado.")
      })
    }}>
      <label className="grid gap-1 text-sm">
        Empresa
        <select aria-label="Empresa del ruteo" value={empresaId} onChange={(event) => setEmpresaId(event.target.value)} className="h-10 rounded-lg border border-[#E4E7EC] bg-white px-2">
          {empresas.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <p className="text-sm text-[#3d4a63]">El primero de la lista queda como responsable principal. Si la lista queda vacía, la solicitud sigue el flujo del líder del equipo.</p>
      <ol className="grid gap-1">
        {ids.map((id, indice) => (
          <li key={id} className="flex items-center gap-2 text-sm">
            <span className="w-5 text-[#98A2B3]">{indice + 1}</span>
            <span className="min-w-0 flex-1 truncate">{nombre(id)}</span>
            <button type="button" aria-label={`Subir ${nombre(id)}`} className="rounded border border-[#E4E7EC] px-2 py-1" onClick={() => { if (indice === 0) return; const copia = [...ids]; const [item] = copia.splice(indice, 1); copia.splice(indice - 1, 0, item); guardarLista(copia) }}>Subir</button>
            <button type="button" aria-label={`Bajar ${nombre(id)}`} className="rounded border border-[#E4E7EC] px-2 py-1" onClick={() => { if (indice === ids.length - 1) return; const copia = [...ids]; const [item] = copia.splice(indice, 1); copia.splice(indice + 1, 0, item); guardarLista(copia) }}>Bajar</button>
            <button type="button" aria-label={`Quitar ${nombre(id)}`} className="rounded border border-[#E4E7EC] px-2 py-1" onClick={() => guardarLista(ids.filter((item) => item !== id))}>Quitar</button>
          </li>
        ))}
        {ids.length === 0 ? <li className="text-sm text-[#98A2B3]">Nadie configurado.</li> : null}
      </ol>
      <span className="flex flex-wrap items-center gap-2">
        <select aria-label="Agregar persona" value={personaId} onChange={(event) => setPersonaId(event.target.value)} className="h-10 min-w-48 flex-1 rounded-lg border border-[#E4E7EC] bg-white px-2 text-sm">
          <option value="">Agregar persona</option>
          {personas.filter((persona) => !ids.includes(persona.id)).map((persona) => <option key={persona.id} value={persona.id}>{persona.name}</option>)}
        </select>
        <button type="button" className="h-10 rounded-lg border border-[#E4E7EC] px-3 text-sm" onClick={() => { if (!personaId || ids.includes(personaId)) return; guardarLista([...ids, personaId]); setPersonaId("") }}>Agregar</button>
      </span>
      <button type="submit" disabled={pending} className="h-10 rounded-lg bg-[#1658B0] px-4 text-sm font-medium text-white disabled:opacity-60">{pending ? "Guardando…" : "Guardar ruteo"}</button>
    </form>
  )
}
