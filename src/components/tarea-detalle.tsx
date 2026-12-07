"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeftIcon, CheckIcon, ExternalLinkIcon, FileIcon, PaperclipIcon, SettingsIcon, TargetIcon, Trash2Icon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { Avatar } from "@/components/iconos-planer"
import { IconoEnlace } from "@/components/icono-enlace"
import { EditorFecha } from "@/components/plan-compacto"
import { useCerrarPopover } from "@/components/use-cerrar-popover"
import { dominioEnlace, urlPublica, type EnlaceVista, type ObservacionVista } from "@/lib/contenidos"
import { CLASE_FECHA, colorFechaActividad } from "@/lib/entregables"
import { claseEvidencia, type CabecerasEml } from "@/lib/evidencias"
import { ATRIBUTO_ACCEPT, MENSAJE_SIN_ONEDRIVE, claseAdjunto, motivoAdjunto } from "@/lib/adjuntos-permitidos"
import { subirAdjuntoConProgreso } from "@/lib/enviar-adjunto"
import { renderMarkdown } from "@/lib/markdown"
import { formatBytes, formatDateTime } from "@/lib/format"
import { ESTADO_TAREA_LABEL, ESTADO_TAREA_PUNTO, ESTADOS_TAREA, type EstadoTareaPlan } from "@/lib/plan-trabajo"
import { textoHistorial } from "@/lib/tarea-historial"
import { tiempoRelativo } from "@/lib/planer-ui"
import { EVENTO_TAREA, hrefVolver, leerOrigen } from "@/lib/cajon-tarea"
import { SeccionSegura } from "@/components/seccion-segura"
import { SelectorAsignados } from "@/components/selector-asignados"
import { ChipUrgencia } from "@/components/chip-urgencia"
import { etiquetaUrgencia, type Urgencia } from "@/lib/urgencia"
import { ChipEquipo } from "@/components/chip-equipo"
import { crearEnlaceAction, crearObservacionAction, eliminarEnlaceAction, eliminarObservacionAction, guardarCeldaAction } from "@/server/plan-actions"

export type EvidenciaVista = {
  id: string
  nombre: string
  mime: string
  size: number
  subidoPorId: string
  subidoPor: string
  createdAt: string
  webUrl?: string | null
  driveItemId?: string | null
  puedeBorrar?: boolean
  eml: CabecerasEml | null
}

export type TareaVista = {
  id: string
  titulo: string
  proyectoId: string
  proyecto: string
  equipo?: string | null
  verSinEquipo?: boolean
  entregableId: string | null
  entregable: string | null
  estado: EstadoTareaPlan
  responsableId: string | null
  responsable: string
  inicio: string | null
  fin: string | null
  criterio: string
  horasEstimadas?: number | null
  horasReales?: number | null
  puedeEditar: boolean
  puedeComentar?: boolean
  puedeCrear?: boolean
  puedeMarcar?: boolean
  urgencia?: string | null
  creadaEl: string
  creadaPor: string | null
  observaciones: ObservacionVista[]
  enlaces: EnlaceVista[]
  evidencias: EvidenciaVista[]
  adjuntos?: "onedrive" | "no configurado"
  puedeModerarAdjuntos?: boolean
  linkVideo?: string
  kpiNombre?: string
  kpiMeta?: number | null
  kpiUnidad?: string
  kpiActual?: number | null
  kpiOperacion?: string
  kpiOperacionMeta?: number | null
  kpiOperacionUnidad?: string
  kpiOperacionActual?: number | null
  almacen?: "local" | "supabase" | "no configurado"
  historial: { id: string; campo: string; valorAnterior: string; valorNuevo: string; usuario: string; createdAt: string }[]
  responsables: { id: string; name: string }[]
  asignados?: { id: string; name: string }[]
}

export function TareaDetalle({ tarea, actorId, actorNombre = "", presentacion = "pagina" }: { tarea: TareaVista; actorId: string; actorNombre?: string; presentacion?: "pagina" | "cajon" }) {
  const router = useRouter()
  const [volver, setVolver] = useState(`/proyectos/${tarea.proyectoId}`)
  const [titulo, setTitulo] = useState(tarea.titulo)
  const [editandoTitulo, setEditandoTitulo] = useState(false)
  const [borradorTitulo, setBorradorTitulo] = useState(tarea.titulo)
  const [estado, setEstado] = useState(tarea.estado)
  const [urgencia, setUrgencia] = useState(tarea.urgencia ?? null)
  const [historial, setHistorial] = useState(tarea.historial)
  const firmaHistorial = tarea.historial.map((evento) => `${evento.id}:${evento.campo}:${evento.valorNuevo}`).join("|")
  useEffect(() => {
    setHistorial((local) => {
      const pendientes = local.filter((evento) => evento.id.startsWith("urgencia-") && !tarea.historial.some((servidor) => servidor.campo === "urgencia" && servidor.valorAnterior === evento.valorAnterior && servidor.valorNuevo === evento.valorNuevo))
      return pendientes.length ? [...tarea.historial, ...pendientes] : tarea.historial
    })
  }, [firmaHistorial, tarea.historial])
  const [estadoAbierto, setEstadoAbierto] = useState(false)
  const [responsableId, setResponsableId] = useState(tarea.responsableId)
  const [responsable, setResponsable] = useState(tarea.responsable)
  const [inicio, setInicio] = useState(tarea.inicio)
  const [fin, setFin] = useState(tarea.fin)
  const [fecha, setFecha] = useState<null | "inicio" | "fin">(null)
  const [borradorFecha, setBorradorFecha] = useState("")
  const [criterio, setCriterio] = useState(tarea.criterio)
  const [editandoCriterio, setEditandoCriterio] = useState(false)
  const [borradorCriterio, setBorradorCriterio] = useState(tarea.criterio)
  const [notas, setNotas] = useState(tarea.observaciones)
  const [textoNota, setTextoNota] = useState("")
  const [revisado, setRevisado] = useState(false)
  const [enlaces, setEnlaces] = useState(tarea.enlaces)
  const [url, setUrl] = useState("")
  const [tituloEnlace, setTituloEnlace] = useState("")
  const [evidencias, setEvidencias] = useState(tarea.evidencias)
  const [errorArchivo, setErrorArchivo] = useState("")
  const [soltando, setSoltando] = useState(false)
  const [progreso, setProgreso] = useState<number | null>(null)
  const [nombreProgreso, setNombreProgreso] = useState("")
  const [confirmar, setConfirmar] = useState<string | null>(null)
  const entradaArchivo = useRef<HTMLInputElement>(null)
  const estadoPop = useCerrarPopover(estadoAbierto, () => setEstadoAbierto(false))
  const propia = tarea.puedeEditar
  const configurado = tarea.adjuntos ? tarea.adjuntos === "onedrive" : tarea.almacen !== "no configurado"
  const marca = tarea.puedeMarcar ?? tarea.puedeEditar
  const comenta = tarea.puedeComentar ?? tarea.puedeEditar
  const [horasEstimadas, setHorasEstimadas] = useState(tarea.horasEstimadas == null ? "" : String(tarea.horasEstimadas))
  const [horasReales, setHorasReales] = useState(tarea.horasReales == null ? "" : String(tarea.horasReales))
  useEffect(() => {
    const ancla = window.location.hash.replace("#", "")
    if (ancla) document.getElementById(ancla)?.scrollIntoView({ block: "start" })
    if (presentacion === "pagina") {
      const origen = leerOrigen()
      if (origen?.href) setVolver(hrefVolver(tarea.proyectoId, origen))
    }
  }, [presentacion, tarea.proyectoId])

  useEffect(() => {
    if (!configurado || !propia) return
    function alPegar(event: ClipboardEvent) {
      const destino = event.target
      if (destino instanceof HTMLInputElement || destino instanceof HTMLTextAreaElement || (destino instanceof HTMLElement && destino.isContentEditable)) return
      const archivos = Array.from(event.clipboardData?.files ?? []).filter((archivo) => archivo.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/i.test(archivo.name))
      if (archivos.length === 0) return
      event.preventDefault()
      void subir(archivos)
    }
    window.addEventListener("paste", alPegar)
    return () => window.removeEventListener("paste", alPegar)
  })

  async function guardar(patch: Parameters<typeof guardarCeldaAction>[0], aviso?: Record<string, unknown>) {
    const resultado = await guardarCeldaAction(patch)
    if (!resultado.ok) { toast.error(resultado.error); return false }
    window.dispatchEvent(new CustomEvent(EVENTO_TAREA, { detail: { ...patch, ...aviso } }))
    router.refresh()
    return true
  }

  async function subir(lista: FileList | File[]) {
    setErrorArchivo("")
    for (const archivo of Array.from(lista)) {
      const motivo = motivoAdjunto(archivo.name, archivo.size, archivo.type)
      if (motivo) { setErrorArchivo(motivo); continue }
      setNombreProgreso(archivo.name)
      setProgreso(0)
      try {
        const evidencia = await subirAdjuntoConProgreso({
          url: `/api/plan/tareas/${tarea.id}/evidencias`,
          archivo,
          nombre: archivo.name,
          mime: archivo.type,
          onProgreso: setProgreso,
        })
        setEvidencias((actual) => [...actual, evidencia])
      } catch (error) {
        setErrorArchivo(error instanceof Error ? error.message : "No se pudo subir el archivo.")
      } finally {
        setProgreso(null)
        setNombreProgreso("")
      }
    }
  }

  function puedeQuitar(item: EvidenciaVista) {
    if (item.puedeBorrar != null) return item.puedeBorrar
    if (item.subidoPorId === actorId) return true
    if (tarea.puedeModerarAdjuntos != null) return tarea.puedeModerarAdjuntos
    return Boolean(tarea.puedeEditar)
  }

  async function quitar(idAdjunto: string) {
    const respuesta = await fetch(`/api/plan/tareas/${tarea.id}/evidencias?id=${encodeURIComponent(idAdjunto)}`, { method: "DELETE" })
    const json = await respuesta.json().catch(() => ({})) as { error?: string }
    if (!respuesta.ok) { toast.error(json.error || "No se pudo eliminar el archivo."); return }
    setEvidencias((lista) => lista.filter((item) => item.id !== idAdjunto))
    setConfirmar(null)
  }

  return (
    <article data-testid="pagina-tarea" className="mx-auto grid max-w-3xl gap-6">
      {presentacion === "pagina" ? <div className="flex flex-wrap items-center gap-3 text-sm">
        <Link href={volver} className="inline-flex items-center gap-1 font-medium text-[#1658B0]"><ArrowLeftIcon className="size-4" /> Volver</Link>
        <nav aria-label="Ruta" className="text-[#3d4a63]">
          <Link href={`/proyectos/${tarea.proyectoId}`} className="hover:underline">{tarea.proyecto}</Link>
          <ChipEquipo team={tarea.equipo} admin={tarea.verSinEquipo} />
          <span className="px-1 text-[#98A2B3]">›</span>
          <span>{tarea.entregable || "Sin entregable"}</span>
          <span className="px-1 text-[#98A2B3]">›</span>
          <span className="text-[#15122A]">{titulo}</span>
        </nav>
      </div> : null}
      <header className="grid gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4">
        {editandoTitulo ? (
          <span className="flex items-center gap-1">
            <input autoFocus aria-label="Título de la tarea" value={borradorTitulo} onChange={(event) => setBorradorTitulo(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); const valor = borradorTitulo.trim(); if (valor.length < 3) { toast.error("Escriba al menos 3 caracteres."); return } void guardar({ id: tarea.id, title: valor }).then((ok) => { if (ok) { setTitulo(valor); setEditandoTitulo(false) } }) } if (event.key === "Escape") { setBorradorTitulo(titulo); setEditandoTitulo(false) } }} className="h-10 min-w-0 flex-1 rounded border border-[#1658B0] px-2 font-heading text-2xl" />
            <button type="button" aria-label="Guardar título" className="inline-flex size-8 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { const valor = borradorTitulo.trim(); if (valor.length < 3) { toast.error("Escriba al menos 3 caracteres."); return } void guardar({ id: tarea.id, title: valor }).then((ok) => { if (ok) { setTitulo(valor); setEditandoTitulo(false) } }) }}><CheckIcon className="size-4" /></button>
            <button type="button" aria-label="Cancelar título" className="inline-flex size-8 items-center justify-center rounded border border-[#E4E7EC]" onClick={() => { setBorradorTitulo(titulo); setEditandoTitulo(false) }}><XIcon className="size-4" /></button>
          </span>
        ) : (
          <button type="button" disabled={!propia} className="text-left font-heading text-3xl text-[#15122A] disabled:cursor-default" onClick={() => { if (!propia) return; setBorradorTitulo(titulo); setEditandoTitulo(true) }}>{titulo}</button>
        )}
        <p className="text-sm text-[#3d4a63]">Creada el {formatDateTime(new Date(tarea.creadaEl))}{tarea.creadaPor ? ` por ${tarea.creadaPor}` : ""}</p>
        <div className="flex flex-wrap items-center gap-3">
          <span ref={(nodo) => { estadoPop.caja.current = nodo }} className="relative">
            <button ref={estadoPop.disparador} type="button" disabled={!marca} aria-label="Estado" className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium disabled:cursor-default ${estado === "HECHA" ? "bg-emerald-50 text-[#16A34A]" : estado === "EN_CURSO" ? "bg-[#E7F0FB] text-[#1658B0]" : "bg-[#F3F4F6] text-[#3d4a63]"}`} onClick={() => marca && setEstadoAbierto((valor) => !valor)}>
              <span className={`size-2 rounded-full ${ESTADO_TAREA_PUNTO[estado]}`} /> {ESTADO_TAREA_LABEL[estado]}
            </button>
            {estadoAbierto ? (
              <span role="menu" className="absolute left-0 z-30 mt-1 grid w-36 rounded-md border border-[#E4E7EC] bg-white p-1 text-xs shadow">
                {ESTADOS_TAREA.map((opcion) => (
                  <button type="button" role="menuitem" key={opcion} className="flex items-center gap-2 rounded px-2 py-1 text-left hover:bg-[#E7F0FB]" onClick={() => { setEstadoAbierto(false); if (opcion === estado) return; void guardar({ id: tarea.id, status: opcion }).then((ok) => { if (ok) setEstado(opcion) }) }}>
                    <span className={`size-2 rounded-full ${ESTADO_TAREA_PUNTO[opcion]}`} /> {ESTADO_TAREA_LABEL[opcion]}
                  </button>
                ))}
              </span>
            ) : null}
          </span>
          <ChipUrgencia valor={urgencia} puedeEditar={propia} nombre={titulo} onCambiar={(valor: Urgencia | null) => {
            const anterior = etiquetaUrgencia(urgencia)
            const nuevo = etiquetaUrgencia(valor)
            void guardar({ id: tarea.id, urgencia: valor }).then((ok) => {
              if (!ok) return
              setUrgencia(valor)
              if (anterior === nuevo) return
              setHistorial((lista) => [...lista, { id: `urgencia-${Date.now()}`, campo: "urgencia", valorAnterior: anterior, valorNuevo: nuevo, usuario: actorNombre || "Tú", createdAt: new Date().toISOString() }])
            })
          }} />
          <SelectorAsignados
            soloLectura={!propia}
            etiqueta={`Responsables de ${titulo}`}
            asignados={tarea.asignados?.length ? tarea.asignados : responsableId ? [{ id: responsableId, name: responsable }] : []}
            opciones={tarea.responsables}
            onGuardar={(ids) => {
              const personas = ids.map((id) => tarea.responsables.find((persona) => persona.id === id)).filter((persona): persona is { id: string; name: string } => Boolean(persona))
              void guardar({ id: tarea.id, assigneeIds: ids }, { responsable: personas.map((persona) => persona.name).join(", ") || "Sin asignar", asignados: personas }).then((ok) => {
                if (ok) { setResponsableId(personas[0]?.id ?? null); setResponsable(personas.map((persona) => persona.name).join(", ") || "Sin asignar") }
              })
            }}
          />
          <EditorFecha campo="inicio" soloLectura={!propia} etiqueta="Inicio" abierta={fecha === "inicio"} valor={inicio} color={CLASE_FECHA[colorFechaActividad(inicio, false)]} borrador={borradorFecha} onBorrador={setBorradorFecha} onAbrir={() => { if (!propia) return; setBorradorFecha(inicio ?? ""); setFecha("inicio") }} onCerrar={() => setFecha(null)} onGuardar={(valor) => { setFecha(null); void guardar({ id: tarea.id, fechaInicio: valor }).then((ok) => { if (ok) setInicio(valor) }) }} />
          <EditorFecha campo="fin" soloLectura={!propia} etiqueta="Fin" abierta={fecha === "fin"} valor={fin} color={CLASE_FECHA[colorFechaActividad(fin, true)]} borrador={borradorFecha} onBorrador={setBorradorFecha} onAbrir={() => { if (!propia) return; setBorradorFecha(fin ?? ""); setFecha("fin") }} onCerrar={() => setFecha(null)} onGuardar={(valor) => { setFecha(null); void guardar({ id: tarea.id, fechaFin: valor }).then((ok) => { if (ok) setFin(valor) }) }} />
        </div>
      </header>

      <SeccionSegura nombre="los KPIs">
      <section id="kpis" className="scroll-mt-24 rounded-xl border border-[#E4E7EC] bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold text-[#15122A]">KPIs</h2>
        <div className="grid gap-2">
          <KpiTarea editable={propia} etiqueta="KPI de éxito" nombre={tarea.kpiNombre || ""} actual={tarea.kpiActual ?? null} meta={tarea.kpiMeta ?? null} unidad={tarea.kpiUnidad || ""} discreto={false} onGuardar={(valor) => guardar({ id: tarea.id, kpiNombre: valor.nombre, kpiMeta: valor.meta, kpiUnidad: valor.unidad, kpiActual: valor.actual })} />
          <KpiTarea editable={propia} etiqueta="KPI de operación" nombre={tarea.kpiOperacion || ""} actual={tarea.kpiOperacionActual ?? null} meta={tarea.kpiOperacionMeta ?? null} unidad={tarea.kpiOperacionUnidad || ""} discreto onGuardar={(valor) => guardar({ id: tarea.id, kpiOperacion: valor.nombre, kpiOperacionMeta: valor.meta, kpiOperacionUnidad: valor.unidad, kpiOperacionActual: valor.actual })} />
          <span className="mt-2 flex flex-wrap gap-3 text-sm">
            <label className="grid gap-1 text-xs text-[#3d4a63]">Horas estimadas
              <input aria-label="Horas estimadas" disabled={!propia} value={horasEstimadas} onChange={(event) => setHorasEstimadas(event.target.value)} onBlur={() => { if (propia) void guardar({ id: tarea.id, horasEstimadas: horasEstimadas.trim() }) }} className="h-8 w-24 rounded border border-[#E4E7EC] px-2 text-sm disabled:bg-[#F8FAFD]" />
            </label>
            <label className="grid gap-1 text-xs text-[#3d4a63]">Horas reales
              <input aria-label="Horas reales" disabled={!propia} value={horasReales} onChange={(event) => setHorasReales(event.target.value)} onBlur={() => { if (propia) void guardar({ id: tarea.id, horasReales: horasReales.trim() }) }} className="h-8 w-24 rounded border border-[#E4E7EC] px-2 text-sm disabled:bg-[#F8FAFD]" />
            </label>
          </span>
        </div>
      </section>
      </SeccionSegura>

      <SeccionSegura nombre="el criterio">
      <section id="criterio" className="scroll-mt-24 rounded-xl border border-[#E4E7EC] bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold text-[#15122A]">Criterio de aceptación</h2>
        {editandoCriterio ? (
          <span className="grid gap-1">
            <textarea autoFocus data-testid="editor-criterio" aria-label="Criterio de aceptación" value={borradorCriterio} rows={4} className="rounded border border-[#1658B0] px-2 py-1 text-sm" onChange={(event) => setBorradorCriterio(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void guardar({ id: tarea.id, criterioAceptacion: borradorCriterio.trim() }).then((ok) => { if (ok) { setCriterio(borradorCriterio.trim()); setEditandoCriterio(false) } }) } if (event.key === "Escape") { setBorradorCriterio(criterio); setEditandoCriterio(false) } }} />
            <span className="flex gap-1">
              <button type="button" aria-label="Guardar criterio" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void guardar({ id: tarea.id, criterioAceptacion: borradorCriterio.trim() }).then((ok) => { if (ok) { setCriterio(borradorCriterio.trim()); setEditandoCriterio(false) } }) }}><CheckIcon className="size-3.5" /></button>
              <button type="button" aria-label="Cancelar criterio" className="inline-flex size-7 items-center justify-center rounded border border-[#E4E7EC]" onClick={() => { setBorradorCriterio(criterio); setEditandoCriterio(false) }}><XIcon className="size-3.5" /></button>
            </span>
          </span>
        ) : (
          <button type="button" disabled={!propia} className="text-left text-sm disabled:cursor-default" onClick={() => { if (!propia) return; setBorradorCriterio(criterio); setEditandoCriterio(true) }}>{criterio.trim() || "Sin criterio. Pulse para escribir."}</button>
        )}
      </section>
      </SeccionSegura>

      <SeccionSegura nombre="las observaciones">
      <section id="observaciones" className="scroll-mt-24 rounded-xl border border-[#E4E7EC] bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold text-[#15122A]">Observaciones</h2>
        <ol className="grid gap-2">
          {notas.map((nota) => (
            <li key={nota.id} className="flex items-start gap-2 text-sm">
              <Avatar nombre={nota.autor} />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{nota.autor}</span>
                <span className="ml-2 text-[11px] text-[#98A2B3]">{tiempoRelativo(new Date(nota.createdAt))}</span>
                <span className="block whitespace-pre-wrap">{nota.cuerpo}</span>
              </span>
              {comenta && nota.autorId === actorId ? <button type="button" aria-label="Eliminar observación" className="text-[#98A2B3]" onClick={() => { void eliminarObservacionAction(nota.id).then((resultado) => { if (!resultado.ok) toast.error(resultado.error); else setNotas((lista) => lista.filter((item) => item.id !== nota.id)) }) }}><Trash2Icon className="size-3.5" /></button> : null}
            </li>
          ))}
        </ol>
        {comenta ? (
          <span className="mt-2 flex flex-wrap items-center gap-1">
            <input data-testid="nueva-observacion" aria-label="Nueva observación" value={textoNota} placeholder="Escriba y pulse Enter" className="h-8 min-w-40 flex-1 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => { setTextoNota(event.target.value); setRevisado(false) }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void guardarNota() } if (event.key === "Escape") setTextoNota("") }} />
            <button type="button" aria-label="Guardar observación" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void guardarNota() }}><CheckIcon className="size-3.5" /></button>
          </span>
        ) : null}
        {revisado ? <label className="mt-1 flex items-center gap-1 text-[11px] text-amber-700"><input type="checkbox" checked={revisado} onChange={(event) => setRevisado(event.target.checked)} />Sin datos personales</label> : null}
      </section>
      </SeccionSegura>

      <SeccionSegura nombre="los enlaces">
      <section id="enlaces" className="scroll-mt-24 rounded-xl border border-[#E4E7EC] bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold text-[#15122A]">Enlaces</h2>
        <ListaEnlaces enlaces={enlaces} puedeEditar={comenta} onQuitar={(idEnlace) => setEnlaces((lista) => lista.filter((item) => item.id !== idEnlace))} />
        {comenta ? (
          <span className="mt-2 flex flex-wrap items-center gap-1">
            <input aria-label="URL del enlace" value={url} placeholder="https://" className="h-8 min-w-36 flex-1 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void guardarEnlace() } if (event.key === "Escape") { setUrl(""); setTituloEnlace("") } }} />
            <input aria-label="Título del enlace" value={tituloEnlace} placeholder="Título" className="h-8 w-28 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => setTituloEnlace(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void guardarEnlace() } }} />
            <button type="button" aria-label="Guardar enlace" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void guardarEnlace() }}><CheckIcon className="size-3.5" /></button>
          </span>
        ) : null}
      </section>
      </SeccionSegura>

      <SeccionSegura nombre="las evidencias">
      <section id="evidencias" className="scroll-mt-24 rounded-xl border border-[#E4E7EC] bg-white p-4">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#15122A]"><PaperclipIcon className="size-4" /> Evidencias</h2>
        {!configurado ? (
          <p data-testid="aviso-almacen" className="mb-3 rounded-lg border border-dashed border-[#E4E7EC] bg-[#F8FAFD] px-3 py-4 text-center text-sm text-[#3d4a63]">{MENSAJE_SIN_ONEDRIVE}</p>
        ) : propia ? (
          <div className="mb-3 grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#3d4a63]">Imágenes, PDF, Markdown, Office, Figma, Photoshop, Illustrator o ZIP. Hasta 250 MB.</p>
              <button type="button" aria-label="Adjuntar archivo" className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#1658B0] px-2.5 py-1.5 text-xs font-medium text-white" onClick={() => entradaArchivo.current?.click()}>
                <PaperclipIcon className="size-3.5" /> Adjuntar
              </button>
            </div>
            <label
              data-testid="zona-evidencias"
              className={`grid cursor-pointer gap-1 rounded-lg border border-dashed px-3 py-6 text-center text-sm text-[#3d4a63] ${soltando ? "border-[#1658B0] bg-[#F4F8FE]" : "border-[#E4E7EC] bg-[#F8FAFD]"}`}
              onDragOver={(event) => { event.preventDefault(); setSoltando(true) }}
              onDragLeave={() => setSoltando(false)}
              onDrop={(event) => { event.preventDefault(); setSoltando(false); if (event.dataTransfer.files.length) void subir(event.dataTransfer.files) }}
            >
              Suelte el archivo aquí o péguelo con Ctrl+V.
              <input ref={entradaArchivo} type="file" accept={ATRIBUTO_ACCEPT} className="sr-only" aria-label="Subir evidencia" onChange={(event) => { if (event.target.files?.length) void subir(event.target.files); event.target.value = "" }} />
            </label>
            {progreso != null ? (
              <span className="grid gap-1">
                <span className="truncate text-[11px] text-[#3d4a63]">{nombreProgreso}</span>
                <span className="block h-1.5 overflow-hidden rounded-full bg-[#E7F0FB]" role="progressbar" aria-valuenow={Math.round(progreso * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso de la subida">
                  <span className="block h-full bg-[#1658B0]" style={{ width: `${Math.round(progreso * 100)}%` }} />
                </span>
              </span>
            ) : null}
          </div>
        ) : null}
        {errorArchivo ? <p className="mb-2 text-sm text-red-700" role="alert">{errorArchivo}</p> : null}
        {tarea.linkVideo ? (
          <a data-testid="link-video" href={tarea.linkVideo} target="_blank" rel="noreferrer" className="mb-3 flex items-center gap-2 rounded-lg border border-[#E7F0FB] bg-[#F8FAFD] px-3 py-2 text-sm text-[#1658B0] hover:underline">
            <ExternalLinkIcon className="size-4 shrink-0" /> Link del video
          </a>
        ) : null}
        <ul className="grid gap-3">
          {evidencias.map((item) => {
            const remoto = Boolean(item.driveItemId)
            const claseRemota = claseAdjunto(item.nombre, item.mime)
            const clase = remoto ? claseRemota : claseEvidencia(item.nombre, item.mime)
            const href = remoto ? `/api/plan/tareas/${tarea.id}/evidencias/${item.id}` : `/api/plan/evidencias/${item.id}`
            const verBinario = tarea.almacen !== "no configurado" || remoto
            return (
              <li key={item.id} data-testid={`evidencia-${item.nombre}`} className="rounded-lg border border-[#F0F2F5] p-2">
                <span className="mb-1 flex items-center gap-2 text-sm">
                  <FileIcon className="size-4 shrink-0 text-[#1658B0]" />
                  <a href={item.webUrl || href} className="min-w-0 flex-1 truncate font-medium text-[#1658B0] hover:underline" target="_blank" rel="noreferrer">{item.nombre}</a>
                  <span className="text-[11px] text-[#98A2B3]">{formatBytes(item.size)}</span>
                  {item.webUrl ? <a href={item.webUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1658B0] hover:underline"><ExternalLinkIcon className="size-3.5" /> Abrir en OneDrive</a> : null}
                  {puedeQuitar(item) ? confirmar === item.id ? (
                    <span className="flex items-center gap-1 text-[11px]">
                      <span className="text-[#3d4a63]">¿Eliminar?</span>
                      <button type="button" className="font-medium text-red-700" onClick={() => { void quitar(item.id) }}>Sí</button>
                      <button type="button" className="text-[#98A2B3]" onClick={() => setConfirmar(null)}>No</button>
                    </span>
                  ) : <button type="button" aria-label={`Eliminar ${item.nombre}`} className="text-[#98A2B3]" onClick={() => setConfirmar(item.id)}><Trash2Icon className="size-3.5" /></button> : null}
                </span>
                {/* Evidencia de la sesión: se muestra tal cual, sin el optimizador de imágenes. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {verBinario && clase === "imagen" ? <img src={remoto ? `${href}?vista=miniatura` : href} alt={item.nombre} className="max-h-48 rounded border border-[#E4E7EC]" onError={(event) => { event.currentTarget.style.display = "none" }} /> : null}
                {verBinario && clase === "pdf" ? <VistaPdf nombre={item.nombre} href={href} /> : null}
                {verBinario && clase === "video" ? <video controls src={href} className="max-h-48 w-full rounded" /> : null}
                {verBinario && clase === "markdown" ? <VistaMarkdown nombre={item.nombre} href={`${href}?vista=texto`} /> : null}
                {verBinario && clase === "eml" && item.eml ? (
                  <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-sm">
                    <dt className="text-[#98A2B3]">De</dt><dd>{item.eml.de || "—"}</dd>
                    <dt className="text-[#98A2B3]">Asunto</dt><dd>{item.eml.asunto || "—"}</dd>
                    <dt className="text-[#98A2B3]">Fecha</dt><dd>{item.eml.fecha || "—"}</dd>
                  </dl>
                ) : null}
              </li>
            )
          })}
        </ul>
        {enlaces.length > 0 ? (
          <div className="mt-3">
            <p className="mb-1 text-[11px] font-medium tracking-wide text-[#98A2B3] uppercase">Enlaces usados como evidencia</p>
            <ListaEnlaces enlaces={enlaces} puedeEditar={false} onQuitar={() => undefined} />
          </div>
        ) : null}
      </section>
      </SeccionSegura>

      <SeccionSegura nombre="el historial">
      <section id="historial" className="scroll-mt-24 rounded-xl border border-[#E4E7EC] bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold text-[#15122A]">Historial</h2>
        <ol className="grid gap-2 border-l border-[#E7F0FB] pl-3">
          {historial.map((evento) => (
            <li key={evento.id} className="text-sm">
              <span className="font-medium">{evento.usuario}</span>
              <span className="text-[#3d4a63]"> {textoHistorial(evento.campo, evento.valorAnterior, evento.valorNuevo)}</span>
              <span className="ml-2 text-[11px] text-[#98A2B3]">{formatDateTime(new Date(evento.createdAt))}</span>
            </li>
          ))}
          {historial.length === 0 ? <li className="text-sm text-[#98A2B3]">Todavía no hay cambios registrados.</li> : null}
        </ol>
      </section>
      </SeccionSegura>
    </article>
  )

  async function guardarNota() {
    const cuerpo = textoNota.trim()
    if (cuerpo.length < 2) { toast.error("Escriba la observación."); return }
    const resultado = await crearObservacionAction({ tareaId: tarea.id, cuerpo, revisado })
    if (!resultado.ok || !("observacion" in resultado)) {
      if (!resultado.ok && resultado.codigo === "dato-personal") setRevisado(true)
      toast.error(resultado.ok ? "No se pudo guardar." : resultado.error)
      return
    }
    setNotas((lista) => [...lista, resultado.observacion])
    setTextoNota("")
    setRevisado(false)
  }

  async function guardarEnlace() {
    const limpia = urlPublica(url)
    if (!limpia) { toast.error("El enlace debe empezar por http:// o https://."); return }
    const resultado = await crearEnlaceAction({ tareaId: tarea.id, url: limpia, titulo: tituloEnlace })
    if (!resultado.ok || !("enlace" in resultado)) { toast.error(resultado.ok ? "No se pudo guardar." : resultado.error); return }
    setEnlaces((lista) => [...lista, resultado.enlace])
    setUrl("")
    setTituloEnlace("")
  }
}

function KpiTarea({ etiqueta, nombre, actual, meta, unidad, discreto, editable = true, onGuardar }: { etiqueta: string; nombre: string; actual: number | null; meta: number | null; unidad: string; discreto?: boolean; editable?: boolean; onGuardar: (valor: { nombre: string; actual: string; meta: string; unidad: string }) => Promise<boolean | void> }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(nombre)
  const [avance, setAvance] = useState(actual == null ? "" : String(actual))
  const [objetivo, setObjetivo] = useState(meta == null ? "" : String(meta))
  const [medida, setMedida] = useState(unidad)
  const resumen = nombre ? `${nombre}${actual != null || meta != null ? ` · ${actual ?? "—"} / ${meta ?? "—"}${unidad ? ` ${unidad}` : ""}` : ""}` : ""
  function guardar() {
    void onGuardar({ nombre: texto.trim(), actual: avance.trim(), meta: objetivo.trim(), unidad: medida.trim() }).then((ok) => { if (ok !== false) setEditando(false) })
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {discreto ? <SettingsIcon className="size-3.5 text-[#98A2B3]" /> : <TargetIcon className="size-3.5 text-[#1658B0]" />}
      <span className={`text-xs font-medium ${discreto ? "text-[#98A2B3]" : "text-[#1658B0]"}`}>{etiqueta}</span>
      {editando ? (
        <span className="flex flex-wrap items-center gap-1">
          <input autoFocus aria-label={etiqueta} value={texto} onChange={(event) => setTexto(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); guardar() } if (event.key === "Escape") setEditando(false) }} className="h-8 min-w-36 rounded border border-[#1658B0] px-2 text-sm" />
          <input aria-label={`Avance de ${etiqueta}`} value={avance} placeholder="Avance" onChange={(event) => setAvance(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); guardar() } if (event.key === "Escape") setEditando(false) }} className="h-8 w-20 rounded border border-[#E4E7EC] px-2 text-sm" />
          <input aria-label={`Meta de ${etiqueta}`} value={objetivo} placeholder="Meta" onChange={(event) => setObjetivo(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); guardar() } if (event.key === "Escape") setEditando(false) }} className="h-8 w-20 rounded border border-[#E4E7EC] px-2 text-sm" />
          <input aria-label={`Unidad de ${etiqueta}`} value={medida} placeholder="Unidad" onChange={(event) => setMedida(event.target.value)} className="h-8 w-24 rounded border border-[#E4E7EC] px-2 text-sm" />
          <button type="button" aria-label={`Guardar ${etiqueta}`} className="inline-flex size-8 items-center justify-center rounded bg-[#1658B0] text-white" onClick={guardar}><CheckIcon className="size-3.5" /></button>
        </span>
      ) : (
        <button type="button" disabled={!editable} className={`text-left disabled:cursor-default ${discreto ? "text-[#667085]" : "text-[#15122A]"}`} title={resumen || etiqueta} onClick={() => { if (!editable) return; setTexto(nombre); setAvance(actual == null ? "" : String(actual)); setObjetivo(meta == null ? "" : String(meta)); setMedida(unidad); setEditando(true) }}>{resumen || "Sin definir"}</button>
      )}
    </div>
  )
}

function VistaMarkdown({ nombre, href }: { nombre: string; href: string }) {
  const [html, setHtml] = useState("")
  useEffect(() => {
    let vivo = true
    fetch(href).then(async (respuesta) => {
      if (!respuesta.ok) return
      const texto = await respuesta.text()
      if (vivo) setHtml(renderMarkdown(texto))
    }).catch(() => undefined)
    return () => { vivo = false }
  }, [href])
  if (!html) return null
  return <div data-testid={`markdown-${nombre}`} className="max-h-64 overflow-auto rounded-md bg-[#F8FAFD] px-3 py-2 text-sm text-[#15122A] [&_a]:text-[#1658B0]" dangerouslySetInnerHTML={{ __html: html }} />
}

function VistaPdf({ nombre, href }: { nombre: string; href: string }) {
  const [lista, setLista] = useState(true)
  return (
    <span className="grid gap-1">
      {/* La miniatura del PDF la genera el servidor; si falla, se cambia por el visor. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {lista ? <img src={`${href}?vista=miniatura`} alt={`Vista previa de ${nombre}`} className="max-h-64 rounded border border-[#E4E7EC] bg-white" onError={() => setLista(false)} /> : (
        <object data={href} type="application/pdf" className="h-64 w-full rounded border border-[#E4E7EC]" aria-label={nombre}>
          <a href={href}>Abrir PDF</a>
        </object>
      )}
      <a href={href} target="_blank" rel="noreferrer" className="text-xs font-medium text-[#1658B0]">Abrir PDF</a>
    </span>
  )
}

function ListaEnlaces({ enlaces, puedeEditar, onQuitar }: { enlaces: EnlaceVista[]; puedeEditar: boolean; onQuitar: (id: string) => void }) {
  return (
    <ul className="grid gap-1">
      {enlaces.map((enlace) => (
        <li key={enlace.id} className="flex items-center gap-2 text-sm">
          <IconoEnlace url={enlace.url} />
          <a href={enlace.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-[#1658B0] hover:underline">{enlace.titulo || dominioEnlace(enlace.url)}</a>
          {puedeEditar ? <button type="button" aria-label="Eliminar enlace" className="text-[#98A2B3]" onClick={() => { void eliminarEnlaceAction(enlace.id).then((resultado) => { if (!resultado.ok) toast.error(resultado.error); else onQuitar(enlace.id) }) }}><Trash2Icon className="size-3.5" /></button> : null}
        </li>
      ))}
    </ul>
  )
}
