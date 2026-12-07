/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { TareaDetalle, type TareaVista } from "@/components/tarea-detalle"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/server/papelera-actions", () => ({
  prepararBorradoAction: vi.fn(),
  eliminarPapeleraAction: vi.fn(),
  restaurarPapeleraAction: vi.fn(),
  purgarPapeleraAction: vi.fn(),
}))
vi.mock("@/server/plan-actions", () => ({
  guardarCeldaAction: vi.fn(),
  crearObservacionAction: vi.fn(),
  crearEnlaceAction: vi.fn(),
  eliminarObservacionAction: vi.fn(),
  eliminarEnlaceAction: vi.fn(),
  eliminarEvidenciaAction: vi.fn(),
}))
vi.mock("@/server/tareas-texto-actions", () => ({
  proponerTareasTextoAction: vi.fn(),
  crearTareasTextoAction: vi.fn(),
}))

afterEach(cleanup)

const tarea: TareaVista = {
  id: "t1",
  titulo: "Pieza ficticia de colorimetría",
  proyectoId: "p1",
  proyecto: "Escuela de ejemplo",
  entregableId: "e1",
  entregable: "Semana de ejemplo",
  estado: "EN_CURSO",
  responsableId: "u1",
  responsable: "Ana Ejemplo",
  inicio: "2026-12-01",
  fin: "2026-12-16",
  criterio: "Se ve el dato y la marca.",
  puedeEditar: true,
  creadaEl: "2026-11-30T20:40:00.000Z",
  creadaPor: "Ana Ejemplo",
  observaciones: [],
  enlaces: [{ id: "l1", url: "https://drive.google.com/file/d/ejemplo", titulo: "Brief", creadoPorId: "u1", createdAt: "2026-11-30T20:00:00.000Z" }],
  evidencias: [
    { id: "a1", nombre: "portada.png", mime: "image/png", size: 120, subidoPorId: "u1", subidoPor: "Ana Ejemplo", createdAt: "2026-11-30T20:00:00.000Z", eml: null },
    { id: "a2", nombre: "guion.pdf", mime: "application/pdf", size: 240, subidoPorId: "u1", subidoPor: "Ana Ejemplo", createdAt: "2026-11-30T20:00:00.000Z", eml: null },
    { id: "a3", nombre: "correo.eml", mime: "message/rfc822", size: 80, subidoPorId: "u1", subidoPor: "Ana Ejemplo", createdAt: "2026-11-30T20:00:00.000Z", eml: { de: "Ana Ejemplo <ana.ejemplo@cifes.edu.co>", asunto: "Pieza lista", fecha: "Mon, 30 Nov 2026 15:00:00 -0500" } },
  ],
  linkVideo: "https://drive.google.com/file/d/ejemplo",
  kpiNombre: "Reproducciones",
  kpiMeta: 1000,
  kpiUnidad: "vistas",
  kpiActual: 40,
  kpiOperacion: "Publicar a tiempo",
  kpiOperacionMeta: 3,
  kpiOperacionUnidad: "piezas",
  kpiOperacionActual: 1,
  almacen: "local",
  historial: [
    { id: "h1", campo: "estado", valorAnterior: "Pendiente", valorNuevo: "En curso", usuario: "Ana Ejemplo", createdAt: "2026-11-30T21:00:00.000Z" },
    { id: "h2", campo: "linkVideo", valorAnterior: "", valorNuevo: "https://drive.google.com/file/d/ejemplo", usuario: "Ana Ejemplo", createdAt: "2026-11-30T21:10:00.000Z" },
  ],
  responsables: [{ id: "u1", name: "Ana Ejemplo" }],
}

describe("página de la tarea", () => {
  it("muestra la ruta, las evidencias y el historial", () => {
    render(<TareaDetalle tarea={tarea} actorId="u1" />)
    expect(screen.getByRole("link", { name: "Volver" }).getAttribute("href")).toBe("/proyectos/p1")
    expect(screen.getByRole("navigation", { name: "Ruta" }).textContent).toMatch(/Escuela de ejemplo/)
    expect(screen.getByRole("navigation", { name: "Ruta" }).textContent).toMatch(/Semana de ejemplo/)
    expect(screen.getByText(/Creada el/)).toBeTruthy()
    expect(screen.getByText(/por Ana Ejemplo/)).toBeTruthy()
    expect(screen.getByRole("button", { name: "Inicio" }).className).toContain("text-emerald-600")
    expect(screen.getByRole("button", { name: "Fin" }).className).toContain("text-orange-600")
    expect(screen.getByRole("img", { name: "portada.png" }).getAttribute("src")).toBe("/api/plan/evidencias/a1")
    expect(screen.getByRole("img", { name: "Vista previa de guion.pdf" }).getAttribute("src")).toBe("/api/plan/evidencias/a2?vista=miniatura")
    expect(screen.getAllByText("Abrir PDF").length).toBeGreaterThan(0)
    expect(screen.getByText("Ana Ejemplo <ana.ejemplo@cifes.edu.co>")).toBeTruthy()
    expect(screen.getByText("Pieza lista")).toBeTruthy()
    expect(screen.getByText(/Cambió estado/)).toBeTruthy()
    expect(screen.getByText(/Reproducciones/)).toBeTruthy()
    expect(screen.getByText(/Publicar a tiempo/)).toBeTruthy()
    expect(screen.getByTestId("link-video").getAttribute("href")).toMatch(/drive\.google/)
    expect(screen.getByText(/Agregó el link del video/)).toBeTruthy()
    expect(screen.getAllByText("Brief").length).toBeGreaterThan(0)
  })

  it("desactiva la subida cuando el almacén no está configurado", () => {
    render(<TareaDetalle tarea={{ ...tarea, almacen: "no configurado" }} actorId="u1" />)
    expect(screen.getByTestId("aviso-almacen").textContent).toBe("Adjuntos aún no configurados")
    expect(screen.queryByLabelText("Subir evidencia")).toBeNull()
    expect(screen.queryByRole("img", { name: "portada.png" })).toBeNull()
    expect(screen.getByText("portada.png")).toBeTruthy()
    expect(screen.getByText("Se ve el dato y la marca.")).toBeTruthy()
    expect(screen.getByText(/Cambió estado/)).toBeTruthy()
  })

  it("muestra miniatura, markdown y el enlace para abrir en OneDrive", async () => {
    const original = globalThis.fetch
    globalThis.fetch = vi.fn(async () => new Response("**Listo para revisar**")) as typeof fetch
    try {
      render(<TareaDetalle tarea={{
        ...tarea,
        almacen: "no configurado",
        adjuntos: "onedrive",
        evidencias: [
          { id: "a1", nombre: "portada.png", mime: "image/png", size: 120, subidoPorId: "u1", subidoPor: "Ana Ejemplo", createdAt: "2026-11-30T20:00:00.000Z", eml: null, driveItemId: "item-1", webUrl: "https://cifes.sharepoint.com/portada" },
          { id: "a4", nombre: "nota.md", mime: "text/markdown", size: 40, subidoPorId: "u1", subidoPor: "Ana Ejemplo", createdAt: "2026-11-30T20:00:00.000Z", eml: null, driveItemId: "item-md", webUrl: "https://cifes.sharepoint.com/nota" },
        ],
      }} actorId="u1" />)
      expect(screen.getByRole("button", { name: "Adjuntar archivo" })).toBeTruthy()
      expect(screen.getByTestId("zona-evidencias")).toBeTruthy()
      expect(screen.getByRole("img", { name: "portada.png" }).getAttribute("src")).toBe("/api/plan/tareas/t1/evidencias/a1?vista=miniatura")
      expect(screen.getAllByRole("link", { name: "Abrir en OneDrive" }).length).toBe(2)
      expect(await screen.findByTestId("markdown-nota.md")).toBeTruthy()
      expect(screen.getByText("Listo para revisar")).toBeTruthy()
    } finally {
      globalThis.fetch = original
    }
  })
})
