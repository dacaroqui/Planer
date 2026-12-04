"use client"

import { useMemo, useState } from "react"
import { EnlaceTarea } from "@/components/enlace-tarea"
import { BookOpenIcon, CheckIcon, ChevronDownIcon, FileIcon, PaperclipIcon, Trash2Icon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { IconoEnlace } from "@/components/icono-enlace"
import { urlPublica } from "@/lib/contenidos"
import { MENSAJE_SIN_ALMACEN } from "@/lib/mensajes-almacen"
import { bloquesMarkdown, type Trozo } from "@/lib/markdown-simple"
import { crearEnlaceProyectoAction, editarEnlaceProyectoAction, eliminarEnlaceProyectoAction, guardarNotasProyectoAction } from "@/server/documentacion-actions"

export type DocEnlace = { id: string; url: string; titulo: string }
export type DocArchivo = { id: string; nombre: string; size: number }
export type DocTarea = { id: string; titulo: string; enlaces: DocEnlace[]; linkVideo: string; archivos: { id: string; nombre: string }[] }

function Trozos({ trozos }: { trozos: Trozo[] }) {
  return trozos.map((trozo, indice) => {
    if (trozo.tipo === "fuerte") return <strong key={indice}>{trozo.texto}</strong>
    if (trozo.tipo === "enlace" && trozo.href) return <a key={indice} href={trozo.href} target="_blank" rel="noreferrer" className="text-[#1658B0] underline">{trozo.texto}</a>
    return <span key={indice}>{trozo.texto}</span>
  })
}

function NotaVista({ texto }: { texto: string }) {
  if (!texto.trim()) return <p className="text-sm text-[#98A2B3]">Todavía no hay notas.</p>
  return (
    <div className="grid gap-1 text-sm text-[#15122A]">
      {bloquesMarkdown(texto).map((bloque, indice) => {
        if (bloque.tipo === "h") {
          const clase = bloque.nivel === 1 ? "text-lg font-semibold" : bloque.nivel === 2 ? "text-base font-semibold" : "text-sm font-semibold"
          return <p key={indice} className={clase}><Trozos trozos={bloque.trozos} /></p>
        }
        if (bloque.tipo === "li") return <p key={indice} className="pl-4 before:mr-2 before:content-['•']"><Trozos trozos={bloque.trozos} /></p>
        if (!bloque.trozos.some((trozo) => trozo.texto)) return <p key={indice} className="h-2" />
        return <p key={indice}><Trozos trozos={bloque.trozos} /></p>
      })}
    </div>
  )
}

export function DocumentacionProyecto({
  proyectoId, puedeEditar, almacen, notas, enlaces, archivos, tareas,
}: {
  proyectoId: string
  puedeEditar: boolean
  almacen: "local" | "supabase" | "no configurado"
  notas: string
  enlaces: DocEnlace[]
  archivos: DocArchivo[]
  tareas: DocTarea[]
}) {
  const [abierta, setAbierta] = useState(true)
  const [texto, setTexto] = useState(notas)
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState(notas)
  const [lista, setLista] = useState(enlaces)
  const [archivosLista, setArchivosLista] = useState(archivos)
  const [url, setUrl] = useState("")
  const [titulo, setTitulo] = useState("")
  const [agregando, setAgregando] = useState(false)
  const [editandoEnlace, setEditandoEnlace] = useState<string | null>(null)
  const [filtro, setFiltro] = useState("")
  const [errorArchivo, setErrorArchivo] = useState("")
  const agregadas = useMemo(() => tareas.filter((tarea) => !filtro || tarea.id === filtro).filter((tarea) => tarea.enlaces.length || tarea.linkVideo || tarea.archivos.length), [tareas, filtro])

  async function guardarNotas() {
    const resultado = await guardarNotasProyectoAction({ proyectoId, notas: borrador })
    if (!resultado.ok) { toast.error(resultado.error); return }
    setTexto(borrador.trim())
    setEditando(false)
  }
  async function agregarEnlace() {
    const limpia = urlPublica(url)
    if (!limpia) { toast.error("El enlace debe empezar por http:// o https://."); return }
    const resultado = await crearEnlaceProyectoAction({ proyectoId, url: limpia, titulo })
    if (!resultado.ok || !resultado.enlace) { toast.error(resultado.ok ? "No se pudo guardar." : resultado.error); return }
    setLista((actual) => [...actual, resultado.enlace as DocEnlace])
    setUrl("")
    setTitulo("")
    setAgregando(false)
  }
  async function subir(files: FileList | File[]) {
    setErrorArchivo("")
    for (const archivo of Array.from(files)) {
      const data = new FormData()
      data.set("archivo", archivo)
      const respuesta = await fetch(`/api/proyectos/${proyectoId}/archivos`, { method: "POST", body: data })
      const json = await respuesta.json().catch(() => ({})) as { error?: string; archivo?: DocArchivo }
      if (!respuesta.ok || !json.archivo) { setErrorArchivo(json.error || "No se pudo subir el archivo."); continue }
      setArchivosLista((actual) => [...actual, json.archivo as DocArchivo])
    }
  }

  return (
    <section data-testid="documentacion" className="rounded-xl border border-[#E4E7EC] bg-white p-4">
      <button type="button" className="flex w-full items-center gap-2 text-left" aria-expanded={abierta} onClick={() => setAbierta((valor) => !valor)}>
        <ChevronDownIcon className={`size-4 text-[#98A2B3] ${abierta ? "" : "-rotate-90"}`} />
        <BookOpenIcon className="size-5 text-[#1658B0]" />
        <h2 className="font-heading text-2xl text-[#15122A]">Documentación</h2>
      </button>
      {abierta ? (
        <div className="mt-4 grid gap-5">
          <div>
            <h3 className="mb-2 text-sm font-semibold text-[#15122A]">Notas</h3>
            {editando ? (
              <div className="grid gap-1">
                <textarea ref={(nodo) => { if (!nodo) return; nodo.style.height = "auto"; nodo.style.height = `${nodo.scrollHeight}px` }} autoFocus data-testid="editor-notas" aria-label="Notas del proyecto" value={borrador} rows={2} className="min-h-16 resize-none overflow-hidden rounded border border-[#1658B0] px-2 py-1 text-sm" onChange={(event) => { setBorrador(event.target.value); event.target.style.height = "auto"; event.target.style.height = `${event.target.scrollHeight}px` }} onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void guardarNotas() } if (event.key === "Escape") { setBorrador(texto); setEditando(false) } }} />
                <span className="flex gap-1">
                  <button type="button" aria-label="Guardar notas" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void guardarNotas() }}><CheckIcon className="size-3.5" /></button>
                  <button type="button" aria-label="Cancelar notas" className="inline-flex size-7 items-center justify-center rounded border border-[#E4E7EC]" onClick={() => { setBorrador(texto); setEditando(false) }}><XIcon className="size-3.5" /></button>
                </span>
              </div>
            ) : (
              <button type="button" className="w-full text-left" onClick={() => { if (!puedeEditar) return; setBorrador(texto); setEditando(true) }}><NotaVista texto={texto} /></button>
            )}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-[#15122A]">Enlaces del proyecto</h3>
            <ul className="grid gap-1">
              {lista.map((enlace) => (
                <li key={enlace.id} className="flex items-center gap-2 text-sm">
                  <IconoEnlace url={enlace.url} />
                  {editandoEnlace === enlace.id ? (
                    <EditorEnlace url={enlace.url} titulo={enlace.titulo} onCerrar={() => setEditandoEnlace(null)} onGuardar={async (valor) => {
                      const resultado = await editarEnlaceProyectoAction({ id: enlace.id, proyectoId, ...valor })
                      if (!resultado.ok) { toast.error(resultado.error); return }
                      setLista((actual) => actual.map((item) => item.id === enlace.id ? { ...item, ...valor } : item))
                      setEditandoEnlace(null)
                    }} />
                  ) : (
                    <>
                      <a href={enlace.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-[#1658B0] hover:underline">{enlace.titulo || enlace.url}</a>
                      {puedeEditar ? <button type="button" className="text-[11px] text-[#98A2B3]" onClick={() => setEditandoEnlace(enlace.id)}>Editar</button> : null}
                      {puedeEditar ? <button type="button" aria-label={`Quitar ${enlace.titulo || "enlace"}`} className="text-[#98A2B3]" onClick={() => { void eliminarEnlaceProyectoAction({ id: enlace.id, proyectoId }).then((resultado) => { if (!resultado.ok) toast.error(resultado.error); else setLista((actual) => actual.filter((item) => item.id !== enlace.id)) }) }}><Trash2Icon className="size-3.5" /></button> : null}
                    </>
                  )}
                </li>
              ))}
            </ul>
            {puedeEditar && agregando ? (
              <span className="mt-2 flex flex-wrap items-center gap-1">
                <input autoFocus aria-label="URL del enlace del proyecto" value={url} placeholder="https://" className="h-8 min-w-36 flex-1 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void agregarEnlace() } if (event.key === "Escape") setAgregando(false) }} />
                <input aria-label="Nombre del enlace del proyecto" value={titulo} placeholder="Nombre" className="h-8 w-32 rounded border border-[#E4E7EC] px-2 text-sm" onChange={(event) => setTitulo(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void agregarEnlace() } if (event.key === "Escape") setAgregando(false) }} />
                <button type="button" aria-label="Guardar enlace del proyecto" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => { void agregarEnlace() }}><CheckIcon className="size-3.5" /></button>
              </span>
            ) : puedeEditar ? <button type="button" className="mt-2 text-sm text-[#1658B0]" onClick={() => setAgregando(true)}>+ Agregar enlace</button> : null}
          </div>
          <div>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#15122A]"><PaperclipIcon className="size-4" /> Archivos del proyecto</h3>
            {almacen === "no configurado" ? <p data-testid="aviso-almacen-proyecto" className="rounded-lg border border-dashed border-[#E4E7EC] bg-[#F8FAFD] px-3 py-4 text-center text-sm text-[#3d4a63]">{MENSAJE_SIN_ALMACEN}</p> : puedeEditar ? (
              <label className="mb-2 grid cursor-pointer rounded-lg border border-dashed border-[#E4E7EC] px-3 py-4 text-center text-sm text-[#3d4a63]">
                Suelte un archivo del proyecto. Máximo 10 MB.
                <input type="file" className="sr-only" aria-label="Subir archivo del proyecto" onChange={(event) => { if (event.target.files?.length) void subir(event.target.files); event.target.value = "" }} />
              </label>
            ) : null}
            {errorArchivo ? <p className="mt-1 text-sm text-red-700" role="alert">{errorArchivo}</p> : null}
            <ul className="mt-2 grid gap-1">
              {archivosLista.map((archivo) => <li key={archivo.id} className="flex items-center gap-2 text-sm"><FileIcon className="size-4 text-[#1658B0]" />{almacen === "no configurado" ? <span>{archivo.nombre}</span> : <a href={`/api/proyectos/archivos/${archivo.id}`} className="text-[#1658B0] hover:underline">{archivo.nombre}</a>}</li>)}
            </ul>
          </div>
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#15122A]">Documentos de las tareas</h3>
              <select aria-label="Filtrar por tarea" value={filtro} onChange={(event) => setFiltro(event.target.value)} className="h-8 rounded border border-[#E4E7EC] px-2 text-xs">
                <option value="">Todas las tareas</option>
                {tareas.map((tarea) => <option key={tarea.id} value={tarea.id}>{tarea.titulo}</option>)}
              </select>
            </div>
            {agregadas.length === 0 ? <p className="text-sm text-[#98A2B3]">Las tareas todavía no tienen enlaces ni archivos.</p> : agregadas.map((tarea) => (
              <div key={tarea.id} className="mb-2 rounded-lg border border-[#F0F2F5] p-2">
                <EnlaceTarea id={tarea.id} className="text-sm font-medium text-[#1658B0] hover:underline">{tarea.titulo}</EnlaceTarea>
                <ul className="mt-1 grid gap-1">
                  {tarea.enlaces.map((enlace) => <li key={enlace.id} className="flex items-center gap-2 text-xs text-[#3d4a63]"><IconoEnlace url={enlace.url} /><a href={enlace.url} target="_blank" rel="noreferrer" className="truncate hover:underline">{enlace.titulo || enlace.url}</a></li>)}
                  {tarea.linkVideo ? <li className="flex items-center gap-2 text-xs text-[#3d4a63]"><IconoEnlace url={tarea.linkVideo} /><a href={tarea.linkVideo} target="_blank" rel="noreferrer" className="truncate hover:underline">Link del video</a></li> : null}
                  {tarea.archivos.map((archivo) => <li key={archivo.id} className="flex items-center gap-2 text-xs text-[#3d4a63]"><FileIcon className="size-3.5" /><span>{archivo.nombre}</span></li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  )
}

function EditorEnlace({ url, titulo, onGuardar, onCerrar }: { url: string; titulo: string; onGuardar: (valor: { url: string; titulo: string }) => void; onCerrar: () => void }) {
  const [href, setHref] = useState(url)
  const [nombre, setNombre] = useState(titulo)
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
      <input aria-label="URL del enlace" value={href} onChange={(event) => setHref(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onGuardar({ url: href, titulo: nombre }) } if (event.key === "Escape") onCerrar() }} className="h-7 min-w-28 flex-1 rounded border border-[#1658B0] px-1 text-xs" />
      <input aria-label="Nombre del enlace" value={nombre} onChange={(event) => setNombre(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onGuardar({ url: href, titulo: nombre }) } if (event.key === "Escape") onCerrar() }} className="h-7 w-28 rounded border border-[#E4E7EC] px-1 text-xs" />
      <button type="button" aria-label="Guardar enlace" className="inline-flex size-7 items-center justify-center rounded bg-[#1658B0] text-white" onClick={() => onGuardar({ url: href, titulo: nombre })}><CheckIcon className="size-3.5" /></button>
    </span>
  )
}
