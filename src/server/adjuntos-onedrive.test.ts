import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { PermisoDenegado } from "@/lib/domain"
import { toActor } from "@/lib/actor"
import { AdjuntosNoConfigurados } from "@/lib/adjuntos-errores"
import { MENSAJE_SIN_ONEDRIVE } from "@/lib/adjuntos-permitidos"
import { olvidarTokensOneDrive } from "@/lib/onedrive-graph"
import { obtenerTareaDetalle } from "@/server/plan-trabajo"
import { eliminarAdjuntoOneDrive, exigirPermisoAdjunto, subirAdjuntoOneDrive } from "@/server/adjuntos-onedrive"

const SUFIJO = ".onedrive@cifes.edu.co"
const CLAVES = ["MS_TENANT_ID", "MS_CLIENT_ID", "MS_CLIENT_SECRET", "ONEDRIVE_DRIVE_ID", "ONEDRIVE_USER", "ONEDRIVE_ROOT_FOLDER"] as const

async function persona(nombre: string, rol: "LIDER" | "AGENTE" | "ADMIN") {
  const area = await prisma.area.create({ data: { name: `OneDrive ${nombre} ${Date.now()}` } })
  const user = await prisma.user.create({
    data: {
      name: nombre,
      email: `${nombre.toLowerCase().replaceAll(" ", ".")}${SUFIJO}`,
      role: rol === "ADMIN" ? "ADMINISTRADOR" : "SOLICITANTE",
      areaId: area.id,
      ...(rol === "ADMIN" ? {} : { areaRoles: { create: [{ team: "MARKETING", role: rol }] } }),
    },
    include: { areaRoles: true },
  })
  return { actor: toActor(user), id: user.id }
}

async function escenario() {
  const lider = await persona("Líder OneDrive", "LIDER")
  const agente = await persona("Agente OneDrive", "AGENTE")
  const companero = await persona("Compañero OneDrive", "AGENTE")
  const admin = await persona("Admin OneDrive", "ADMIN")
  const empresa = await prisma.empresa.create({ data: { name: `Empresa onedrive ${Date.now()}` } })
  const proyecto = await prisma.proyecto.create({
    data: { name: "Escuela de adjuntos", team: "MARKETING", empresaId: empresa.id, leaderId: lider.id, startsAt: new Date("2026-12-01"), targetAt: new Date("2026-12-31") },
  })
  const entregable = await prisma.entregable.create({ data: { proyectoId: proyecto.id, nombre: "Semana de prueba" } })
  const tarea = await prisma.tarea.create({
    data: { title: "Publicar la pieza", projectId: proyecto.id, entregableId: entregable.id, createdById: agente.id, assigneeId: agente.id, status: "PENDIENTE" },
  })
  return { lider, agente, companero, admin, tarea }
}

function activarOneDrive() {
  const previo = Object.fromEntries(CLAVES.map((clave) => [clave, process.env[clave]]))
  process.env.MS_TENANT_ID = "tenant-prueba"
  process.env.MS_CLIENT_ID = "client-prueba"
  process.env.MS_CLIENT_SECRET = "secreto-prueba"
  process.env.ONEDRIVE_DRIVE_ID = "drive-prueba"
  delete process.env.ONEDRIVE_USER
  process.env.ONEDRIVE_ROOT_FOLDER = "Planer"
  olvidarTokensOneDrive()
  return () => {
    for (const clave of CLAVES) {
      if (previo[clave] === undefined) delete process.env[clave]
      else process.env[clave] = previo[clave]
    }
    olvidarTokensOneDrive()
  }
}

function mockGraph() {
  const original = globalThis.fetch
  const llamadas: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    llamadas.push(`${init?.method || "GET"} ${url}`)
    if (url.includes("/oauth2/v2.0/token")) {
      return new Response(JSON.stringify({ access_token: "token-prueba", expires_in: 3600 }), { status: 200 })
    }
    if (url.includes(":/content")) {
      return new Response(JSON.stringify({
        id: "item-db",
        name: "nota.txt",
        webUrl: "https://cifes.sharepoint.com/nota",
        size: 4,
        file: { mimeType: "text/plain" },
        parentReference: { path: "/drive/root:/Planer/Marketing/Escuela de adjuntos/Semana de prueba/tarea" },
      }), { status: 201 })
    }
    if ((init?.method || "GET") === "DELETE") return new Response(null, { status: 204 })
    return new Response("no", { status: 404 })
  }) as typeof fetch
  return {
    llamadas,
    restaurar() { globalThis.fetch = original },
  }
}

beforeEach(async () => {
  await prisma.tareaAdjunto.deleteMany({ where: { tarea: { createdBy: { email: { endsWith: SUFIJO } } } } })
  await prisma.tarea.deleteMany({ where: { createdBy: { email: { endsWith: SUFIJO } } } })
  await prisma.entregable.deleteMany({ where: { proyecto: { leader: { email: { endsWith: SUFIJO } } } } })
  await prisma.proyecto.deleteMany({ where: { leader: { email: { endsWith: SUFIJO } } } })
  await prisma.areaRole.deleteMany({ where: { user: { email: { endsWith: SUFIJO } } } })
  await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
  await prisma.empresa.deleteMany({ where: { name: { startsWith: "Empresa onedrive" } } })
  await prisma.area.deleteMany({ where: { name: { startsWith: "OneDrive " } } })
})

afterEach(() => olvidarTokensOneDrive())

afterAll(async () => {
  await prisma.$disconnect()
})

describe("adjuntos de la tarea en OneDrive", () => {
  it("sin variables no sube y no responde como error interno", async () => {
    const { agente, tarea } = await escenario()
    await expect(exigirPermisoAdjunto(agente.actor, tarea.id)).rejects.toBeInstanceOf(AdjuntosNoConfigurados)
    await expect(subirAdjuntoOneDrive(agente.actor, { tareaId: tarea.id, nombre: "nota.txt", mime: "text/plain", bytes: Buffer.from("hola") })).rejects.toThrow(MENSAJE_SIN_ONEDRIVE)
    expect(await prisma.tareaAdjunto.count({ where: { tareaId: tarea.id } })).toBe(0)
    const detalle = await obtenerTareaDetalle(agente.actor, tarea.id)
    expect(detalle?.adjuntos).toBe("no configurado")
  })

  it("rechaza a quien no edita la tarea, un tipo prohibido y guarda metadatos de Graph", async () => {
    const { lider, agente, companero, admin, tarea } = await escenario()
    const restaurarEnv = activarOneDrive()
    const red = mockGraph()
    try {
      await expect(subirAdjuntoOneDrive(companero.actor, { tareaId: tarea.id, nombre: "nota.txt", mime: "text/plain", bytes: Buffer.from("hola") })).rejects.toBeInstanceOf(PermisoDenegado)
      await expect(subirAdjuntoOneDrive(agente.actor, { tareaId: tarea.id, nombre: "virus.exe", mime: "application/octet-stream", bytes: Buffer.from("x") })).rejects.toThrow(/no está permitido/)
      expect(red.llamadas.some((llamada) => llamada.includes("graph.microsoft.com"))).toBe(false)
      const evidencia = await subirAdjuntoOneDrive(agente.actor, { tareaId: tarea.id, nombre: "nota.txt", mime: "text/plain", bytes: Buffer.from("hola") })
      expect(evidencia).toMatchObject({
        nombre: "nota.txt",
        mime: "text/plain",
        size: 4,
        subidoPorId: agente.id,
        driveItemId: "item-db",
        webUrl: "https://cifes.sharepoint.com/nota",
      })
      const fila = await prisma.tareaAdjunto.findUniqueOrThrow({ where: { id: evidencia.id } })
      expect(fila.path).toContain("Planer/Marketing/Escuela de adjuntos/Semana de prueba/")
      expect(fila.path).toContain(tarea.id)
      expect(fila.createdAt).toBeInstanceOf(Date)
      const detalle = await obtenerTareaDetalle(agente.actor, tarea.id)
      expect(detalle?.adjuntos).toBe("onedrive")
      expect(detalle?.evidencias[0]).toMatchObject({ driveItemId: "item-db", webUrl: "https://cifes.sharepoint.com/nota", puedeBorrar: true })
      await expect(eliminarAdjuntoOneDrive(companero.actor, tarea.id, evidencia.id)).rejects.toBeInstanceOf(PermisoDenegado)
      await eliminarAdjuntoOneDrive(lider.actor, tarea.id, evidencia.id)
      expect(red.llamadas.some((llamada) => llamada.startsWith("DELETE "))).toBe(true)
      expect(await prisma.tareaAdjunto.count({ where: { id: evidencia.id } })).toBe(0)
      const otra = await subirAdjuntoOneDrive(admin.actor, { tareaId: tarea.id, nombre: "nota.txt", mime: "text/plain", bytes: Buffer.from("hola") })
      expect(otra.subidoPorId).toBe(admin.id)
      await eliminarAdjuntoOneDrive(admin.actor, tarea.id, otra.id)
    } finally {
      red.restaurar()
      restaurarEnv()
    }
  })
})
