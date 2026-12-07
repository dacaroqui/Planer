import { beforeEach, describe, expect, it, vi } from "vitest"
import { PermisoDenegado } from "@/lib/domain"

const requireActor = vi.hoisted(() => vi.fn())
const responderPapelera = vi.hoisted(() => vi.fn())

vi.mock("@/server/session", () => ({ requireActor }))
vi.mock("@/server/papelera", () => ({ responderPapelera }))

import { POST } from "@/app/api/papelera/route"
import { prepararBorradoAction } from "@/server/papelera-actions"

function pedir() {
  return new Request("http://local/api/papelera", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accion: "eliminar", tipo: "proyecto", id: "p1" }),
  })
}

function redirectLogin() {
  const error = new Error("NEXT_REDIRECT") as Error & { digest: string }
  error.digest = "NEXT_REDIRECT;replace;/login;307;"
  return error
}

function noEncontrado() {
  const error = new Error("NEXT_NOT_FOUND") as Error & { digest: string }
  error.digest = "NEXT_HTTP_ERROR_FALLBACK;404"
  return error
}

const admin = { id: "admin", active: true, isAdmin: true, role: "ADMINISTRADOR", memberships: [] }

beforeEach(() => {
  requireActor.mockReset()
  responderPapelera.mockReset()
})

describe("POST /api/papelera", () => {
  it("responde 401 sin sesión, 403 si no es admin y 200 si lo es", async () => {
    requireActor.mockRejectedValue(redirectLogin())
    const anonimo = await POST(pedir())
    expect(anonimo.status).toBe(401)
    expect(await anonimo.json()).toEqual({ error: "Debe iniciar sesión." })

    requireActor.mockResolvedValue({ id: "lider", active: true, isAdmin: false, role: "LIDER", memberships: [] })
    responderPapelera.mockRejectedValue(new PermisoDenegado("Solo un administrador puede eliminar proyectos y entregables."))
    const ajeno = await POST(pedir())
    expect(ajeno.status).toBe(403)

    requireActor.mockResolvedValue(admin)
    responderPapelera.mockResolvedValue({ status: 200, cuerpo: { ok: true } })
    const propio = await POST(pedir())
    expect(propio.status).toBe(200)
    expect(await propio.json()).toEqual({ ok: true })
  })

  it("vuelve a lanzar un not-found y el redirect de la acción", async () => {
    requireActor.mockRejectedValue(noEncontrado())
    await expect(POST(pedir())).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" })

    requireActor.mockRejectedValue(redirectLogin())
    await expect(prepararBorradoAction({ tipo: "proyecto", id: "p1" })).rejects.toMatchObject({ digest: "NEXT_REDIRECT;replace;/login;307;" })
  })
})
