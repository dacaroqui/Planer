import { mkdir, readFile, unlink, writeFile } from "node:fs/promises"
import path from "node:path"
import { DomainError } from "@/lib/domain"
import { resolverDirectorioAdjuntos } from "@/lib/files"

export type DriverEvidencias = "local" | "supabase" | "no configurado"

export const MENSAJE_SIN_ALMACEN = "La subida de archivos se activa pronto. Mientras tanto, pega el link en Enlaces o en Link del video."

export type AlmacenEvidencias = {
  driver: DriverEvidencias
  guardar(clave: string, bytes: Buffer, mime: string): Promise<void>
  leer(clave: string): Promise<Buffer | null>
  borrar(clave: string): Promise<void>
  urlFirmada?(clave: string, segundos?: number): Promise<string>
}

export function driverEvidencias(env: Record<string, string | undefined> = process.env): DriverEvidencias {
  if (env.SUPABASE_URL?.trim() && env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return "supabase"
  if (env.VERCEL) return "no configurado"
  return "local"
}

export function claveEvidencia(clave: string) {
  const limpia = clave.replace(/\\/g, "/").replace(/^\/+/, "")
  if (!limpia || limpia.split("/").some((parte) => !parte || parte === "." || parte === "..")) {
    throw new Error("Ruta de evidencia inválida.")
  }
  return limpia
}

export function almacenEvidenciasLocal(directorio: string): AlmacenEvidencias {
  return {
    driver: "local",
    async guardar(clave, bytes) {
      const destino = path.join(directorio, claveEvidencia(clave))
      await mkdir(path.dirname(destino), { recursive: true })
      await writeFile(destino, bytes)
    },
    async leer(clave) {
      try {
        return await readFile(path.join(directorio, claveEvidencia(clave)))
      } catch {
        return null
      }
    },
    async borrar(clave) {
      try {
        await unlink(path.join(directorio, claveEvidencia(clave)))
      } catch {
        // Ya no está en disco.
      }
    },
  }
}

type FetchFirma = typeof fetch

export function almacenEvidenciasSupabase(opciones: {
  url: string
  key: string
  bucket: string
  fetchImpl?: FetchFirma
}): AlmacenEvidencias {
  const base = opciones.url.replace(/\/$/, "")
  const pedir = opciones.fetchImpl ?? fetch
  const headers = { Authorization: `Bearer ${opciones.key}`, apikey: opciones.key }
  function objeto(clave: string) {
    return `${base}/storage/v1/object/${opciones.bucket}/${claveEvidencia(clave).split("/").map(encodeURIComponent).join("/")}`
  }
  return {
    driver: "supabase",
    async guardar(clave, bytes, mime) {
      const respuesta = await pedir(objeto(clave), {
        method: "POST",
        headers: { ...headers, "Content-Type": mime || "application/octet-stream", "x-upsert": "true" },
        body: new Uint8Array(bytes),
      })
      if (!respuesta.ok) throw new Error("No se pudo guardar la evidencia.")
    },
    async leer(clave) {
      const respuesta = await pedir(objeto(clave), { headers })
      if (respuesta.status === 404) return null
      if (!respuesta.ok) throw new Error("No se pudo leer la evidencia.")
      return Buffer.from(await respuesta.arrayBuffer())
    },
    async borrar(clave) {
      const respuesta = await pedir(objeto(clave), { method: "DELETE", headers })
      if (!respuesta.ok && respuesta.status !== 404) throw new Error("No se pudo borrar la evidencia.")
    },
    async urlFirmada(clave, segundos = 120) {
      const ruta = claveEvidencia(clave).split("/").map(encodeURIComponent).join("/")
      const respuesta = await pedir(`${base}/storage/v1/object/sign/${opciones.bucket}/${ruta}`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ expiresIn: segundos }),
      })
      if (!respuesta.ok) throw new Error("No se pudo firmar la evidencia.")
      const json = await respuesta.json() as { signedURL?: string; signedUrl?: string }
      const firmada = json.signedURL || json.signedUrl || ""
      if (!firmada) throw new Error("No se pudo firmar la evidencia.")
      if (firmada.startsWith("http")) return firmada
      return `${base}/storage/v1${firmada.startsWith("/") ? "" : "/"}${firmada}`
    },
  }
}

export function almacenSinConfigurar(): AlmacenEvidencias {
  return {
    driver: "no configurado",
    async guardar() {
      throw new DomainError(MENSAJE_SIN_ALMACEN)
    },
    async leer() {
      return null
    },
    async borrar() {
      return undefined
    },
  }
}

export function obtenerAlmacenEvidencias(env: Record<string, string | undefined> = process.env): AlmacenEvidencias {
  const driver = driverEvidencias(env)
  if (driver === "supabase") {
    return almacenEvidenciasSupabase({
      url: env.SUPABASE_URL || "",
      key: env.SUPABASE_SERVICE_ROLE_KEY || "",
      bucket: env.SUPABASE_STORAGE_BUCKET?.trim() || "evidencias",
    })
  }
  if (driver === "no configurado") return almacenSinConfigurar()
  return almacenEvidenciasLocal(path.join(resolverDirectorioAdjuntos(process.cwd(), env.UPLOAD_DIR), "evidencias"))
}
