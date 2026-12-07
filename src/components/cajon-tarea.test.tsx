/**
 * @vitest-environment happy-dom
 */
import { useEffect } from "react"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi, type Mock } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/plan",
}))

vi.mock("@/server/tareas-texto-actions", () => ({
  proponerTareasTextoAction: vi.fn(),
  crearTareasTextoAction: vi.fn(),
}))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock("@/server/papelera-actions", () => ({
  prepararBorradoAction: vi.fn(),
  eliminarPapeleraAction: vi.fn(),
  restaurarPapeleraAction: vi.fn(),
  purgarPapeleraAction: vi.fn(),
}))
vi.mock("@/server/plan-actions", () => ({
  leerTareaAction: vi.fn(),
  guardarCeldaAction: vi.fn(),
  crearObservacionAction: vi.fn(),
  crearEnlaceAction: vi.fn(),
  eliminarObservacionAction: vi.fn(),
  eliminarEnlaceAction: vi.fn(),
  eliminarEvidenciaAction: vi.fn(),
}))

import { EnlaceTarea, useCajon } from "@/components/enlace-tarea"
import { CajonTarea, RestaurarScroll } from "@/components/cajon-tarea"
import { CLAVE_ORIGEN } from "@/lib/cajon-tarea"
import type { TareaVista } from "@/components/tarea-detalle"
import { leerTareaAction } from "@/server/plan-actions"

const leerTarea = leerTareaAction as unknown as Mock

afterEach(() => {
  cleanup()
  window.history.replaceState({}, "", "/plan?q=color")
  sessionStorage.clear()
  leerTarea.mockReset()
})

function tarea(id: string, titulo: string): TareaVista {
  return {
    id,
    titulo,
    proyectoId: "p1",
    proyecto: "Escuela de ejemplo",
    entregableId: null,
    entregable: null,
    estado: "PENDIENTE",
    responsableId: null,
    responsable: "Sin asignar",
    inicio: null,
    fin: null,
    criterio: "",
    puedeEditar: false,
    creadaEl: "2026-12-01T12:00:00.000Z",
    creadaPor: "Ana",
    observaciones: [],
    enlaces: [],
    evidencias: [],
    historial: [],
    responsables: [],
  }
}

function Lista() {
  const cajon = useCajon()
  useEffect(() => { cajon?.registrar(["t1", "t2"]) }, [cajon])
  return (
    <>
      <EnlaceTarea id="t1">Primera</EnlaceTarea>
      <EnlaceTarea id="t2">Segunda</EnlaceTarea>
    </>
  )
}

describe("cajón sobre la lista", () => {
  it("abre con la url, cierra con Escape y conserva el scroll", async () => {
    leerTarea.mockImplementation(async (id: string) => ({ ok: true, tarea: tarea(id, id === "t2" ? "Segunda" : "Primera") }))
    window.history.replaceState({}, "", "/plan?q=color")
    render(
      <main>
        <CajonTarea actorId="u1">
          <Lista />
        </CajonTarea>
      </main>,
    )
    const main = document.querySelector("main") as HTMLElement
    main.scrollTop = 240
    fireEvent.click(screen.getByRole("link", { name: "Primera" }))
    expect(window.location.search).toContain("tarea=t1")
    expect(window.location.search).toContain("q=color")
    expect(await screen.findByRole("dialog", { name: "Primera" })).toBeTruthy()
    expect(main.scrollTop).toBe(240)
    fireEvent.keyDown(window, { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(window.location.search).not.toContain("tarea=")
    expect(window.location.search).toContain("q=color")
    expect(main.scrollTop).toBe(240)
  })

  it("el botón atrás cierra el cajón y las flechas cambian de tarea", async () => {
    leerTarea.mockImplementation(async (id: string) => ({ ok: true, tarea: tarea(id, id === "t2" ? "Segunda" : "Primera") }))
    window.history.replaceState({}, "", "/plan?q=color")
    render(
      <CajonTarea actorId="u1">
        <Lista />
      </CajonTarea>,
    )
    fireEvent.click(screen.getByRole("link", { name: "Primera" }))
    expect(await screen.findByRole("dialog", { name: "Primera" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Tarea siguiente" }))
    expect(await screen.findByRole("dialog", { name: "Segunda" })).toBeTruthy()
    expect(window.location.search).toContain("tarea=t2")
    window.history.back()
    await waitFor(() => expect(window.location.search).not.toContain("tarea="))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("restaura el scroll al volver a la lista", () => {
    sessionStorage.setItem(CLAVE_ORIGEN, JSON.stringify({ href: "/plan?q=color", scroll: 180 }))
    render(<main><RestaurarScroll /></main>)
    expect((document.querySelector("main") as HTMLElement).scrollTop).toBe(180)
    expect(sessionStorage.getItem(CLAVE_ORIGEN)).toBeNull()
  })
})
