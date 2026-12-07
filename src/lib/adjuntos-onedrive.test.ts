import { readFileSync } from "node:fs"
import { afterEach, describe, expect, it } from "vitest"
import { DomainError, PermisoDenegado } from "@/lib/domain"
import { AdjuntosNoConfigurados, estadoHttpAdjunto } from "@/lib/adjuntos-errores"
import {
  MAX_ADJUNTO_BYTES,
  MENSAJE_SIN_ONEDRIVE,
  MULTIPLO_GRAPH,
  UMBRAL_SESION,
  evaluarBorrado,
  evaluarSubida,
  motivoAdjunto,
  prepararCarga,
  rangosDeCarga,
} from "@/lib/adjuntos-permitidos"
import { subirAdjuntoConProgreso } from "@/lib/enviar-adjunto"
import {
  armarRutaAdjunto,
  leerConfigOneDrive,
  olvidarTokensOneDrive,
  rutaIncluyeTarea,
  subirAOneDrive,
  type FetchGrafico,
} from "@/lib/onedrive-graph"

const base = { active: true, isAdmin: false, role: "SOLICITANTE" as const, memberships: [{ team: "MARKETING" as const, role: "AGENTE" as const }] }
const agente = { ...base, id: "ana" }
const companero = { ...base, id: "hugo" }
const lider = { ...base, id: "lider", memberships: [{ team: "MARKETING" as const, role: "LIDER" as const }] }
const admin = { ...base, id: "admin", isAdmin: true, role: "ADMINISTRADOR" as const, memberships: [] as { team: "MARKETING"; role: "LIDER" }[] }
const tarea = { team: "MARKETING", assigneeIds: ["ana"], createdById: "david" }

const envGrafico = {
  MS_TENANT_ID: "tenant-prueba",
  MS_CLIENT_ID: "client-prueba",
  MS_CLIENT_SECRET: "secreto-prueba",
  ONEDRIVE_DRIVE_ID: "drive-prueba",
  ONEDRIVE_ROOT_FOLDER: "Planer",
}

afterEach(() => olvidarTokensOneDrive())

function grafico(opciones?: { sesion?: boolean }) {
  const llamadas: { url: string; method: string; range?: string }[] = []
  const fetchImpl: FetchGrafico = async (url, init) => {
    const method = init?.method || "GET"
    const headers = new Headers(init?.headers)
    llamadas.push({ url, method, range: headers.get("content-range") || undefined })
    if (url.includes("/oauth2/v2.0/token")) {
      expect(url).not.toContain("secreto-prueba")
      return new Response(JSON.stringify({ access_token: "token-prueba", expires_in: 3600 }), { status: 200 })
    }
    if (url.includes("/users/") && url.endsWith("/drive")) {
      return new Response(JSON.stringify({ id: "drive-usuario" }), { status: 200 })
    }
    if (url.includes("createUploadSession")) {
      return new Response(JSON.stringify({ uploadUrl: "https://upload.example/sesion" }), { status: 200 })
    }
    if (url.startsWith("https://upload.example/sesion")) {
      const rango = headers.get("content-range") || ""
      const total = Number(rango.split("/")[1] || 0)
      const fin = Number(rango.split("-")[1]?.split("/")[0] || 0)
      if (fin + 1 < total) return new Response("", { status: 202 })
      return new Response(JSON.stringify({
        id: "item-grande",
        name: "pieza.pdf",
        webUrl: "https://cifes.sharepoint.com/pieza",
        size: total,
        file: { mimeType: "application/pdf" },
        parentReference: { path: "/drive/root:/Planer/Marketing/Escuela/Semana/cktarea" },
      }), { status: 200 })
    }
    if (url.includes(":/content")) {
      return new Response(JSON.stringify({
        id: "item-1",
        name: "nota.txt",
        webUrl: "https://cifes.sharepoint.com/nota",
        size: 4,
        file: { mimeType: "text/plain" },
        parentReference: { path: "/drive/root:/Planer/Marketing/Escuela/Semana/cktarea" },
      }), { status: 201 })
    }
    if (opciones?.sesion) return new Response("no", { status: 404 })
    return new Response("no", { status: 404 })
  }
  return { fetchImpl, llamadas }
}

describe("adjuntos de OneDrive", () => {
  it("la migración solo agrega columnas", () => {
    const sql = readFileSync("prisma/migrations/20261204235900_adjunto_onedrive/migration.sql", "utf8")
    expect(sql).toContain('ADD COLUMN "driveItemId"')
    expect(sql).toContain('ADD COLUMN "webUrl"')
    expect(sql.toLowerCase()).not.toContain("drop ")
    expect(sql.toLowerCase()).not.toContain("delete ")
    expect(sql.toLowerCase()).not.toContain("update ")
  })

  it("deja subir a quien edita la tarea o al administrador, y borrar a quien subió, al líder o al administrador", () => {
    expect(evaluarSubida({ actor: agente, tarea, configurado: true, nombre: "nota.txt", size: 20, mime: "text/plain" }).ok).toBe(true)
    expect(evaluarSubida({ actor: admin, tarea: { team: "DESARROLLO", assigneeIds: [], createdById: "otro" }, configurado: true, nombre: "nota.txt", size: 20, mime: "text/plain" }).ok).toBe(true)
    expect(evaluarSubida({ actor: lider, tarea, configurado: true, nombre: "nota.txt", size: 20, mime: "text/plain" }).ok).toBe(true)
    const ajeno = evaluarSubida({ actor: companero, tarea, configurado: true, nombre: "nota.txt", size: 20, mime: "text/plain" })
    expect(ajeno).toMatchObject({ ok: false, status: 403 })
    expect(evaluarBorrado({ actor: agente, tarea, subidoPorId: "ana", configurado: true, enOneDrive: true }).ok).toBe(true)
    expect(evaluarBorrado({ actor: lider, tarea, subidoPorId: "ana", configurado: true, enOneDrive: true }).ok).toBe(true)
    expect(evaluarBorrado({ actor: admin, tarea, subidoPorId: "ana", configurado: true, enOneDrive: true }).ok).toBe(true)
    expect(evaluarBorrado({ actor: companero, tarea, subidoPorId: "ana", configurado: true, enOneDrive: true })).toMatchObject({ ok: false, status: 403 })
    expect(evaluarBorrado({ actor: { ...agente, id: "camila" }, tarea: { ...tarea, assigneeIds: ["ana", "camila"] }, subidoPorId: "ana", configurado: true, enOneDrive: true })).toMatchObject({ ok: false, status: 403 })
  })

  it("acepta imágenes, pdf, markdown, texto, office y diseño, y rechaza el resto", () => {
    for (const archivo of ["foto.png", "foto.jpg", "foto.webp", "plano.svg", "guion.pdf", "nota.md", "nota.txt", "brief.docx", "numeros.xlsx", "laminas.pptx", "pieza.fig", "retoque.psd", "vector.ai", "paquete.zip"]) {
      expect(motivoAdjunto(archivo, 32, "application/octet-stream"), archivo).toBeNull()
    }
    expect(motivoAdjunto("foto.png", 32, "image/png")).toBeNull()
    expect(motivoAdjunto("nota.md", 32, "text/markdown")).toBeNull()
    expect(motivoAdjunto("virus.exe", 32, "application/octet-stream")).toMatch(/no está permitido/)
    expect(motivoAdjunto("correo.eml", 32, "message/rfc822")).toMatch(/no está permitido/)
    expect(motivoAdjunto("toma.mp4", 32, "video/mp4")).toMatch(/no está permitido/)
    expect(motivoAdjunto("foto.png", 32, "text/html")).toMatch(/no está permitido/)
    expect(motivoAdjunto("vacio.txt", 0, "text/plain")).toMatch(/vacío/)
  })

  it("corta en 250 MB y usa sesión solo por encima de 4 MB", () => {
    expect(motivoAdjunto("guion.pdf", MAX_ADJUNTO_BYTES, "application/pdf")).toBeNull()
    expect(motivoAdjunto("guion.pdf", MAX_ADJUNTO_BYTES + 1, "application/pdf")).toMatch(/250 MB/)
    expect(prepararCarga("guion.pdf", UMBRAL_SESION, "application/pdf")).toEqual({ modo: "simple" })
    expect(prepararCarga("guion.pdf", UMBRAL_SESION + 1, "application/pdf")).toEqual({ modo: "sesion" })
    const total = UMBRAL_SESION + 1
    const rangos = rangosDeCarga(total)
    expect(rangos.length).toBeGreaterThan(1)
    expect(rangos.at(-1)?.fin).toBe(total - 1)
    for (const rango of rangos.slice(0, -1)) {
      expect((rango.fin - rango.inicio + 1) % MULTIPLO_GRAPH).toBe(0)
    }
    const decision = evaluarSubida({ actor: agente, tarea, configurado: true, nombre: "guion.pdf", size: MAX_ADJUNTO_BYTES + 1, mime: "application/pdf" })
    expect(decision).toMatchObject({ ok: false, status: 400 })
  })

  it("arma la ruta Equipo/Proyecto/Entregable/Tarea y usa Planer si no hay carpeta", () => {
    expect(leerConfigOneDrive({})).toBeNull()
    expect(leerConfigOneDrive({ MS_TENANT_ID: "t", MS_CLIENT_ID: "c", MS_CLIENT_SECRET: "s" })).toBeNull()
    expect(leerConfigOneDrive({ ...envGrafico, ONEDRIVE_ROOT_FOLDER: undefined })?.root).toBe("Planer")
    expect(armarRutaAdjunto({
      root: "Planer",
      equipo: "Marketing",
      proyecto: "Escuela CIFES",
      entregable: "Semana 1",
      tareaId: "cktarea",
      archivo: "foto final.png",
    })).toBe("Planer/Marketing/Escuela CIFES/Semana 1/cktarea/foto final.png")
    expect(rutaIncluyeTarea("/drive/root:/Planer/Marketing/Escuela/cktarea", "cktarea")).toBe(true)
    expect(rutaIncluyeTarea("/drive/root:/Planer/Marketing/Otra/ckotro", "cktarea")).toBe(false)
  })

  it("sin variables no llama a Graph y responde 503, no 500", async () => {
    const { fetchImpl, llamadas } = grafico()
    await expect(subirAOneDrive({
      ruta: "Planer/Marketing/Escuela/Semana/cktarea/nota.txt",
      nombre: "nota.txt",
      mime: "text/plain",
      bytes: Buffer.from("hola"),
      env: {},
      fetchImpl,
    })).rejects.toBeInstanceOf(AdjuntosNoConfigurados)
    expect(llamadas).toHaveLength(0)
    expect(estadoHttpAdjunto(new AdjuntosNoConfigurados())).toEqual({ status: 503, error: MENSAJE_SIN_ONEDRIVE })
    expect(estadoHttpAdjunto(new PermisoDenegado("No puede adjuntar archivos a esta tarea.")).status).toBe(403)
    expect(estadoHttpAdjunto(new DomainError("Ese tipo de archivo no está permitido.")).status).toBe(400)
    expect(estadoHttpAdjunto(new Error("fallo interno")).status).toBe(502)
    expect([400, 403, 502, 503]).not.toContain(500)
  })

  it("sube un archivo chico con PUT y uno de más de 4 MB con sesión", async () => {
    const chico = grafico()
    const item = await subirAOneDrive({
      ruta: "Planer/Marketing/Escuela CIFES/Semana 1/cktarea/nota.txt",
      nombre: "nota.txt",
      mime: "text/plain",
      bytes: Buffer.from("hola"),
      env: envGrafico,
      fetchImpl: chico.fetchImpl,
    })
    expect(item).toMatchObject({ id: "item-1", webUrl: "https://cifes.sharepoint.com/nota", name: "nota.txt" })
    expect(chico.llamadas.some((llamada) => llamada.url.includes("createUploadSession"))).toBe(false)
    expect(chico.llamadas.some((llamada) => llamada.method === "PUT" && llamada.url.includes(":/content"))).toBe(true)
    expect(chico.llamadas.some((llamada) => llamada.url.includes("/drives/drive-prueba/root:/Planer/Marketing/"))).toBe(true)
    const secretoEnGraph = chico.llamadas.filter((llamada) => !llamada.url.includes("login.microsoftonline.com")).some((llamada) => llamada.url.includes("secreto-prueba"))
    expect(secretoEnGraph).toBe(false)

    olvidarTokensOneDrive()
    const grande = grafico({ sesion: true })
    const pesado = await subirAOneDrive({
      ruta: "Planer/Marketing/Escuela/Semana/cktarea/pieza.pdf",
      nombre: "pieza.pdf",
      mime: "application/pdf",
      bytes: Buffer.alloc(UMBRAL_SESION + 1, 1),
      env: { ...envGrafico, ONEDRIVE_DRIVE_ID: "", ONEDRIVE_USER: "ana.ejemplo@cifes.edu.co" },
      fetchImpl: grande.fetchImpl,
    })
    expect(pesado.id).toBe("item-grande")
    expect(grande.llamadas.some((llamada) => llamada.url.includes("/users/ana.ejemplo%40cifes.edu.co/drive"))).toBe(true)
    expect(grande.llamadas.some((llamada) => llamada.url.includes("createUploadSession"))).toBe(true)
    const partes = grande.llamadas.filter((llamada) => llamada.url.startsWith("https://upload.example/sesion"))
    expect(partes.length).toBeGreaterThan(1)
    expect(partes[0]?.range).toMatch(/^bytes 0-/)
    expect(partes.at(-1)?.range).toMatch(new RegExp(`/${UMBRAL_SESION + 1}$`))
  })

  it("el navegador pide sesión, manda los fragmentos y registra el archivo", async () => {
    const llamadas: { url: string; method: string; body?: string; range?: string }[] = []
    const fetchImpl: FetchGrafico = async (url, init) => {
      const method = init?.method || "GET"
      const headers = new Headers(init?.headers)
      const body = typeof init?.body === "string" ? init.body : ""
      llamadas.push({ url, method, body, range: headers.get("content-range") || undefined })
      if (body.includes("\"iniciar\":true")) return new Response(JSON.stringify({ uploadUrl: "https://upload.example/sesion" }), { status: 200 })
      if (url.startsWith("https://upload.example/sesion")) {
        return new Response(JSON.stringify({ id: "item-navegador" }), { status: 201 })
      }
      if (body.includes("\"completar\":true")) {
        return new Response(JSON.stringify({
          evidencia: { id: "adj-1", nombre: "nota.txt", mime: "text/plain", size: 25, subidoPorId: "ana", subidoPor: "Ana", createdAt: "2026-12-04T00:00:00.000Z", webUrl: "https://cifes.sharepoint.com/nota", driveItemId: "item-navegador", eml: null },
        }), { status: 200 })
      }
      return new Response("{}", { status: 404 })
    }
    const evidencia = await subirAdjuntoConProgreso({
      url: "/api/plan/tareas/cktarea/evidencias",
      archivo: new File([new Uint8Array(25)], "nota.txt", { type: "text/plain" }),
      nombre: "nota.txt",
      mime: "text/plain",
      umbral: 10,
      fetchImpl,
    })
    expect(evidencia.driveItemId).toBe("item-navegador")
    expect(llamadas[0]?.body).toContain("\"iniciar\":true")
    expect(llamadas.some((llamada) => llamada.range === "bytes 0-24/25")).toBe(true)
    expect(llamadas.some((llamada) => (llamada.body ?? "").includes("\"completar\":true") && (llamada.body ?? "").includes("item-navegador"))).toBe(true)
  })
})
