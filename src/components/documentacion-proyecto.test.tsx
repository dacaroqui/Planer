/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { DocumentacionProyecto } from "@/components/documentacion-proyecto"

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }))
vi.mock("@/server/documentacion-actions", () => ({
  guardarNotasProyectoAction: vi.fn(async () => ({ ok: true })),
  crearEnlaceProyectoAction: vi.fn(),
  editarEnlaceProyectoAction: vi.fn(),
  eliminarEnlaceProyectoAction: vi.fn(),
}))

afterEach(cleanup)

describe("vista de documentación", () => {
  it("muestra notas, enlaces y los documentos de la tarea", () => {
    render(
      <DocumentacionProyecto
        proyectoId="p1"
        puedeEditar
        almacen="no configurado"
        notas={"# Guion\n\nLa **marca**."}
        enlaces={[{ id: "e1", url: "https://www.figma.com/file/abc", titulo: "Tablero" }]}
        archivos={[]}
        tareas={[{ id: "t1", titulo: "Pieza ficticia", enlaces: [{ id: "l1", url: "https://drive.google.com/file/d/1", titulo: "Brief" }], linkVideo: "https://youtu.be/abc", archivos: [{ id: "a1", nombre: "portada.png" }] }]}
      />,
    )
    expect(screen.getByRole("heading", { name: "Documentación" })).toBeTruthy()
    expect(screen.getByText("Guion")).toBeTruthy()
    expect(screen.getByText("marca").tagName).toBe("STRONG")
    expect(screen.getByRole("link", { name: "Tablero" })).toBeTruthy()
    expect(screen.getByTestId("aviso-almacen-proyecto").textContent).toMatch(/La subida de archivos se activa pronto/)
    expect(screen.queryByLabelText("Subir archivo del proyecto")).toBeNull()
    expect(screen.getByRole("link", { name: "Pieza ficticia" }).getAttribute("href")).toBe("/plan/tarea/t1")
    expect(screen.getByText("portada.png")).toBeTruthy()
    expect(screen.queryByLabelText("URL del enlace del proyecto")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "+ Agregar enlace" }))
    expect(screen.getByLabelText("URL del enlace del proyecto")).toBeTruthy()
    fireEvent.keyDown(screen.getByLabelText("URL del enlace del proyecto"), { key: "Escape" })
    expect(screen.queryByLabelText("URL del enlace del proyecto")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Documentación" }))
    expect(screen.queryByText("Guion")).toBeNull()
  })
})
