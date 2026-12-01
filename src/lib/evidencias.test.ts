import { describe, expect, it } from "vitest"
import { cabecerasEml, motivoEvidencia, puedeBorrarEvidencia } from "@/lib/evidencias"
import { almacenEvidenciasLocal, almacenEvidenciasSupabase, claveEvidencia, driverEvidencias, MENSAJE_SIN_ALMACEN, obtenerAlmacenEvidencias } from "@/lib/evidencias-almacen"
import { mkdtemp, rm } from "node:fs/promises"
import { existsSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { diferenciasTarea, fotoTarea, textoHistorial } from "@/lib/tarea-historial"

describe("evidencias", () => {
  it("acepta imagen, pdf, video, office y correo, y corta en 10 MB", () => {
    expect(motivoEvidencia("pieza.png", 20, "image/png")).toBeNull()
    expect(motivoEvidencia("guion.pdf", 20, "application/pdf")).toBeNull()
    expect(motivoEvidencia("toma.mp4", 20, "video/mp4")).toBeNull()
    expect(motivoEvidencia("brief.docx", 20, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBeNull()
    expect(motivoEvidencia("correo.eml", 20, "message/rfc822")).toBeNull()
    expect(motivoEvidencia("correo.msg", 20, "application/vnd.ms-outlook")).toBeNull()
    expect(motivoEvidencia("grande.pdf", 10 * 1024 * 1024 + 1, "application/pdf")).toMatch(/10 MB/)
    expect(motivoEvidencia("virus.exe", 20, "application/octet-stream")).toMatch(/no está permitido/)
  })

  it("lee De, Asunto y Fecha de un eml", () => {
    const texto = "From: Ana Ejemplo <ana.ejemplo@cifes.edu.co>\r\nSubject: Pieza lista\r\nDate: Mon, 30 Nov 2026 15:00:00 -0500\r\n\r\nCuerpo"
    expect(cabecerasEml(texto)).toEqual({
      de: "Ana Ejemplo <ana.ejemplo@cifes.edu.co>",
      asunto: "Pieza lista",
      fecha: "Mon, 30 Nov 2026 15:00:00 -0500",
    })
  })

  it("deja borrar al autor o a quien edita el plan", () => {
    expect(puedeBorrarEvidencia("a", "a", false)).toBe(true)
    expect(puedeBorrarEvidencia("b", "a", true)).toBe(true)
    expect(puedeBorrarEvidencia("b", "a", false)).toBe(false)
  })

  it("usa disco si no hay Supabase y firma una URL privada", async () => {
    expect(driverEvidencias({})).toBe("local")
    expect(driverEvidencias({ VERCEL: "1" })).toBe("no configurado")
    expect(driverEvidencias({ VERCEL: "1", SUPABASE_URL: "https://demo.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "secreto" })).toBe("supabase")
    expect(driverEvidencias({ SUPABASE_URL: "https://demo.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "secreto" })).toBe("supabase")
    expect(() => claveEvidencia("../secreto")).toThrow(/inválida/)
    const directorio = await mkdtemp(path.join(os.tmpdir(), "evidencias-"))
    try {
      const local = almacenEvidenciasLocal(directorio)
      await local.guardar("t1/nota.txt", Buffer.from("hola"), "text/plain")
      expect((await local.leer("t1/nota.txt"))?.toString()).toBe("hola")
    } finally {
      await rm(directorio, { recursive: true, force: true })
    }
    const llamadas: { url: string; method?: string }[] = []
    const remoto = almacenEvidenciasSupabase({
      url: "https://demo.supabase.co",
      key: "secreto",
      bucket: "evidencias",
      fetchImpl: async (entrada, init) => {
        const url = String(entrada)
        llamadas.push({ url, method: init?.method })
        if (url.includes("/object/sign/")) {
          return new Response(JSON.stringify({ signedURL: "/object/sign/evidencias/t1/nota.txt?token=abc" }), { status: 200 })
        }
        return new Response("ok", { status: 200 })
      },
    })
    await remoto.guardar("t1/nota.txt", Buffer.from("hola"), "text/plain")
    expect(await remoto.urlFirmada?.("t1/nota.txt")).toBe("https://demo.supabase.co/storage/v1/object/sign/evidencias/t1/nota.txt?token=abc")
    expect(llamadas[0]?.url).toContain("/storage/v1/object/evidencias/t1/nota.txt")
    expect(llamadas[0]?.method).toBe("POST")
  })

  it("en Vercel sin Supabase no toca el disco y rechaza la subida", async () => {
    const directorio = path.join(os.tmpdir(), `evidencias-vercel-${Date.now()}`)
    const almacen = obtenerAlmacenEvidencias({ VERCEL: "1", UPLOAD_DIR: directorio })
    expect(almacen.driver).toBe("no configurado")
    await expect(almacen.guardar("t1/nota.txt", Buffer.from("hola"), "text/plain")).rejects.toThrow(MENSAJE_SIN_ALMACEN)
    expect(await almacen.leer("t1/nota.txt")).toBeNull()
    expect(existsSync(directorio)).toBe(false)
  })

  it("registra solo los campos que cambiaron", () => {
    const antes = fotoTarea({ title: "Pieza", status: "PENDIENTE", responsable: "Ana", fechaInicio: null, dueDate: null, entregable: null, criterioAceptacion: "" })
    const despues = fotoTarea({ title: "Pieza nueva", status: "EN_CURSO", responsable: "Ana", fechaInicio: null, dueDate: new Date("2026-12-16T17:00:00.000Z"), entregable: "Semana 1", criterioAceptacion: "Se publica" })
    const cambios = diferenciasTarea(antes, despues)
    expect(cambios.map((item) => item.campo)).toEqual(["titulo", "estado", "dueDate", "entregable", "criterio"])
    const conOperacion = fotoTarea({ title: "Pieza nueva", status: "EN_CURSO", responsable: "Ana", fechaInicio: null, dueDate: new Date("2026-12-16T17:00:00.000Z"), entregable: "Semana 1", criterioAceptacion: "Se publica", kpiOperacion: "Publicar 3 piezas" })
    expect(diferenciasTarea(despues, conOperacion).map((item) => item.campo)).toEqual(["kpiOperacion"])
    expect(textoHistorial("estado", "Pendiente", "En curso")).toMatch(/Pendiente/)
    expect(textoHistorial("creacion", "", "Pieza")).toMatch(/Creó la tarea/)
  })
})
