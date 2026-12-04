import { DomainError } from "@/lib/domain"
import { safeFilename } from "@/lib/archivos-permitidos"
import { MULTIPLO_GRAPH, UMBRAL_SESION, rangosDeCarga } from "@/lib/adjuntos-permitidos"
import { AdjuntosNoConfigurados } from "@/lib/adjuntos-errores"

const GRAPH = "https://graph.microsoft.com/v1.0"
const AMBITO = "https://graph.microsoft.com/.default"

export type ConfigOneDrive = {
  tenantId: string
  clientId: string
  clientSecret: string
  driveId: string
  user: string
  root: string
}

export type ItemOneDrive = {
  id: string
  name: string
  webUrl: string
  size: number
  mime: string
  parentPath: string
}

export type FetchGrafico = (url: string, init?: RequestInit) => Promise<Response>

type CacheToken = { token: string; expira: number }
const tokens = new Map<string, CacheToken>()

export function olvidarTokensOneDrive() {
  tokens.clear()
}

export function segmentoCarpeta(valor: string) {
  const limpio = valor
    .normalize("NFKC")
    .replace(/[\\/:*?"<>|#%{}^~[\]`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "")
    .slice(0, 80)
  return limpio || "sin-nombre"
}

export function leerConfigOneDrive(env: Record<string, string | undefined> = process.env): ConfigOneDrive | null {
  const tenantId = env.MS_TENANT_ID?.trim() || ""
  const clientId = env.MS_CLIENT_ID?.trim() || ""
  const clientSecret = env.MS_CLIENT_SECRET?.trim() || ""
  const driveId = env.ONEDRIVE_DRIVE_ID?.trim() || ""
  const user = env.ONEDRIVE_USER?.trim() || ""
  if (!tenantId || !clientId || !clientSecret) return null
  if (!driveId && !user) return null
  return {
    tenantId,
    clientId,
    clientSecret,
    driveId,
    user,
    root: segmentoCarpeta(env.ONEDRIVE_ROOT_FOLDER?.trim() || "Planer"),
  }
}

export function onedriveConfigurado(env: Record<string, string | undefined> = process.env) {
  return leerConfigOneDrive(env) !== null
}

export function armarRutaAdjunto(input: {
  root: string
  equipo: string
  proyecto: string
  entregable: string
  tareaId: string
  archivo: string
}) {
  const tareaId = input.tareaId.replace(/[^a-zA-Z0-9_-]/g, "")
  if (!tareaId) throw new DomainError("La tarea no tiene un id válido.")
  return [
    segmentoCarpeta(input.root),
    segmentoCarpeta(input.equipo),
    segmentoCarpeta(input.proyecto),
    segmentoCarpeta(input.entregable || "Sin entregable"),
    tareaId,
    safeFilename(input.archivo),
  ].join("/")
}

export function rutaIncluyeTarea(parentPath: string, tareaId: string) {
  let texto = parentPath
  try { texto = decodeURIComponent(parentPath) } catch { texto = parentPath }
  return texto.replace(/\\/g, "/").split("/").some((parte) => parte === tareaId)
}

function codificarRuta(ruta: string) {
  return ruta.split("/").map((parte) => encodeURIComponent(parte)).join("/")
}

function configOError(env?: Record<string, string | undefined>) {
  const config = leerConfigOneDrive(env)
  if (!config) throw new AdjuntosNoConfigurados()
  return config
}

async function leerError(respuesta: Response) {
  try {
    const json = await respuesta.json() as { error?: { code?: string } }
    return json.error?.code || ""
  } catch {
    return ""
  }
}

async function exigir(respuesta: Response, accion: string) {
  if (respuesta.ok) return
  const codigo = await leerError(respuesta)
  console.error(`[onedrive] ${accion} ${respuesta.status}${codigo ? ` ${codigo}` : ""}`)
  throw new DomainError(`No se pudo ${accion} en OneDrive.`)
}

function leerItem(json: unknown, mimeRespaldo = "application/octet-stream"): ItemOneDrive {
  const dato = json as {
    id?: string
    name?: string
    webUrl?: string
    size?: number
    file?: { mimeType?: string }
    parentReference?: { path?: string }
  }
  if (!dato?.id) throw new DomainError("OneDrive no devolvió el archivo.")
  return {
    id: dato.id,
    name: dato.name || "archivo",
    webUrl: dato.webUrl || "",
    size: typeof dato.size === "number" ? dato.size : 0,
    mime: dato.file?.mimeType || mimeRespaldo,
    parentPath: dato.parentReference?.path || "",
  }
}

async function tokenDeAplicacion(config: ConfigOneDrive, pedir: FetchGrafico, ahora = Date.now()) {
  const clave = `${config.tenantId}:${config.clientId}`
  const guardado = tokens.get(clave)
  if (guardado && guardado.expira > ahora + 60_000) return guardado.token
  const cuerpo = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    scope: AMBITO,
    grant_type: "client_credentials",
  })
  const respuesta = await pedir(`https://login.microsoftonline.com/${encodeURIComponent(config.tenantId)}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: cuerpo.toString(),
  })
  if (!respuesta.ok) {
    console.error(`[onedrive] token ${respuesta.status}`)
    throw new DomainError("No se pudo autenticar con Microsoft Graph.")
  }
  const json = await respuesta.json() as { access_token?: string; expires_in?: number }
  if (!json.access_token) throw new DomainError("No se pudo autenticar con Microsoft Graph.")
  tokens.set(clave, { token: json.access_token, expira: ahora + (json.expires_in ?? 3600) * 1000 })
  return json.access_token
}

async function idDelDrive(config: ConfigOneDrive, token: string, pedir: FetchGrafico) {
  if (config.driveId) return config.driveId
  const respuesta = await pedir(`${GRAPH}/users/${encodeURIComponent(config.user)}/drive`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  await exigir(respuesta, "abrir la unidad")
  const json = await respuesta.json() as { id?: string }
  if (!json.id) throw new DomainError("No se encontró la unidad de OneDrive.")
  return json.id
}

async function sesion(env: Record<string, string | undefined> | undefined, pedir: FetchGrafico) {
  const config = configOError(env)
  const token = await tokenDeAplicacion(config, pedir)
  const driveId = await idDelDrive(config, token, pedir)
  return { config, token, driveId, pedir }
}

export async function subirAOneDrive(input: {
  ruta: string
  nombre: string
  mime: string
  bytes: Buffer
  env?: Record<string, string | undefined>
  fetchImpl?: FetchGrafico
  fragmento?: number
}) {
  const pedir = input.fetchImpl ?? fetch
  const { token, driveId } = await sesion(input.env, pedir)
  const destino = `${GRAPH}/drives/${encodeURIComponent(driveId)}/root:/${codificarRuta(input.ruta)}`
  const headers = { Authorization: `Bearer ${token}` }
  if (input.bytes.length > UMBRAL_SESION) {
    const alta = await pedir(`${destino}:/createUploadSession`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        item: {
          "@microsoft.graph.conflictBehavior": "rename",
          name: safeFilename(input.nombre),
        },
      }),
    })
    await exigir(alta, "abrir la sesión de carga")
    const sesionCarga = await alta.json() as { uploadUrl?: string }
    if (!sesionCarga.uploadUrl) throw new DomainError("No se pudo abrir la sesión de carga.")
    let item: ItemOneDrive | null = null
    for (const rango of rangosDeCarga(input.bytes.length, input.fragmento ?? 10 * MULTIPLO_GRAPH)) {
      const trozo = input.bytes.subarray(rango.inicio, rango.fin + 1)
      const parte = await pedir(sesionCarga.uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Length": String(trozo.length),
          "Content-Range": `bytes ${rango.inicio}-${rango.fin}/${input.bytes.length}`,
        },
        body: new Uint8Array(trozo),
      })
      if (parte.status === 200 || parte.status === 201) item = leerItem(await parte.json(), input.mime)
      else if (parte.status !== 202) await exigir(parte, "subir el archivo")
    }
    if (!item) throw new DomainError("OneDrive no confirmó el archivo.")
    return item
  }
  const respuesta = await pedir(`${destino}:/content?@microsoft.graph.conflictBehavior=rename`, {
    method: "PUT",
    headers: { ...headers, "Content-Type": input.mime || "application/octet-stream" },
    body: new Uint8Array(input.bytes),
  })
  await exigir(respuesta, "subir el archivo")
  return leerItem(await respuesta.json(), input.mime)
}

export async function crearSesionOneDrive(input: {
  ruta: string
  nombre: string
  env?: Record<string, string | undefined>
  fetchImpl?: FetchGrafico
}) {
  const pedir = input.fetchImpl ?? fetch
  const { token, driveId } = await sesion(input.env, pedir)
  const destino = `${GRAPH}/drives/${encodeURIComponent(driveId)}/root:/${codificarRuta(input.ruta)}:/createUploadSession`
  const respuesta = await pedir(destino, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      item: {
        "@microsoft.graph.conflictBehavior": "rename",
        name: safeFilename(input.nombre),
      },
    }),
  })
  await exigir(respuesta, "abrir la sesión de carga")
  const json = await respuesta.json() as { uploadUrl?: string }
  if (!json.uploadUrl) throw new DomainError("No se pudo abrir la sesión de carga.")
  return { uploadUrl: json.uploadUrl }
}

export async function leerItemOneDrive(itemId: string, env?: Record<string, string | undefined>, fetchImpl?: FetchGrafico) {
  const pedir = fetchImpl ?? fetch
  const { token, driveId } = await sesion(env, pedir)
  const respuesta = await pedir(`${GRAPH}/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  await exigir(respuesta, "leer el archivo")
  return leerItem(await respuesta.json())
}

export async function borrarItemOneDrive(itemId: string, env?: Record<string, string | undefined>, fetchImpl?: FetchGrafico) {
  const pedir = fetchImpl ?? fetch
  const { token, driveId } = await sesion(env, pedir)
  const respuesta = await pedir(`${GRAPH}/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  })
  if (respuesta.status === 404) return
  await exigir(respuesta, "borrar el archivo")
}

export async function miniaturaOneDrive(itemId: string, env?: Record<string, string | undefined>, fetchImpl?: FetchGrafico) {
  const pedir = fetchImpl ?? fetch
  const { token, driveId } = await sesion(env, pedir)
  const respuesta = await pedir(`${GRAPH}/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}/thumbnails`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  await exigir(respuesta, "leer la miniatura")
  const json = await respuesta.json() as { value?: { large?: { url?: string }; medium?: { url?: string }; small?: { url?: string } }[] }
  const miniatura = json.value?.[0]
  const url = miniatura?.large?.url || miniatura?.medium?.url || miniatura?.small?.url
  if (!url) return null
  const imagen = await pedir(url, { headers: { Authorization: `Bearer ${token}` } })
  if (!imagen.ok) return null
  const mime = imagen.headers.get("content-type")?.split(";")[0]?.trim() || "image/jpeg"
  return { bytes: Buffer.from(await imagen.arrayBuffer()), mime }
}

export async function contenidoOneDrive(itemId: string, env?: Record<string, string | undefined>, fetchImpl?: FetchGrafico) {
  const pedir = fetchImpl ?? fetch
  const { token, driveId } = await sesion(env, pedir)
  const respuesta = await pedir(`${GRAPH}/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}/content`, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "follow",
  })
  await exigir(respuesta, "leer el archivo")
  const mime = respuesta.headers.get("content-type")?.split(";")[0]?.trim() || "application/octet-stream"
  return { bytes: Buffer.from(await respuesta.arrayBuffer()), mime }
}
