import { UMBRAL_SESION, rangosDeCarga } from "@/lib/adjuntos-permitidos"

export type EvidenciaSubida = {
  id: string
  nombre: string
  mime: string
  size: number
  subidoPorId: string
  subidoPor: string
  createdAt: string
  webUrl?: string | null
  driveItemId?: string | null
  eml: null
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>

function mensaje(json: { error?: string }, respaldo: string) {
  return json.error || respaldo
}

async function subirEnSesion(opciones: {
  url: string
  archivo: Blob
  nombre: string
  mime: string
  fragmento?: number
}, pedir: FetchLike, progreso: (valor: number) => void): Promise<EvidenciaSubida> {
  const inicio = await pedir(opciones.url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ iniciar: true, nombre: opciones.nombre, mime: opciones.mime, size: opciones.archivo.size }),
  })
  const abierto = await inicio.json().catch(() => ({})) as { error?: string; uploadUrl?: string }
  if (!inicio.ok || !abierto.uploadUrl) throw new Error(mensaje(abierto, "No se pudo iniciar la subida."))
  const rangos = rangosDeCarga(opciones.archivo.size, opciones.fragmento)
  let item: { id?: string } | null = null
  for (const rango of rangos) {
    const trozo = opciones.archivo.slice(rango.inicio, rango.fin + 1)
    const respuesta = await pedir(abierto.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Range": `bytes ${rango.inicio}-${rango.fin}/${opciones.archivo.size}`,
        "Content-Length": String(trozo.size),
      },
      body: trozo,
    })
    progreso((rango.fin + 1) / opciones.archivo.size)
    if (respuesta.status === 200 || respuesta.status === 201) item = await respuesta.json() as { id?: string }
    else if (respuesta.status !== 202) throw new Error("No se pudo subir el archivo a OneDrive.")
  }
  if (!item?.id) throw new Error("OneDrive no confirmó el archivo.")
  const fin = await pedir(opciones.url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ completar: true, driveItemId: item.id, nombre: opciones.nombre, mime: opciones.mime }),
  })
  const guardado = await fin.json().catch(() => ({})) as { error?: string; evidencia?: EvidenciaSubida }
  if (!fin.ok || !guardado.evidencia) throw new Error(mensaje(guardado, "No se pudo registrar el archivo."))
  progreso(1)
  return { ...guardado.evidencia, eml: null }
}

function subirConXhr(url: string, archivo: Blob, nombre: string, progreso: (valor: number) => void) {
  return new Promise<EvidenciaSubida>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const data = new FormData()
    data.set("archivo", archivo, nombre)
    xhr.open("POST", url)
    xhr.upload.onprogress = (evento) => {
      if (evento.lengthComputable) progreso(evento.loaded / evento.total)
    }
    xhr.onload = () => {
      const json = JSON.parse(xhr.responseText || "{}") as { error?: string; evidencia?: EvidenciaSubida }
      if (xhr.status >= 200 && xhr.status < 300 && json.evidencia) {
        progreso(1)
        resolve({ ...json.evidencia, eml: null })
        return
      }
      reject(new Error(json.error || "No se pudo subir el archivo."))
    }
    xhr.onerror = () => reject(new Error("No se pudo subir el archivo."))
    xhr.send(data)
  })
}

async function subirConFetch(url: string, archivo: Blob, nombre: string, pedir: FetchLike, progreso: (valor: number) => void) {
  const data = new FormData()
  data.set("archivo", archivo, nombre)
  progreso(0.15)
  const respuesta = await pedir(url, { method: "POST", body: data })
  const json = await respuesta.json().catch(() => ({})) as { error?: string; evidencia?: EvidenciaSubida }
  if (!respuesta.ok || !json.evidencia) throw new Error(mensaje(json, "No se pudo subir el archivo."))
  progreso(1)
  return { ...json.evidencia, eml: null }
}

export async function subirAdjuntoConProgreso(opciones: {
  url: string
  archivo: Blob
  nombre: string
  mime: string
  onProgreso?: (valor: number) => void
  fetchImpl?: FetchLike
  umbral?: number
  fragmento?: number
}) {
  const progreso = opciones.onProgreso ?? (() => undefined)
  const umbral = opciones.umbral ?? UMBRAL_SESION
  const pedir = opciones.fetchImpl ?? fetch
  if (opciones.archivo.size > umbral) return subirEnSesion(opciones, pedir, progreso)
  if (typeof XMLHttpRequest !== "undefined" && !opciones.fetchImpl) return subirConXhr(opciones.url, opciones.archivo, opciones.nombre, progreso)
  return subirConFetch(opciones.url, opciones.archivo, opciones.nombre, pedir, progreso)
}
