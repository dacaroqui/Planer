"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ExternalLinkIcon } from "lucide-react"
import { toast } from "sonner"
import { Avatar } from "@/components/iconos-planer"
import { useCerrarPopover } from "@/components/use-cerrar-popover"
import {
  FRENTE_COLOR,
  FRENTE_LABEL,
  FRENTES,
  TIPOS_CONTENIDO,
  atrasada,
  diasHabiles,
  etiquetaDia,
  etiquetaRango,
  hoyBogota,
  MENSAJE_LINK_VIDEO,
  linkVideoValido,
  lunesDe,
  sumarDias,
  type FilaContenido,
  type FrenteContenido,
} from "@/lib/contenidos"
import { alternarHecha } from "@/lib/plan-trabajo"
import { guardarCeldaAction, guardarLinkVideoAction } from "@/server/plan-actions"

type Responsable = { id: string; name: string; teams: string[] }

export function ContenidosVista({ filas: iniciales, responsables, actorId }: { filas: FilaContenido[]; responsables: Responsable[]; actorId: string }) {
  const [filas, setFilas] = useState(iniciales)
  const [lunes, setLunes] = useState(() => semanaInicial(iniciales))
  const [frente, setFrente] = useState("")
  const [persona, setPersona] = useState("")
  const [estado, setEstado] = useState("")
  const [canal, setCanal] = useState("")
  const [tipo, setTipo] = useState("")
  const [evidencia, setEvidencia] = useState("")
  const [pidiendo, setPidiendo] = useState<string | null>(null)
  const puedeFiltrarEvidencia = filas.some((fila) => fila.puedeEditar)
  const hoy = hoyBogota()
  const domingo = sumarDias(lunes, 6)
  useEffect(() => { setFilas(iniciales) }, [iniciales])
  const canales = [...new Set(filas.map((fila) => fila.canal).filter(Boolean))].sort()
  const visibles = filas.filter((fila) => {
    if (fila.fechaEntrega < lunes || fila.fechaEntrega > domingo) return false
    if (frente && fila.frente !== frente) return false
    if (persona && fila.responsableId !== persona) return false
    if (tipo && fila.tipo !== tipo) return false
    if (canal && fila.canal !== canal) return false
    if (estado === "hecho" && fila.estado !== "HECHA") return false
    if (estado === "pendiente" && fila.estado === "HECHA") return false
    if (estado === "atrasado" && !atrasada(fila.fechaEntrega, fila.estado, hoy)) return false
    if (evidencia === "sin" && fila.linkVideo) return false
    if (evidencia === "con" && !fila.linkVideo) return false
    return true
  })
  const dias = [...new Set(visibles.map((fila) => fila.fechaEntrega))].sort()
  const habiles = diasHabiles(lunes, domingo)
  function actualizar(tareaId: string, patch: Partial<FilaContenido>) {
    setFilas((lista) => lista.map((fila) => fila.tareaId === tareaId ? { ...fila, ...patch } : fila))
  }
  const enSemana = deLaSemana(filas, lunes, domingo)
  const referencia = enSemana.map((fila) => fila.fechaEntrega).sort().at(-1) || lunes
  const mes = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "America/Bogota" }).format(new Date(`${referencia}T12:00:00Z`))
  const tarjetas = tarjetasPersona(enSemana, hoy, habiles)
  return (
    <div data-testid="vista-contenidos" data-actor={actorId} className="space-y-4">
      <header>
        <h1 className="font-heading text-3xl text-[#15122A]">Plan de contenidos · {mes}</h1>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" data-testid="semana-anterior" aria-label="Semana anterior" className="inline-flex size-8 items-center justify-center rounded-md border border-[#E4E7EC]" onClick={() => setLunes(sumarDias(lunes, -7))}><ChevronLeftIcon className="size-4" /></button>
        <span className="text-sm font-medium">{etiquetaRango(lunes, domingo)}</span>
        <button type="button" data-testid="semana-siguiente" aria-label="Semana siguiente" className="inline-flex size-8 items-center justify-center rounded-md border border-[#E4E7EC]" onClick={() => setLunes(sumarDias(lunes, 7))}><ChevronRightIcon className="size-4" /></button>
        <button type="button" data-testid="hoy" className="h-8 rounded-md border border-[#E4E7EC] px-2 text-sm text-[#1658B0]" onClick={() => setLunes(lunesDe(hoy))}>Hoy</button>
      </div>
      <div className="flex flex-wrap gap-1">
        <Chip prueba="filtro-frente" etiqueta="Frente" valor={frente ? FRENTE_LABEL[frente as FrenteContenido] : ""} onLimpiar={() => setFrente("")} opciones={FRENTES.map((item) => ({ id: item, label: FRENTE_LABEL[item] }))} onElegir={setFrente} />
        <Chip prueba="filtro-responsable" etiqueta="Responsable" valor={responsables.find((item) => item.id === persona)?.name || ""} onLimpiar={() => setPersona("")} opciones={responsables.map((item) => ({ id: item.id, label: item.name }))} onElegir={setPersona} />
        <Chip prueba="filtro-estado" etiqueta="Estado" valor={estado === "hecho" ? "Hecho" : estado === "pendiente" ? "Pendiente" : estado === "atrasado" ? "Atrasado" : ""} onLimpiar={() => setEstado("")} opciones={[{ id: "pendiente", label: "Pendiente" }, { id: "hecho", label: "Hecho" }, { id: "atrasado", label: "Atrasado" }]} onElegir={setEstado} />
        <Chip prueba="filtro-canal" etiqueta="Canal" valor={canal} onLimpiar={() => setCanal("")} opciones={canales.map((item) => ({ id: item, label: item }))} onElegir={setCanal} />
        <Chip prueba="filtro-tipo" etiqueta="Tipo" valor={tipo} onLimpiar={() => setTipo("")} opciones={TIPOS_CONTENIDO.map((item) => ({ id: item, label: item }))} onElegir={setTipo} />
        {puedeFiltrarEvidencia ? <Chip prueba="filtro-evidencia" etiqueta="Evidencia" valor={evidencia === "sin" ? "Sin evidencia" : evidencia === "con" ? "Con evidencia" : ""} onLimpiar={() => setEvidencia("")} opciones={[{ id: "sin", label: "Sin evidencia" }, { id: "con", label: "Con evidencia" }]} onElegir={setEvidencia} /> : null}
      </div>
      <div data-testid="tarjetas-persona" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {tarjetas.length === 0 ? <p className="text-sm text-[#98A2B3]">Nadie tiene piezas en esta semana.</p> : tarjetas.map((item) => (
          <article key={item.clave} data-testid={`tarjeta-${item.clave}`} className="flex items-center gap-3 rounded-xl border border-[#E4E7EC] bg-white px-3 py-2">
            <Avatar nombre={item.nombre} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-[#15122A]">{item.nombre}</span>
              <span className="block text-xs text-[#3d4a63]">Hoy {item.hoyHechos}/{item.hoyMeta} videos · Semana {item.semanaHechos}/{item.semanaMeta}</span>
              {item.pendiente ? <span className="mt-0.5 inline-block rounded bg-amber-50 px-1 text-[10px] font-medium text-amber-800">invitación pendiente</span> : null}
            </span>
          </article>
        ))}
      </div>
      {dias.length === 0 ? <p className="rounded-lg border border-dashed border-[#E4E7EC] px-3 py-6 text-sm text-[#98A2B3]">No hay piezas en esta semana.</p> : dias.map((dia) => {
        const delDia = visibles.filter((fila) => fila.fechaEntrega === dia)
        return (
          <section key={dia}>
            <header className="border-b border-[#E4E7EC] py-1 text-sm font-medium capitalize">{etiquetaDia(dia)}</header>
            {delDia.map((fila) => (
              <article key={fila.tareaId} data-testid={`pieza-${fila.codigo}`} className="flex items-center gap-3 border-b border-[#F0F2F5] px-1 py-2 text-sm">
                <button type="button" aria-label={fila.estado === "HECHA" ? `Volver a pendiente ${fila.codigo}` : `Marcar hecha ${fila.codigo}`} aria-pressed={fila.estado === "HECHA"} className={`inline-flex size-6 shrink-0 items-center justify-center rounded border ${fila.estado === "HECHA" ? "border-[#16A34A] bg-[#16A34A] text-white" : "border-[#E4E7EC] text-transparent"}`} onClick={() => {
                  if (fila.estado !== "HECHA" && !linkVideoValido(fila.linkVideo || "")) { setPidiendo(fila.tareaId); return }
                  const siguiente = alternarHecha(fila.estado)
                  actualizar(fila.tareaId, { estado: siguiente })
                  void guardarCeldaAction({ id: fila.tareaId, status: siguiente }).then((resultado) => { if (!resultado.ok) { toast.error(resultado.error); actualizar(fila.tareaId, { estado: fila.estado }) } })
                }}><CheckIcon className="size-4" /></button>
                <Link href={`/plan/tarea/${fila.tareaId}`} className={`min-w-0 flex-1 truncate ${fila.estado === "HECHA" ? "text-[#98A2B3] line-through" : "text-[#15122A]"}`}>{fila.titulo}</Link>
                <LinkDelVideo fila={fila} pedir={pidiendo === fila.tareaId} onGuardado={(url) => { actualizar(fila.tareaId, { linkVideo: url }); setPidiendo(null) }} />
                <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${FRENTE_COLOR[fila.frente as FrenteContenido] || "bg-[#F3F4F6]"}`}>{FRENTE_LABEL[fila.frente as FrenteContenido] || fila.frente}</span>
                <span className="shrink-0 rounded-full bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] text-[#3d4a63]">{fila.tipo}</span>
                <span className="flex shrink-0 items-center gap-1 text-xs text-[#3d4a63]">
                  <Avatar nombre={fila.responsableId || fila.invitacionPendiente ? fila.responsable : "?"} />
                  {fila.responsable}
                  {fila.invitacionPendiente ? <span className="rounded bg-amber-50 px-1 text-[10px] font-medium text-amber-800">invitación pendiente</span> : null}
                </span>
              </article>
            ))}
          </section>
        )
      })}
    </div>
  )
}

function semanaInicial(filas: FilaContenido[]) {
  const hoy = lunesDe(hoyBogota())
  const fin = sumarDias(hoy, 6)
  if (filas.length === 0 || filas.some((fila) => fila.fechaEntrega >= hoy && fila.fechaEntrega <= fin)) return hoy
  const primera = [...filas].map((fila) => fila.fechaEntrega).sort()[0]
  return lunesDe(primera || hoy)
}

function deLaSemana(filas: FilaContenido[], desde: string, hasta: string) {
  return filas.filter((fila) => fila.fechaEntrega >= desde && fila.fechaEntrega <= hasta)
}

function tarjetasPersona(filas: FilaContenido[], hoy: string, habiles: number) {
  const mapa = new Map<string, { clave: string; nombre: string; hoyHechos: number; hoyMeta: number; semanaHechos: number; semanaMeta: number; pendiente: boolean }>()
  for (const fila of filas) {
    const clave = fila.responsableId || fila.responsablePendienteEmail || fila.responsable
    const actual = mapa.get(clave) || { clave, nombre: fila.responsable, hoyHechos: 0, hoyMeta: fila.videosPorDia || 3, semanaHechos: 0, semanaMeta: (fila.videosPorDia || 3) * habiles, pendiente: Boolean(fila.invitacionPendiente) }
    if (fila.tipo === "Video" && fila.estado === "HECHA") {
      actual.semanaHechos += 1
      if (fila.fechaEntrega === hoy) actual.hoyHechos += 1
    }
    actual.hoyMeta = fila.videosPorDia || actual.hoyMeta
    actual.semanaMeta = (fila.videosPorDia || 3) * habiles
    actual.pendiente = actual.pendiente || Boolean(fila.invitacionPendiente)
    mapa.set(clave, actual)
  }
  return [...mapa.values()]
}


function LinkDelVideo({ fila, pedir, onGuardado }: { fila: FilaContenido; pedir: boolean; onGuardado: (url: string) => void }) {
  const [editando, setEditando] = useState(pedir)
  const [texto, setTexto] = useState(fila.linkVideo || "")
  const [aviso, setAviso] = useState(pedir ? MENSAJE_LINK_VIDEO : "")
  useEffect(() => {
    if (!pedir) return
    setEditando(true)
    setAviso(MENSAJE_LINK_VIDEO)
  }, [pedir])
  async function guardar() {
    const url = linkVideoValido(texto)
    if (!url) { setAviso(MENSAJE_LINK_VIDEO); return }
    const resultado = await guardarLinkVideoAction({ tareaId: fila.tareaId, url })
    if (!resultado.ok) { toast.error(resultado.error); return }
    onGuardado(resultado.url || url)
    setEditando(false)
    setAviso("")
  }
  if (!editando && fila.linkVideo) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1">
        <a href={fila.linkVideo} target="_blank" rel="noreferrer" aria-label={`Abrir link del video de ${fila.codigo}`} className="text-[#1658B0]"><ExternalLinkIcon className="size-3.5" /></a>
        {fila.puedeEditar ? <button type="button" className="text-[11px] text-[#98A2B3]" onClick={() => { setTexto(fila.linkVideo || ""); setEditando(true) }}>Editar</button> : null}
      </span>
    )
  }
  if (!fila.puedeEditar && !fila.linkVideo) return null
  if (!editando) return <button type="button" className="shrink-0 text-[11px] text-[#1658B0]" onClick={() => setEditando(true)}>Link del video</button>
  return (
    <span className="flex min-w-48 flex-col gap-0.5">
      <span className="flex items-center gap-1">
        <input autoFocus aria-label={`Link del video de ${fila.codigo}`} value={texto} placeholder="https://" className="h-7 min-w-36 flex-1 rounded border border-[#1658B0] px-1 text-xs" onChange={(event) => { setTexto(event.target.value); setAviso("") }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void guardar() } if (event.key === "Escape") { setEditando(false); setAviso(""); setTexto(fila.linkVideo || "") } }} />
        <button type="button" aria-label={`Guardar link de ${fila.codigo}`} className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void guardar() }}><CheckIcon className="size-3.5" /></button>
      </span>
      {aviso ? <span className="text-[11px] text-amber-700">{aviso}</span> : null}
    </span>
  )
}

function Chip({ prueba, etiqueta, valor, opciones, onElegir, onLimpiar }: { prueba: string; etiqueta: string; valor: string; opciones: { id: string; label: string }[]; onElegir: (id: string) => void; onLimpiar: () => void }) {
  const [abierto, setAbierto] = useState(false)
  const pop = useCerrarPopover(abierto, () => setAbierto(false))
  const lista = useMemo(() => opciones, [opciones])
  return (
    <span ref={(nodo) => { pop.caja.current = nodo }} className="relative">
      <button ref={pop.disparador} type="button" data-testid={prueba} className={`h-7 rounded-full border px-2 text-xs ${valor ? "border-[#1658B0] bg-[#E7F0FB] text-[#1658B0]" : "border-[#E4E7EC] text-[#3d4a63]"}`} onClick={() => setAbierto((item) => !item)}>{etiqueta}{valor ? `: ${valor}` : ""}</button>
      {valor ? <button type="button" aria-label={`Quitar ${etiqueta}`} className="ml-1 text-xs text-[#98A2B3]" onClick={onLimpiar}>×</button> : null}
      {abierto ? (
        <span className="absolute left-0 z-30 mt-1 grid max-h-48 w-44 overflow-auto rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow">
          {lista.map((opcion) => <button type="button" key={opcion.id} className="truncate rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { onElegir(opcion.id); setAbierto(false) }}>{opcion.label}</button>)}
        </span>
      ) : null}
    </span>
  )
}
