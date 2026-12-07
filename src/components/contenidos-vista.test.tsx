/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ContenidosVista } from "@/components/contenidos-vista"
import type { FilaContenido } from "@/lib/contenidos"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/server/plan-actions", () => ({ guardarCeldaAction: vi.fn(), guardarLinkVideoAction: vi.fn() }))
vi.mock("@/server/contenidos-acciones", () => ({
  crearPiezaContenidoAction: vi.fn(async () => ({ ok: true, pieza: { tareaId: "nueva", proyectoId: "p1", codigo: "C1", titulo: "Pieza nueva", frente: "ESCUELA_CIFES", tipo: "Video", canal: "", formato: "", fechaEntrega: "2026-12-01", fechaPublicacion: null, semana: "", estado: "PENDIENTE", responsableId: "u1", responsable: "Ana Ejemplo", puedeEditar: true, puedeGestionar: true, creadoPorId: "u1", videosPorDia: 3, observaciones: [], enlaces: [], criterioAceptacion: "", adjuntos: 0, linkVideo: "" } })),
  renombrarPiezaAction: vi.fn(async () => ({ ok: true, titulo: "Clase lista" })),
  moverPiezaAction: vi.fn(async () => ({ ok: true, fecha: "2026-12-02" })),
  reasignarPiezaAction: vi.fn(async () => ({ ok: true, responsableId: "u1", responsable: "Ana Ejemplo" })),
  archivarPiezaAction: vi.fn(async () => ({ ok: true })),
  restaurarPiezaAction: vi.fn(async () => ({ ok: true })),
}))

function pieza(parcial: Partial<FilaContenido> & Pick<FilaContenido, "tareaId" | "codigo" | "titulo" | "fechaEntrega" | "responsable">): FilaContenido {
  return {
    proyectoId: "p1",
    frente: "ESCUELA_CIFES",
    tipo: "Video",
    canal: "Instagram",
    formato: "",
    fechaPublicacion: null,
    semana: "",
    estado: "PENDIENTE",
    responsableId: "u1",
    puedeEditar: true,
    videosPorDia: 3,
    observaciones: [],
    enlaces: [],
    criterioAceptacion: "",
    ...parcial,
  }
}

describe("vista de contenidos", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-12-01T15:00:00.000Z"))
  })
  afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers() })

  it("abre la semana con piezas y muestra tarjetas y el día", () => {
    localStorage.clear()
    render(
      <ContenidosVista
        actorId="u1"
        responsables={[{ id: "u1", name: "Ana Ejemplo", teams: ["MARKETING"] }]}
        filas={[
          pieza({ tareaId: "t1", codigo: "ZZ-1", titulo: "Pieza de la escuela", fechaEntrega: "2026-12-01", responsable: "Ana Ejemplo", responsableId: "u1" }),
          pieza({ tareaId: "t2", codigo: "ZZ-2", titulo: "Pieza de Valeria", fechaEntrega: "2026-12-02", responsable: "Valeria", responsableId: null, invitacionPendiente: true, responsablePendienteEmail: "valeria@cifes.edu.co" }),
        ]}
      />,
    )
    expect(screen.getByRole("heading", { name: /Plan de contenidos/ }).textContent).toMatch(/diciembre/i)
    expect(screen.getByTestId("tarjeta-u1").textContent).toMatch(/0\/3/)
    expect(screen.getByTestId("tarjeta-u1").textContent).toMatch(/hoy/)
    expect(screen.getByTestId("tarjeta-valeria@cifes.edu.co").textContent).toMatch(/invitación pendiente/)
    expect(screen.getByTestId("calendario-contenidos")).toBeTruthy()
    expect(screen.getByTestId("pieza-ZZ-1").textContent).toMatch(/sin evidencia/)
    expect(screen.getByRole("button", { name: "Marcar hecha ZZ-1" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Marcar hecha ZZ-1" }))
    expect(screen.getByText("Pega el link del video como evidencia")).toBeTruthy()
    expect(screen.getByRole("link", { name: "Pieza de la escuela" }).getAttribute("title")).toBe("Pieza de la escuela")
    expect(screen.getByRole("button", { name: "Expandir domingo" })).toBeTruthy()
    expect(screen.getByTestId("popover-link-ZZ-1").className).toContain("min-w-[320px]")
    expect(screen.getByTestId("filtro-evidencia")).toBeTruthy()
    expect(screen.getByTestId("resumen-semana").textContent).toMatch(/Hechas/)
    fireEvent.click(screen.getByRole("button", { name: "Lista" }))
    expect(screen.queryByTestId("calendario-contenidos")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Marcar hecha ZZ-2" }))
    expect(screen.getAllByText("Pega el link del video como evidencia").length).toBeGreaterThan(0)
  })

  it("suma una pieza con Enter y renombra el título", async () => {
    const { crearPiezaContenidoAction, renombrarPiezaAction } = await import("@/server/contenidos-acciones")
    render(
      <ContenidosVista
        actorId="u1"
        proyectoId="p1"
        puedeAgregar
        responsables={[{ id: "u1", name: "Ana Ejemplo", teams: ["MARKETING"] }]}
        filas={[pieza({ tareaId: "t1", codigo: "ZZ-1", titulo: "Pieza de la escuela", fechaEntrega: "2026-12-01", responsable: "Ana Ejemplo", responsableId: "u1", puedeGestionar: true })]}
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: "Agregar pieza el 2026-12-01" }))
    fireEvent.change(screen.getByLabelText("Nueva pieza el 2026-12-01"), { target: { value: "Clase nueva" } })
    fireEvent.keyDown(screen.getByLabelText("Nueva pieza el 2026-12-01"), { key: "Enter" })
    expect(crearPiezaContenidoAction).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Clase nueva", fecha: "2026-12-01", proyectoId: "p1" }))
    fireEvent.click(screen.getByRole("button", { name: "Pieza de la escuela" }))
    fireEvent.change(screen.getByLabelText("Renombrar ZZ-1"), { target: { value: "Clase lista" } })
    fireEvent.keyDown(screen.getByLabelText("Renombrar ZZ-1"), { key: "Enter" })
    expect(renombrarPiezaAction).toHaveBeenCalledWith({ tareaId: "t1", titulo: "Clase lista" })
  })

  it("en otra semana el anillo cuenta esa semana y no el día", () => {
    localStorage.clear()
    render(
      <ContenidosVista
        actorId="u1"
        responsables={[{ id: "u1", name: "Ana Ejemplo", teams: ["MARKETING"] }]}
        filas={[pieza({ tareaId: "t9", codigo: "ZZ-9", titulo: "Pieza vieja", fechaEntrega: "2020-01-08", responsable: "Ana Ejemplo", responsableId: "u1" })]}
      />,
    )
    expect(screen.getByTestId("tarjeta-u1").textContent).toMatch(/semana 0\/18/)
    expect(screen.getByTestId("tarjeta-u1").textContent).not.toMatch(/hoy/)
  })
})
