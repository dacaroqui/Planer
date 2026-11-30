/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ContenidosVista } from "@/components/contenidos-vista"
import type { FilaContenido } from "@/lib/contenidos"

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }))
vi.mock("@/server/plan-actions", () => ({ guardarCeldaAction: vi.fn(), guardarLinkVideoAction: vi.fn() }))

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
  it("abre la semana con piezas y muestra tarjetas y el día", () => {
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
    expect(screen.getByTestId("tarjeta-u1").textContent).toMatch(/Hoy 0\/3 videos/)
    expect(screen.getByTestId("tarjeta-valeria@cifes.edu.co").textContent).toMatch(/invitación pendiente/)
    expect(screen.getByTestId("pieza-ZZ-1")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Marcar hecha ZZ-1" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Marcar hecha ZZ-1" }))
    expect(screen.getByText("Pega el link del video como evidencia")).toBeTruthy()
    expect(screen.getByLabelText("Link del video de ZZ-1")).toBeTruthy()
    expect(screen.getByTestId("filtro-evidencia")).toBeTruthy()
  })
})
