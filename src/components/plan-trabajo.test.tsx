/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), back: vi.fn() }),
  usePathname: () => "/plan",
}))

vi.mock("@/server/plan-actions", () => ({
  crearActividadAction: vi.fn(),
  crearProyectoPlanAction: vi.fn(),
  deshacerAltaAction: vi.fn(),
  editarMasivoAction: vi.fn(),
  guardarCeldaAction: vi.fn(),
  moverActividadAction: vi.fn(),
  reordenarPlanAction: vi.fn(),
  crearEntregableAction: vi.fn(),
  renombrarEntregableAction: vi.fn(),
  asignarEntregableAction: vi.fn(),
  vincularKpiAction: vi.fn(),
}))

vi.mock("@/server/tareas-texto-actions", () => ({
  proponerTareasTextoAction: vi.fn(),
  crearTareasTextoAction: vi.fn(),
}))
vi.mock("@/server/papelera-actions", () => ({
  prepararBorradoAction: vi.fn(),
  eliminarPapeleraAction: vi.fn(),
  restaurarPapeleraAction: vi.fn(),
  purgarPapeleraAction: vi.fn(),
}))

vi.mock("@/server/contenidos-acciones", () => ({
  crearPiezaContenidoAction: vi.fn(),
  renombrarPiezaAction: vi.fn(),
  moverPiezaAction: vi.fn(),
  reasignarPiezaAction: vi.fn(),
  archivarPiezaAction: vi.fn(),
  restaurarPiezaAction: vi.fn(),
}))

import { PlanTrabajo } from "@/components/plan-trabajo"

afterEach(() => cleanup())

describe("alta por proyecto", () => {
  it("abre el formulario con el proyecto de esa fila ya elegido", () => {
    render(
      <PlanTrabajo
        filas={[]}
        proyectos={[{ id: "p-escuela", name: "Escuela de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-11-30" }]}
        responsables={[]}
        esAdmin={false}
        empresaId="emp"
        equipos={[]}
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: "+ Agregar actividad" }))
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Agregar actividad en Escuela de ejemplo")
    fireEvent.click(screen.getByRole("button", { name: "Más de Escuela de ejemplo" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Más detalles" }))
    expect(screen.getByText(/Proyecto:/).textContent).toContain("Escuela de ejemplo")
  })

  it("muestra el equipo en el encabezado y en el proyecto, y filtra por esa pastilla", () => {
    render(
      <PlanTrabajo
        filas={[]}
        proyectos={[
          { id: "p-mkt", name: "Campaña de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-11-30" },
          { id: "p-dev", name: "Aula de producto", team: "DESARROLLO", area: "Producto", inicio: "2026-11-01", fin: "2026-11-30" },
        ]}
        responsables={[]}
        esAdmin={false}
        empresaId="emp"
        equipos={[]}
      />,
    )
    expect(screen.getByRole("link", { name: "Campaña de ejemplo" }).parentElement?.textContent).toContain("Marketing")
    expect(screen.getByRole("link", { name: "Aula de producto" }).parentElement?.textContent).toContain("Producto")
    expect(screen.getByRole("button", { name: "Ocultar Producto" }).compareDocumentPosition(screen.getByRole("button", { name: "Ocultar Marketing" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const caja = screen.getAllByLabelText("Proyecto").find((nodo) => nodo.tagName === "INPUT") as HTMLInputElement
    fireEvent.focus(caja)
    fireEvent.change(caja, { target: { value: "" } })
    expect(screen.getByRole("option", { name: "Campaña de ejemplo Marketing" }).textContent).toContain("Marketing")
    expect(screen.getByRole("option", { name: "Aula de producto Producto" }).textContent).toContain("Producto")
    fireEvent.click(screen.getByRole("button", { name: "Producto" }))
    expect(screen.queryByRole("button", { name: "Ocultar Marketing" })).toBeNull()
    expect(screen.queryByRole("link", { name: "Campaña de ejemplo" })).toBeNull()
    expect(screen.getByRole("link", { name: "Aula de producto" })).toBeTruthy()
  })
})
