"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import Link from "next/link"
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ClapperboardIcon, ExternalLinkIcon, GalleryHorizontalIcon, ImageIcon, PlayIcon } from "lucide-react"
import { toast } from "sonner"
import { Avatar } from "@/components/iconos-planer"
import { useCerrarPopover } from "@/components/use-cerrar-popover"
import {
  FRENTE_COLOR,
  FRENTE_LABEL,
  FRENTES,
  TIPOS_CONTENIDO,
  atrasada,
  colorAnillo,
  diasHabiles,
  etiquetaDia,
  etiquetaRango,
  hoyBogota,
  MENSAJE_LINK_VIDEO,
  linkVideoValido,
  lunesDe,
  miniaturaVideo,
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
  const [modo, setModo] = useState<"calendario" | "lista">(() => (typeof window !== "undefined" && localStorage.getItem("contenidos-modo") === "lista" ? "lista" : "calendario"))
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
  function elegirModo(siguiente: "calendario" | "lista") {
    setModo(siguiente)
    localStorage.setItem("contenidos-modo", siguiente)
  }
  function marcar(fila: FilaContenido) {
    if (fila.estado !== "HECHA" && !linkVideoValido(fila.linkVideo || "")) { setPidiendo(fila.tareaId); return }
    const siguiente = alternarHecha(fila.estado)
    actualizar(fila.tareaId, { estado: siguiente })
    void guardarCeldaAction({ id: fila.tareaId, status: siguiente }).then((resultado) => { if (!resultado.ok) { toast.error(resultado.error); actualizar(fila.tareaId, { estado: fila.estado }) } })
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
        <span data-testid="modo-vista" className="ml-auto inline-flex rounded-lg border border-[#E4E7EC] bg-white p-0.5">
          <button type="button" aria-pressed={modo === "calendario"} className={`h-8 rounded-md px-3 text-sm ${modo === "calendario" ? "bg-[#1658B0] text-white" : "text-[#3d4a63]"}`} onClick={() => elegirModo("calendario")}>Calendario</button>
          <button type="button" aria-pressed={modo === "lista"} className={`h-8 rounded-md px-3 text-sm ${modo === "lista" ? "bg-[#1658B0] text-white" : "text-[#3d4a63]"}`} onClick={() => elegirModo("lista")}>Lista</button>
        </span>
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
        {tarjetas.length === 0 ? <p className="text-sm text-[#98A2B3]">Nadie tiene piezas en esta semana.</p> : tarjetas.map((item) => {
          const hora = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "America/Bogota" }).format(new Date()))
          const color = colorAnillo(item.hoyHechos, item.hoyMeta, hora)
          return (
            <article key={item.clave} data-testid={`tarjeta-${item.clave}`} className="flex items-center gap-3 rounded-xl border border-[#E4E7EC] bg-white px-3 py-3">
              <Anillo hechos={item.hoyHechos} meta={item.hoyMeta} color={color}><Avatar nombre={item.nombre} /></Anillo>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-[#15122A]">{item.nombre}</span>
                <span className="block text-2xl font-semibold tabular-nums text-[#15122A]">{item.hoyHechos}/{item.hoyMeta} <span className="text-sm font-normal text-[#3d4a63]">hoy</span></span>
                <span className="block text-xs text-[#3d4a63]">semana {item.semanaHechos}/{item.semanaMeta}</span>
                {item.pendiente ? <span className="mt-0.5 inline-block rounded bg-amber-50 px-1 text-[10px] font-medium text-amber-800">invitación pendiente</span> : null}
              </span>
            </article>
          )
        })}
      </div>
      <ResumenSemana filas={visibles} hoy={hoy} />
      {modo === "calendario" ? (
        <div data-testid="calendario-contenidos" className="flex gap-2 overflow-x-auto pb-2 min-[900px]:grid min-[900px]:grid-cols-7 min-[900px]:overflow-visible">
          {Array.from({ length: 7 }, (_, indice) => sumarDias(lunes, indice)).map((dia) => {
            const delDia = visibles.filter((fila) => fila.fechaEntrega === dia)
            const atrasadas = delDia.filter((fila) => atrasada(fila.fechaEntrega, fila.estado, hoy)).length
            return (
              <section key={dia} data-testid={`columna-${dia}`} className={`min-w-[220px] shrink-0 rounded-xl border p-2 min-[900px]:min-w-0 ${dia === hoy ? "border-[#1658B0] bg-[#F4F8FE]" : "border-[#E4E7EC] bg-white"}`}>
                <header className="mb-2 flex items-center justify-between gap-1 text-xs font-medium capitalize">
                  <span>{etiquetaDia(dia).split(" ").slice(0, 2).join(" ")}</span>
                  {dia < hoy && atrasadas > 0 ? <span className="rounded bg-red-50 px-1 text-[10px] font-medium text-red-700">{atrasadas} {atrasadas === 1 ? "atrasado" : "atrasados"}</span> : null}
                </header>
                <div className="grid gap-2">
                  {delDia.map((fila) => <TarjetaPieza key={fila.tareaId} fila={fila} pedir={pidiendo === fila.tareaId} onMarcar={() => marcar(fila)} onGuardado={(url) => { actualizar(fila.tareaId, { linkVideo: url }); setPidiendo(null) }} />)}
                </div>
              </section>
            )
          })}
        </div>
      ) : dias.length === 0 ? <p className="rounded-lg border border-dashed border-[#E4E7EC] px-3 py-6 text-sm text-[#98A2B3]">No hay piezas en esta semana.</p> : dias.map((dia) => {
        const delDia = visibles.filter((fila) => fila.fechaEntrega === dia)
        return (
          <section key={dia}>
            <header className="border-b border-[#E4E7EC] py-1 text-sm font-medium capitalize">{etiquetaDia(dia)}</header>
            {delDia.map((fila) => (
              <article key={fila.tareaId} data-testid={`pieza-${fila.codigo}`} className="flex items-center gap-3 border-b border-[#F0F2F5] px-1 py-2 text-sm">
                <button type="button" aria-label={fila.estado === "HECHA" ? `Volver a pendiente ${fila.codigo}` : `Marcar hecha ${fila.codigo}`} aria-pressed={fila.estado === "HECHA"} className={`inline-flex size-6 shrink-0 items-center justify-center rounded border ${fila.estado === "HECHA" ? "border-[#16A34A] bg-[#16A34A] text-white" : "border-[#E4E7EC] text-transparent"}`} onClick={() => marcar(fila)}><CheckIcon className="size-4" /></button>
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


const FRENTE_TARJETA: Record<string, { borde: string; fondo: string }> = {
  ESCUELA_CIFES: { borde: "#1658B0", fondo: "#E7F0FB" },
  LUVANIA: { borde: "#6D28D9", fondo: "#F3E8FF" },
  YOUTUBE_CIFES: { borde: "#B91C1C", fondo: "#FEF2F2" },
}

function Anillo({ hechos, meta, color, children }: { hechos: number; meta: number; color: string; children: ReactNode }) {
  const radio = 16
  const vuelta = 2 * Math.PI * radio
  const avance = meta > 0 ? Math.min(1, hechos / meta) : 0
  const trazo = color === "verde" ? "#16A34A" : color === "rojo" ? "#DC2626" : color === "ambar" ? "#D97706" : "#E4E7EC"
  const pista = avance <= 0 && (color === "rojo" || color === "ambar") ? trazo : "#E4E7EC"
  return (
    <span className="relative inline-flex size-12 shrink-0 items-center justify-center" data-anillo={color}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-12 -rotate-90" aria-hidden>
        <circle cx="20" cy="20" r={radio} fill="none" stroke={pista} strokeWidth="3" />
        <circle cx="20" cy="20" r={radio} fill="none" stroke={trazo} strokeWidth="3" strokeDasharray={`${vuelta * avance} ${vuelta}`} strokeLinecap="round" />
      </svg>
      {children}
    </span>
  )
}

function ResumenSemana({ filas, hoy }: { filas: FilaContenido[]; hoy: string }) {
  const hechas = filas.filter((fila) => fila.estado === "HECHA").length
  const atrasadas = filas.filter((fila) => atrasada(fila.fechaEntrega, fila.estado, hoy)).length
  const pendientes = Math.max(0, filas.length - hechas - atrasadas)
  const total = Math.max(1, filas.length)
  return (
    <div data-testid="resumen-semana" className="rounded-xl border border-[#E4E7EC] bg-white px-3 py-2">
      <div className="flex h-3 overflow-hidden rounded-full bg-[#F2F4F7]">
        <span className="bg-[#16A34A]" style={{ width: `${(hechas / total) * 100}%` }} />
        <span className="bg-[#D0D5DD]" style={{ width: `${(pendientes / total) * 100}%` }} />
        <span className="bg-[#DC2626]" style={{ width: `${(atrasadas / total) * 100}%` }} />
      </div>
      <p className="mt-1 text-xs text-[#3d4a63]">Hechas {hechas} · Pendientes {pendientes} · Atrasadas {atrasadas}</p>
    </div>
  )
}

function IconoTipoPieza({ tipo }: { tipo: string }) {
  const texto = tipo.toLowerCase()
  if (texto.includes("foto") || texto.includes("imagen")) return <ImageIcon className="size-3.5 text-[#3d4a63]" aria-label="Foto" />
  if (texto.includes("carrusel")) return <GalleryHorizontalIcon className="size-3.5 text-[#3d4a63]" aria-label="Carrusel" />
  return <ClapperboardIcon className="size-3.5 text-[#3d4a63]" aria-label="Video" />
}

function Miniatura({ href, src, codigo }: { href: string; src: string | null; codigo: string }) {
  const [rota, setRota] = useState(!src)
  if (rota) {
    return <a href={href} target="_blank" rel="noreferrer" aria-label={`Abrir link del video de ${codigo}`} className="grid h-16 place-items-center bg-[#F3F4F6] text-[#98A2B3]"><PlayIcon className="size-5" /></a>
  }
  return <a href={href} target="_blank" rel="noreferrer" aria-label={`Abrir link del video de ${codigo}`}><img src={src || ""} alt="" className="h-16 w-full object-cover" onError={() => setRota(true)} /></a>
}

function TarjetaPieza({ fila, pedir, onMarcar, onGuardado }: { fila: FilaContenido; pedir: boolean; onMarcar: () => void; onGuardado: (url: string) => void }) {
  const pintura = FRENTE_TARJETA[fila.frente] || { borde: "#98A2B3", fondo: "#F8FAFD" }
  const mini = miniaturaVideo(fila.linkVideo || "")
  return (
    <article data-testid={`pieza-${fila.codigo}`} className="overflow-hidden rounded-lg border border-[#E4E7EC] text-xs" style={{ borderLeftWidth: 4, borderLeftColor: pintura.borde, background: pintura.fondo }}>
      {mini ? <Miniatura href={mini.href} src={mini.src} codigo={fila.codigo} /> : <span className="mx-2 mt-2 inline-block rounded bg-[#E4E7EC] px-1.5 py-0.5 text-[10px] text-[#667085]">sin evidencia</span>}
      <div className="grid gap-1 p-2">
        <Link href={`/plan/tarea/${fila.tareaId}`} className="line-clamp-2 font-medium leading-snug text-[#15122A]">{fila.titulo}</Link>
        <span className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1"><IconoTipoPieza tipo={fila.tipo} /><Avatar nombre={fila.responsableId || fila.invitacionPendiente ? fila.responsable : "?"} /></span>
          <button type="button" aria-label={fila.estado === "HECHA" ? `Volver a pendiente ${fila.codigo}` : `Marcar hecha ${fila.codigo}`} aria-pressed={fila.estado === "HECHA"} className={`inline-flex size-5 items-center justify-center rounded border ${fila.estado === "HECHA" ? "border-[#16A34A] bg-[#16A34A] text-white" : "border-[#E4E7EC] bg-white text-transparent"}`} onClick={onMarcar}><CheckIcon className="size-3.5" /></button>
        </span>
        {pedir || !fila.linkVideo ? <LinkDelVideo fila={fila} pedir={pedir} onGuardado={onGuardado} /> : null}
      </div>
    </article>
  )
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
