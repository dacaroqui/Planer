"use client"

import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ClapperboardIcon, ClockIcon, ExternalLinkIcon, FlagIcon, GalleryHorizontalIcon, ImageIcon, MoreHorizontalIcon, PlayIcon, PlusIcon, TagIcon, XIcon } from "lucide-react"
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
import { resumenHorario, trabajaEseDia, type DiaHorario } from "@/lib/horario"
import type { MarcaFecha } from "@/lib/fechas-especiales"
import { archivarPiezaAction, crearPiezaContenidoAction, despublicarPiezaAction, moverPiezaAction, programarPublicacionAction, publicarPiezaAction, reasignarPiezaAction, renombrarPiezaAction, restaurarPiezaAction } from "@/server/contenidos-acciones"
import { guardarCeldaAction, guardarLinkVideoAction } from "@/server/plan-actions"
import { EnlaceTarea, useCajon } from "@/components/enlace-tarea"
import { EVENTO_TAREA } from "@/lib/cajon-tarea"

type Responsable = { id: string; name: string; teams: string[]; horario?: DiaHorario[] }

export function ContenidosVista({ filas: iniciales, responsables, actorId, proyectoId = "", puedeAgregar = false, marcas = [] }: { filas: FilaContenido[]; responsables: Responsable[]; actorId: string; proyectoId?: string; puedeAgregar?: boolean; marcas?: MarcaFecha[] }) {
  const router = useRouter()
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
  const [capa, setCapa] = useState<"produccion" | "publicacion">("produccion")
  const puedeFiltrarEvidencia = filas.some((fila) => fila.puedeEditar)
  const hoy = hoyBogota()
  const domingo = sumarDias(lunes, 6)
  useEffect(() => { setFilas(iniciales) }, [iniciales])
  const canales = [...new Set(filas.map((fila) => fila.canal).filter(Boolean))].sort()
  const fechaDe = (fila: FilaContenido) => capa === "publicacion" ? (fila.fechaPublicacionPlan || fila.fechaEntrega) : fila.fechaEntrega
  const visibles = filas.filter((fila) => {
    const fecha = fechaDe(fila)
    if (fecha < lunes || fecha > domingo) return false
    if (frente && fila.frente !== frente) return false
    if (persona && fila.responsableId !== persona && !(fila.asignados ?? []).some((item) => item.id === persona)) return false
    if (tipo && fila.tipo !== tipo) return false
    if (canal && fila.canal !== canal) return false
    if (estado === "hecho" && fila.estado !== "HECHA") return false
    if (estado === "pendiente" && fila.estado === "HECHA") return false
    if (estado === "atrasado" && !atrasada(fecha, fila.estado, hoy)) return false
    if (evidencia === "sin" && fila.linkVideo) return false
    if (evidencia === "con" && !fila.linkVideo) return false
    return true
  })
  const dias = [...new Set(visibles.map((fila) => fechaDe(fila)))].sort()
  const cajon = useCajon()
  useEffect(() => { cajon?.registrar(visibles.map((fila) => fila.tareaId)) }, [cajon, visibles])
  useEffect(() => {
    function oir(event: Event) {
      const cambio = (event as CustomEvent<Record<string, unknown>>).detail
      if (typeof cambio?.id !== "string") return
      setFilas((lista) => lista.map((fila) => fila.tareaId === cambio.id ? {
        ...fila,
        ...(typeof cambio.title === "string" ? { titulo: cambio.title } : {}),
        ...(typeof cambio.status === "string" ? { estado: cambio.status as FilaContenido["estado"] } : {}),
        ...(typeof cambio.responsable === "string" ? { responsable: cambio.responsable } : {}),
      } : fila))
    }
    window.addEventListener(EVENTO_TAREA, oir)
    return () => window.removeEventListener(EVENTO_TAREA, oir)
  }, [])
  const habiles = diasHabiles(lunes, domingo)
  function actualizar(tareaId: string, patch: Partial<FilaContenido>) {
    setFilas((lista) => lista.map((fila) => fila.tareaId === tareaId ? { ...fila, ...patch } : fila))
  }
  function elegirModo(siguiente: "calendario" | "lista") {
    setModo(siguiente)
    localStorage.setItem("contenidos-modo", siguiente)
  }
  useLayoutEffect(() => {
    document.body.dataset.calendario = modo === "calendario" ? "1" : "0"
  }, [modo])
  useLayoutEffect(() => () => { delete document.body.dataset.calendario }, [])
  function marcar(fila: FilaContenido) {
    if (fila.estado !== "HECHA" && !linkVideoValido(fila.linkVideo || "")) { setPidiendo(fila.tareaId); return }
    const siguiente = alternarHecha(fila.estado)
    actualizar(fila.tareaId, { estado: siguiente })
    void guardarCeldaAction({ id: fila.tareaId, status: siguiente }).then((resultado) => { if (!resultado.ok) { toast.error(resultado.error); actualizar(fila.tareaId, { estado: fila.estado }) } })
  }
  const enSemana = filas.filter((fila) => { const fecha = fechaDe(fila); return fecha >= lunes && fecha <= domingo })
  const dePersona = persona ? enSemana.filter((fila) => fila.responsableId === persona || (fila.asignados ?? []).some((item) => item.id === persona)) : enSemana
  const referencia = enSemana.map((fila) => fila.fechaEntrega).sort().at(-1) || lunes
  const mes = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "America/Bogota" }).format(new Date(`${referencia}T12:00:00Z`))
  const tarjetas = tarjetasPersona(dePersona, hoy, habiles)
  const semanaActual = lunes === lunesDe(hoy)
  const [domingoAbierto, setDomingoAbierto] = useState(false)
  const [alta, setAlta] = useState<string | null>(null)
  const [tituloAlta, setTituloAlta] = useState("")
  const [responsableAlta, setResponsableAlta] = useState(actorId)
  useEffect(() => { setDomingoAbierto(false); setAlta(null) }, [lunes])
  const domingoColapsado = visibles.every((fila) => fila.fechaEntrega !== domingo) && !domingoAbierto
  const diasSemana = Array.from({ length: 7 }, (_, indice) => sumarDias(lunes, indice))
  async function guardarAlta(dia: string) {
    const titulo = tituloAlta.trim()
    if (titulo.length < 3) { toast.error("Escriba al menos 3 caracteres."); return }
    const resultado = await crearPiezaContenidoAction({ proyectoId, titulo, fecha: dia, responsableId: responsableAlta || null })
    if (!resultado.ok) { toast.error(resultado.error); return }
    setFilas((lista) => [...lista, resultado.pieza])
    setAlta(null)
    setTituloAlta("")
    router.refresh()
  }
  async function renombrar(fila: FilaContenido, titulo: string) {
    const resultado = await renombrarPiezaAction({ tareaId: fila.tareaId, titulo })
    if (!resultado.ok) { toast.error(resultado.error); return }
    actualizar(fila.tareaId, { titulo: resultado.titulo || titulo })
  }
  async function moverTarjeta(tareaId: string, fecha: string) {
    const previa = filas.find((fila) => fila.tareaId === tareaId)
    if (!previa || fechaDe(previa) === fecha) return
    if (capa === "publicacion") {
      actualizar(tareaId, { fechaPublicacionPlan: fecha })
      const resultado = await programarPublicacionAction({ tareaId, fecha })
      if (!resultado.ok) { toast.error(resultado.error); actualizar(tareaId, { fechaPublicacionPlan: previa.fechaPublicacionPlan || null }) }
      return
    }
    actualizar(tareaId, { fechaEntrega: fecha })
    const resultado = await moverPiezaAction({ tareaId, fecha })
    if (!resultado.ok) { toast.error(resultado.error); actualizar(tareaId, { fechaEntrega: previa.fechaEntrega }) }
  }
  async function publicar(fila: FilaContenido, url: string) {
    if (fila.estado !== "HECHA") return false
    const resultado = await publicarPiezaAction({ tareaId: fila.tareaId, url })
    if (!resultado.ok) { toast.error(resultado.error); return false }
    const previo = { publicadoEn: fila.publicadoEn || null, linkPublicacion: fila.linkPublicacion || "", red: fila.red || "" }
    actualizar(fila.tareaId, { publicadoEn: new Date().toISOString(), linkPublicacion: resultado.url, red: resultado.red })
    toast.success("Pieza publicada.", { duration: 6000, action: { label: "Deshacer", onClick: () => { actualizar(fila.tareaId, previo); void despublicarPiezaAction(fila.tareaId) } } })
    return true
  }
  async function cambiarResponsable(fila: FilaContenido, responsableId: string) {
    const personaElegida = responsables.find((item) => item.id === responsableId)
    const resultado = await reasignarPiezaAction({ tareaId: fila.tareaId, responsableId })
    if (!resultado.ok) { toast.error(resultado.error); return }
    actualizar(fila.tareaId, { responsableId: resultado.responsableId, responsable: resultado.responsable || personaElegida?.name || "Sin asignar" })
  }
  async function eliminar(fila: FilaContenido) {
    setFilas((lista) => lista.filter((item) => item.tareaId !== fila.tareaId))
    const resultado = await archivarPiezaAction(fila.tareaId)
    if (!resultado.ok) { toast.error(resultado.error); setFilas((lista) => [...lista, fila]); return }
    toast.success("Pieza eliminada.", {
      duration: 6000,
      action: { label: "Deshacer", onClick: () => { setFilas((lista) => lista.some((item) => item.tareaId === fila.tareaId) ? lista : [...lista, fila]); void restaurarPiezaAction(fila.tareaId) } },
    })
  }
  return (
    <div data-testid="vista-contenidos" data-actor={actorId} className="space-y-4">
      <header>
        <h1 className="font-heading text-3xl text-[#15122A]">Plan de contenidos · {mes}</h1>
        <Link href="/fechas" className="text-sm text-[#1658B0] hover:underline">Fechas especiales</Link>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" data-testid="semana-anterior" aria-label="Semana anterior" className="inline-flex size-8 items-center justify-center rounded-md border border-[#E4E7EC]" onClick={() => setLunes(sumarDias(lunes, -7))}><ChevronLeftIcon className="size-4" /></button>
        <span className="text-sm font-medium">{etiquetaRango(lunes, domingo)}</span>
        <button type="button" data-testid="semana-siguiente" aria-label="Semana siguiente" className="inline-flex size-8 items-center justify-center rounded-md border border-[#E4E7EC]" onClick={() => setLunes(sumarDias(lunes, 7))}><ChevronRightIcon className="size-4" /></button>
        <button type="button" data-testid="hoy" className="h-8 rounded-md border border-[#E4E7EC] px-2 text-sm text-[#1658B0]" onClick={() => setLunes(lunesDe(hoy))}>Hoy</button>
        <span data-testid="capa-vista" className="inline-flex rounded-lg border border-[#E4E7EC] bg-white p-0.5">
          <button type="button" aria-pressed={capa === "produccion"} className={`h-8 rounded-md px-3 text-sm ${capa === "produccion" ? "bg-[#1658B0] text-white" : "text-[#3d4a63]"}`} onClick={() => setCapa("produccion")}>Producción</button>
          <button type="button" aria-pressed={capa === "publicacion"} className={`h-8 rounded-md px-3 text-sm ${capa === "publicacion" ? "bg-[#1658B0] text-white" : "text-[#3d4a63]"}`} onClick={() => setCapa("publicacion")}>Publicación</button>
        </span>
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
      <div data-testid="tarjetas-persona" className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        {tarjetas.length === 0 ? <p className="text-sm text-[#98A2B3]">Nadie tiene piezas en esta semana.</p> : tarjetas.map((item) => {
          const hora = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "America/Bogota" }).format(new Date()))
          const hechos = semanaActual ? item.hoyHechos : item.semanaHechos
          const meta = semanaActual ? item.hoyMeta : item.semanaMeta
          const color = colorAnillo(hechos, meta, semanaActual ? hora : domingo < hoy ? 18 : 9)
          const agenda = responsables.find((personaItem) => personaItem.id === item.clave)?.horario || []
          const resumen = agenda.length ? resumenHorario(agenda) : ""
          return (
            <article key={item.clave} data-testid={`tarjeta-${item.clave}`} className="flex items-center gap-3 rounded-xl border border-[#E4E7EC] bg-white px-3 py-3">
              <Anillo hechos={hechos} meta={meta} color={color}><Avatar nombre={item.nombre} /></Anillo>
              <span className="min-w-0">
                <span className="flex items-center gap-1 truncate text-sm font-medium text-[#15122A]">
                  <span className="truncate">{item.nombre}</span>
                  {resumen ? <span title={resumen} aria-label={`Horario de ${item.nombre}`} className="inline-flex text-[#667085]"><ClockIcon className="size-3.5" /></span> : null}
                </span>
                {semanaActual ? (
                  <>
                    <span className="block text-2xl font-semibold tabular-nums text-[#15122A]">{item.hoyHechos}/{item.hoyMeta} <span className="text-sm font-normal text-[#3d4a63]">hoy</span></span>
                    <span className="block text-xs text-[#3d4a63]">semana {item.semanaHechos}/{item.semanaMeta}</span>
                  </>
                ) : <span className="block text-2xl font-semibold tabular-nums text-[#15122A]"><span className="text-sm font-normal text-[#3d4a63]">semana </span>{item.semanaHechos}/{item.semanaMeta}</span>}
                <span className="block text-xs text-[#3d4a63]">hechas {item.semanaHechos} · publicadas {item.publicadas}</span>
                {item.pendiente ? <span className="mt-0.5 inline-block rounded bg-amber-50 px-1 text-[10px] font-medium text-amber-800">invitación pendiente</span> : null}
              </span>
            </article>
          )
        })}
      </div>
      <ResumenSemana filas={dePersona} hoy={hoy} />
      {modo === "calendario" ? (
        <div data-testid="calendario-contenidos" data-domingo={domingoColapsado ? "colapsado" : "abierto"} className={`flex gap-2 overflow-x-auto pb-2 min-[900px]:grid min-[900px]:overflow-visible ${domingoColapsado ? "min-[900px]:grid-cols-[repeat(6,minmax(0,1fr))_4.75rem]" : "min-[900px]:grid-cols-7"}`}>
          {Array.from({ length: 7 }, (_, indice) => sumarDias(lunes, indice)).map((dia, indice) => {
            const delDia = visibles.filter((fila) => fechaDe(fila) === dia)
            const atrasadas = delDia.filter((fila) => atrasada(fila.fechaEntrega, fila.estado, hoy)).length
            const colapsada = indice === 6 && domingoColapsado
            const agenda = responsables.find((item) => item.id === persona)?.horario || []
            const noTrabaja = agenda.length > 0 && !trabajaEseDia(agenda, dia)
            const marcasDia = marcas.filter((marca) => marca.fecha === dia)
            const festivo = marcasDia.some((marca) => marca.tipo === "FESTIVO")
            const nombresMarca = marcasDia.map((marca) => marca.nombre).join(" · ")
            const fondo = dia === hoy ? "border-[#1658B0] bg-[#F4F8FE]" : festivo ? "border-[#E7E1D6] bg-[#F6F3EE]" : noTrabaja ? "border-[#E4E7EC] bg-[#F6F4F0]" : "border-[#E4E7EC] bg-white"
            return (
              <section key={dia} data-testid={`columna-${dia}`} data-colapsada={colapsada ? "1" : "0"} data-no-laboral={noTrabaja ? "1" : "0"} data-festivo={festivo ? "1" : "0"} className={`group/dia ${colapsada ? "w-16 min-w-16" : "min-w-[220px] min-[900px]:min-w-0"} shrink-0 rounded-xl border p-2 ${fondo}`} onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move" }} onDrop={(event) => { event.preventDefault(); const id = event.dataTransfer.getData("text/plain"); if (id) void moverTarjeta(id, dia) }}>
                {colapsada ? (
                  <button type="button" aria-label="Expandir domingo" className="flex h-full min-h-24 w-full flex-col items-center justify-center gap-2 text-[11px] font-medium text-[#3d4a63]" onClick={() => setDomingoAbierto(true)}>
                    <span className="[writing-mode:vertical-rl]">Domingo</span>
                  </button>
                ) : (
                  <>
                    <header className="mb-2 flex items-center justify-between gap-1 text-xs font-medium capitalize">
                      <span className="inline-flex items-center gap-1">
                        {etiquetaDia(dia).split(" ").slice(0, 2).join(" ")}
                        {nombresMarca ? <span title={nombresMarca} data-testid={`marca-${dia}`} className="inline-flex text-[#8A7355]">{festivo ? <FlagIcon className="size-3" /> : <TagIcon className="size-3" />}</span> : null}
                      </span>
                      {noTrabaja ? <span className="text-[10px] text-[#98A2B3]">no trabaja</span> : null}
                      {puedeAgregar && proyectoId ? <button type="button" data-testid={`agregar-${dia}`} aria-label={`Agregar pieza el ${dia}`} className="inline-flex size-5 items-center justify-center rounded text-[#1658B0] opacity-0 group-hover/dia:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-100" onClick={() => { setAlta(dia); setTituloAlta(""); setResponsableAlta(persona || actorId) }}><PlusIcon className="size-3.5" /></button> : null}
                      {indice === 6 && delDia.length === 0 ? <button type="button" aria-label="Contraer domingo" className="text-[10px] text-[#98A2B3]" onClick={() => setDomingoAbierto(false)}>Contraer</button> : null}
                      {dia < hoy && atrasadas > 0 ? <span className="rounded bg-red-50 px-1 text-[10px] font-medium text-red-700">{atrasadas} {atrasadas === 1 ? "atrasado" : "atrasados"}</span> : null}
                    </header>
                    <div className="grid gap-2">
                      {alta === dia ? (
                        <span className="grid gap-1 rounded-lg border border-[#1658B0] bg-white p-2" onKeyDown={(event) => { if (event.key === "Escape") setAlta(null) }}>
                          <input autoFocus aria-label={`Nueva pieza el ${dia}`} value={tituloAlta} placeholder="Título y Enter" className="h-7 rounded border border-[#1658B0] px-1 text-xs" onChange={(event) => setTituloAlta(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void guardarAlta(dia) } }} />
                          <select aria-label="Responsable de la pieza nueva" value={responsableAlta} className="h-7 rounded border border-[#E4E7EC] px-1 text-xs" onChange={(event) => setResponsableAlta(event.target.value)}>
                            {responsables.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                          </select>
                          <button type="button" aria-label="Guardar pieza" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void guardarAlta(dia) }}><CheckIcon className="size-3.5" /></button>
                        </span>
                      ) : null}
                      {delDia.map((fila) => <TarjetaPieza key={fila.tareaId} fila={fila} capa={capa} pedir={pidiendo === fila.tareaId} alinear={indice >= 4 ? "derecha" : "izquierda"} dias={diasSemana} responsables={responsables} onMarcar={() => marcar(fila)} onCerrar={() => setPidiendo(null)} onGuardado={(url) => { actualizar(fila.tareaId, { linkVideo: url }); setPidiendo(null) }} onRenombrar={(titulo) => { void renombrar(fila, titulo) }} onMover={(fecha) => { void moverTarjeta(fila.tareaId, fecha) }} onResponsable={(id) => { void cambiarResponsable(fila, id) }} onEliminar={() => { void eliminar(fila) }} onPublicar={(url) => publicar(fila, url)} />)}
                    </div>
                  </>
                )}
              </section>
            )
          })}
        </div>
      ) : dias.length === 0 ? <p className="rounded-lg border border-dashed border-[#E4E7EC] px-3 py-6 text-sm text-[#98A2B3]">No hay piezas en esta semana.</p> : dias.map((dia) => {
        const delDia = visibles.filter((fila) => fechaDe(fila) === dia)
        return (
          <section key={dia}>
            <header className="border-b border-[#E4E7EC] py-1 text-sm font-medium capitalize">{etiquetaDia(dia)}</header>
            {delDia.map((fila) => (
              <article key={fila.tareaId} data-testid={`pieza-${fila.codigo}`} className="flex items-center gap-3 border-b border-[#F0F2F5] px-1 py-2 text-sm">
                <button type="button" aria-label={fila.estado === "HECHA" ? `Volver a pendiente ${fila.codigo}` : `Marcar hecha ${fila.codigo}`} aria-pressed={fila.estado === "HECHA"} className={`inline-flex size-6 shrink-0 items-center justify-center rounded border ${fila.estado === "HECHA" ? "border-[#16A34A] bg-[#16A34A] text-white" : "border-[#E4E7EC] text-transparent"}`} onClick={() => marcar(fila)}><CheckIcon className="size-4" /></button>
                <EnlaceTarea id={fila.tareaId} className={`min-w-0 flex-1 truncate ${fila.estado === "HECHA" ? "text-[#98A2B3] line-through" : "text-[#15122A]"}`}>{fila.titulo}</EnlaceTarea>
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

function tarjetasPersona(filas: FilaContenido[], hoy: string, habiles: number) {
  const mapa = new Map<string, { clave: string; nombre: string; hoyHechos: number; hoyMeta: number; semanaHechos: number; semanaMeta: number; publicadas: number; pendiente: boolean }>()
  for (const fila of filas) {
    const personas = fila.asignados?.length ? fila.asignados : [{ id: fila.responsableId || fila.responsablePendienteEmail || fila.responsable, name: fila.responsable }]
    for (const persona of personas) {
    const clave = persona.id
    const actual = mapa.get(clave) || { clave, nombre: persona.name, hoyHechos: 0, hoyMeta: fila.videosPorDia || 3, semanaHechos: 0, semanaMeta: (fila.videosPorDia || 3) * habiles, publicadas: 0, pendiente: Boolean(fila.invitacionPendiente) }
    if (fila.tipo === "Video" && fila.estado === "HECHA") {
      actual.semanaHechos += 1
      if (fila.fechaEntrega === hoy) actual.hoyHechos += 1
    }
    if (fila.publicadoEn) actual.publicadas += 1
    actual.hoyMeta = fila.videosPorDia || actual.hoyMeta
    actual.semanaMeta = (fila.videosPorDia || 3) * habiles
    actual.pendiente = actual.pendiente || Boolean(fila.invitacionPendiente)
    mapa.set(clave, actual)
    }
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
      <p className="mt-1 text-xs text-[#3d4a63]">Hechas {hechas} · Publicadas {filas.filter((fila) => fila.publicadoEn).length} · Pendientes {pendientes} · Atrasadas {atrasadas}</p>
    </div>
  )
}

function IconoTipoPieza({ tipo }: { tipo: string }) {
  const texto = tipo.toLowerCase()
  if (texto.includes("foto") || texto.includes("imagen")) return <ImageIcon className="size-3.5 text-[#3d4a63]" aria-label="Foto" />
  if (texto.includes("carrusel")) return <GalleryHorizontalIcon className="size-3.5 text-[#3d4a63]" aria-label="Carrusel" />
  return <ClapperboardIcon className="size-3.5 text-[#3d4a63]" aria-label="Video" />
}

function IconoDrive() {
  return (
    <svg viewBox="0 0 24 22" className="size-6" aria-hidden>
      <path fill="#0066DA" d="M8.1 1.5 1.2 13.4l3.4 5.9 6.9-11.9z" />
      <path fill="#00AC47" d="M15.9 1.5H8.1l6.9 11.9h7.8z" />
      <path fill="#FFBA00" d="M8.1 13.4 4.6 19.3h14.8l3.5-5.9z" />
    </svg>
  )
}

function Miniatura({ href, src, origen, codigo }: { href: string; src: string | null; origen: "youtube" | "drive" | "otro"; codigo: string }) {
  const [rota, setRota] = useState(!src)
  if (origen === "drive" && rota) {
    return (
      <a href={href} target="_blank" rel="noreferrer" aria-label={`Abrir link del video de ${codigo}`} className="grid h-full place-items-center gap-1 bg-[#F8FAFD] text-[#3d4a63]">
        <IconoDrive />
        <span className="text-[11px] font-medium">Ver en Drive</span>
      </a>
    )
  }
  if (rota) {
    return <a href={href} target="_blank" rel="noreferrer" aria-label={`Abrir link del video de ${codigo}`} className="grid h-full place-items-center bg-[#F3F4F6] text-[#98A2B3]"><PlayIcon className="size-6" /></a>
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={`Abrir link del video de ${codigo}`} className="relative block h-full">
      <Image src={src || ""} alt="" fill sizes="220px" unoptimized className="object-cover" onError={() => setRota(true)} />
    </a>
  )
}

function PublicarPieza({ fila, onPublicar }: { fila: FilaContenido; onPublicar: (url: string) => Promise<boolean> }) {
  const [abierto, setAbierto] = useState(false)
  const [url, setUrl] = useState(fila.linkPublicacion || "")
  const [aviso, setAviso] = useState("")
  const fecha = fila.fechaPublicacionPlan || fila.fechaEntrega
  const estado = fila.publicadoEn ? "publicada" : fecha < hoyBogota() ? "atrasada" : "programada"
  return (
    <span className="relative">
      {fila.publicadoEn && fila.linkPublicacion ? (
        <a href={fila.linkPublicacion} target="_blank" rel="noreferrer" aria-label={`Abrir publicación de ${fila.codigo}`} title="Publicada" className="rounded bg-white px-1 text-[10px] font-medium text-[#1658B0]">{fila.red || "enlace"}</a>
      ) : (
        <button type="button" aria-label={`Publicar ${fila.codigo}`} title={estado === "atrasada" ? "Sin publicar" : "Programada"} className={`inline-flex items-center gap-1 text-[10px] font-medium ${estado === "atrasada" ? "text-amber-700" : "text-[#667085]"}`} onClick={() => { setAviso(fila.estado === "HECHA" ? "" : "La pieza aún no está hecha."); setAbierto((valor) => !valor) }}>
          <span className={`size-1.5 rounded-full ${estado === "atrasada" ? "bg-amber-600" : "bg-[#98A2B3]"}`} />
          Publicar
        </button>
      )}
      {abierto ? (
        <span className="absolute right-0 bottom-full z-40 mb-1 grid w-56 gap-1 rounded-lg border border-[#1658B0] bg-white p-2 shadow-lg">
          {aviso ? <span className="text-[11px] text-amber-700">{aviso}</span> : <span className="text-[11px] text-[#3d4a63]">Pega el enlace de la publicación.</span>}
          <input autoFocus aria-label={`Link de publicación de ${fila.codigo}`} value={url} placeholder="https://" className="h-7 rounded border border-[#1658B0] px-1" onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") setAbierto(false); if (event.key === "Enter") { event.preventDefault(); if (fila.estado !== "HECHA") { setAviso("La pieza aún no está hecha."); return } void onPublicar(url).then((ok) => { if (ok) setAbierto(false) }) } }} />
        </span>
      ) : null}
    </span>
  )
}

function TarjetaPieza({ fila, capa, pedir, alinear, dias, responsables, onMarcar, onGuardado, onCerrar, onRenombrar, onMover, onResponsable, onEliminar, onPublicar }: { fila: FilaContenido; capa: "produccion" | "publicacion"; pedir: boolean; alinear: "izquierda" | "derecha"; dias: string[]; responsables: Responsable[]; onMarcar: () => void; onGuardado: (url: string) => void; onCerrar: () => void; onRenombrar: (titulo: string) => void; onMover: (fecha: string) => void; onResponsable: (id: string) => void; onEliminar: () => void; onPublicar: (url: string) => Promise<boolean> }) {
  const pintura = FRENTE_TARJETA[fila.frente] || { borde: "#98A2B3", fondo: "#F8FAFD" }
  const mini = miniaturaVideo(fila.linkVideo || "")
  const [abierto, setAbierto] = useState(false)
  const [editando, setEditando] = useState(false)
  const [titulo, setTitulo] = useState(fila.titulo)
  const [menu, setMenu] = useState(false)
  const [gente, setGente] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  useEffect(() => { if (pedir) setAbierto(true) }, [pedir])
  function cerrar() { setAbierto(false); onCerrar() }
  const gestionar = Boolean(fila.puedeGestionar)
  return (
    <article data-testid={`pieza-${fila.codigo}`} draggable={gestionar} onDragStart={(event) => { event.dataTransfer.setData("text/plain", fila.tareaId); event.dataTransfer.effectAllowed = "move" }} className="relative rounded-lg border border-[#E4E7EC] text-xs" style={{ borderLeftWidth: 4, borderLeftColor: pintura.borde, background: pintura.fondo }}>
      <div className="relative aspect-video w-full">
        <div className="absolute inset-0 overflow-hidden">
        {mini ? <Miniatura href={mini.href} src={mini.src} origen={mini.origen} codigo={fila.codigo} /> : (
          <button type="button" className="grid h-full w-full place-items-center gap-1 border border-dashed border-[#D0D5DD] bg-[#F8FAFD] text-[#98A2B3]" onClick={() => { if (fila.puedeEditar) setAbierto(true) }}>
            <PlayIcon className="size-5" />
            <span>sin evidencia</span>
          </button>
        )}
        </div>
      </div>
      <div className="grid gap-1 p-2">
        {gestionar && editando ? (
          <span className="flex items-center gap-1">
            <input autoFocus aria-label={`Renombrar ${fila.codigo}`} value={titulo} className="h-7 min-w-0 flex-1 rounded border border-[#1658B0] px-1" onChange={(event) => setTitulo(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); setEditando(false); onRenombrar(titulo) } if (event.key === "Escape") { setTitulo(fila.titulo); setEditando(false) } }} />
            <button type="button" aria-label={`Guardar nombre de ${fila.codigo}`} className="inline-flex size-6 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { setEditando(false); onRenombrar(titulo) }}><CheckIcon className="size-3" /></button>
          </span>
        ) : gestionar ? (
          <button type="button" title={fila.titulo} className="line-clamp-2 min-h-8 text-left font-medium leading-snug text-[#15122A]" onClick={() => { setTitulo(fila.titulo); setEditando(true) }}>{fila.titulo}</button>
        ) : (
          <EnlaceTarea id={fila.tareaId} title={fila.titulo} className="line-clamp-2 min-h-8 font-medium leading-snug text-[#15122A]">{fila.titulo}</EnlaceTarea>
        )}
        <span className="relative flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1">
            <IconoTipoPieza tipo={fila.tipo} />
            <button type="button" aria-label={`Responsable ${fila.responsable}`} className="rounded-full" disabled={!gestionar} onClick={() => setGente((valor) => !valor)}><Avatar nombre={fila.responsableId || fila.invitacionPendiente ? fila.responsable : "?"} /></button>
          </span>
          <span className="inline-flex items-center gap-1">
            {gestionar ? <button type="button" aria-label={`Acciones de ${fila.codigo}`} aria-expanded={menu} className="inline-flex size-5 items-center justify-center rounded text-[#667085]" onClick={() => { setMenu((valor) => !valor); setConfirmar(false) }}><MoreHorizontalIcon className="size-3.5" /></button> : null}
            <button type="button" aria-label={fila.estado === "HECHA" ? `Volver a pendiente ${fila.codigo}` : `Marcar hecha ${fila.codigo}`} aria-pressed={fila.estado === "HECHA"} className={`inline-flex size-5 items-center justify-center rounded border ${fila.estado === "HECHA" ? "border-[#16A34A] bg-[#16A34A] text-white" : "border-[#E4E7EC] bg-white text-transparent"}`} onClick={onMarcar}><CheckIcon className="size-3.5" /></button>
            {capa === "publicacion" ? <PublicarPieza fila={fila} onPublicar={onPublicar} /> : null}
          </span>
          {gente ? (
            <span className="absolute bottom-full left-0 z-30 mb-1 grid max-h-40 w-40 overflow-auto rounded-md border border-[#E4E7EC] bg-white p-1 shadow">
              {responsables.map((item) => <button type="button" key={item.id} className="truncate rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { setGente(false); onResponsable(item.id) }}>{item.name}</button>)}
            </span>
          ) : null}
          {menu ? (
            <span role="menu" className="absolute right-0 bottom-full z-30 mb-1 grid w-44 rounded-md border border-[#E4E7EC] bg-white p-1 shadow">
              <span className="px-2 pt-1 text-[10px] text-[#98A2B3]">Mover a…</span>
              {dias.map((dia) => <button type="button" role="menuitem" key={dia} className="rounded px-2 py-1 text-left capitalize hover:bg-[#E7F0FB]" onClick={() => { setMenu(false); onMover(dia) }}>{etiquetaDia(dia)}</button>)}
              <EnlaceTarea id={fila.tareaId} className="rounded px-2 py-1 text-[#1658B0] hover:bg-[#E7F0FB]">Abrir</EnlaceTarea>
              {confirmar ? (
                <span className="flex items-center gap-1 px-2 py-1">¿Eliminar?
                  <button type="button" aria-label="Confirmar eliminar" className="inline-flex size-6 items-center justify-center rounded bg-red-700 text-white" onClick={() => { setMenu(false); onEliminar() }}><CheckIcon className="size-3" /></button>
                  <button type="button" aria-label="Cancelar eliminar" className="inline-flex size-6 items-center justify-center rounded border border-[#E4E7EC]" onClick={() => setConfirmar(false)}><XIcon className="size-3" /></button>
                </span>
              ) : <button type="button" role="menuitem" className="rounded px-2 py-1 text-left text-red-700 hover:bg-red-50" onClick={() => setConfirmar(true)}>Eliminar</button>}
            </span>
          ) : null}
        </span>
      </div>
      {abierto ? <PopoverLink fila={fila} alinear={alinear} onGuardado={(url) => { onGuardado(url); setAbierto(false) }} onCerrar={cerrar} /> : null}
    </article>
  )
}

function PopoverLink({ fila, alinear, onGuardado, onCerrar }: { fila: FilaContenido; alinear: "izquierda" | "derecha"; onGuardado: (url: string) => void; onCerrar: () => void }) {
  const [texto, setTexto] = useState(fila.linkVideo || "")
  const pop = useCerrarPopover(true, onCerrar)
  async function guardar() {
    const url = linkVideoValido(texto)
    if (!url) return
    const resultado = await guardarLinkVideoAction({ tareaId: fila.tareaId, url })
    if (!resultado.ok) { toast.error(resultado.error); return }
    onGuardado(resultado.url || url)
  }
  return (
    <span ref={(nodo) => { pop.caja.current = nodo }} data-testid={`popover-link-${fila.codigo}`} className={`absolute top-full z-40 mt-1 flex min-w-[320px] w-max flex-col gap-1 rounded-lg border border-[#1658B0] bg-white p-2 shadow-lg ${alinear === "derecha" ? "right-0" : "left-0"}`}>
      <span className="whitespace-nowrap text-[11px] text-amber-700">{MENSAJE_LINK_VIDEO}</span>
      <span className="flex items-center gap-1">
        <input autoFocus aria-label={`Link del video de ${fila.codigo}`} value={texto} placeholder="https://" className="h-8 min-w-0 flex-1 rounded border border-[#1658B0] px-2 text-xs" onChange={(event) => setTexto(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void guardar() } if (event.key === "Escape") onCerrar() }} />
        <button type="button" aria-label={`Guardar link de ${fila.codigo}`} className="inline-flex size-8 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void guardar() }}><CheckIcon className="size-3.5" /></button>
      </span>
    </span>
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
