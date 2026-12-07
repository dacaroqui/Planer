/**
 * @vitest-environment happy-dom
 */
import { cleanup, createEvent, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { FilaPlan } from "@/lib/plan-trabajo"

const guardarCeldaAction = vi.fn()

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const prepararBorradoAction = vi.fn()
const eliminarPapeleraAction = vi.fn()
vi.mock("@/server/papelera-actions", () => ({
  prepararBorradoAction: (...args: unknown[]) => prepararBorradoAction(...args),
  eliminarPapeleraAction: (...args: unknown[]) => eliminarPapeleraAction(...args),
  restaurarPapeleraAction: vi.fn(async () => ({ ok: true, message: "Restaurado." })),
  purgarPapeleraAction: vi.fn(),
}))

const reordenarPlanAction = vi.fn()
const crearKpiPlanAction = vi.fn()
const eliminarActividadPlanAction = vi.fn()

vi.mock("@/server/plan-actions", () => ({
  crearActividadAction: vi.fn(),
  crearEntregableAction: vi.fn(),
  renombrarEntregableAction: vi.fn(),
  asignarEntregableAction: vi.fn(),
  vincularKpiAction: vi.fn(),
  moverActividadAction: vi.fn(),
  reordenarPlanAction: (...args: unknown[]) => reordenarPlanAction(...args),
  crearKpiPlanAction: (...args: unknown[]) => crearKpiPlanAction(...args),
  eliminarActividadPlanAction: (...args: unknown[]) => eliminarActividadPlanAction(...args),
  restaurarActividadPlanAction: vi.fn(),
  guardarCeldaAction: (...args: unknown[]) => guardarCeldaAction(...args),
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

vi.mock("@/server/tareas-texto-actions", () => ({
  proponerTareasTextoAction: vi.fn(),
  crearTareasTextoAction: vi.fn(),
}))

import { toast } from "sonner"
import { PlanCompacto } from "@/components/plan-compacto"

afterEach(() => {
  cleanup()
  localStorage.clear()
  guardarCeldaAction.mockReset()
})

function fila(estado: FilaPlan["estado"], id = "t1"): FilaPlan {
  return {
    id,
    proyectoId: "p1",
    proyecto: "Escuela de ejemplo",
    area: "Marketing",
    team: "MARKETING",
    actividad: id === "t1" ? "Parrilla" : "Subtarea",
    responsableId: null,
    responsable: "Sin asignar",
    participantes: [],
    estado,
    bloqueo: "",
    notaRol: "",
    inicio: null,
    fin: "2026-12-20",
    inicioProyecto: "2026-11-01",
    finProyecto: "2026-12-31",
    horasEstimadas: null,
    horasReales: null,
    kpiNombre: "",
    kpiMeta: null,
    kpiUnidad: "",
    kpiActual: null,
    kpiOperacion: "",
    kpiOperacionMeta: null,
    kpiOperacionUnidad: "",
    kpiOperacionActual: null,
    entregableId: null,
    parentId: null,
    orden: 0,
    puedeEditar: true,
    puedeRegistrar: false,
  }
}

function renderPlan(estado: FilaPlan["estado"]) {
  render(
    <PlanCompacto
      filas={[fila(estado)]}
      proyectos={[{ id: "p1", name: "Escuela de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-12-31" }]}
      entregables={[]}
      enfocar={null}
      onDetalles={() => undefined}
    />,
  )
}

describe("eliminar un proyecto", () => {
  it("pide confirmación y solo un administrador ve la papelera", async () => {
    prepararBorradoAction.mockResolvedValue({ ok: true, nombre: "Escuela de ejemplo", tareas: 1, entregables: 0 })
    eliminarPapeleraAction.mockResolvedValue({ ok: true, message: "Proyecto eliminado" })
    render(
      <PlanCompacto
        filas={[fila("PENDIENTE")]}
        proyectos={[{ id: "p1", name: "Escuela de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-12-31" }]}
        entregables={[]}
        enfocar={null}
        onDetalles={() => undefined}
        esAdmin
      />,
    )
    fireEvent.click(screen.getByRole("button", { name: "Más de Escuela de ejemplo" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Eliminar Escuela de ejemplo" }))
    expect(await screen.findByRole("dialog")).toBeTruthy()
    expect(screen.queryByRole("menuitem", { name: "Más detalles" })).toBeNull()
    expect(screen.getByText(/1 tarea/)).toBeTruthy()
    fireEvent.keyDown(window, { key: "Escape" })
    expect(screen.queryByRole("dialog")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Más de Escuela de ejemplo" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Eliminar Escuela de ejemplo" }))
    fireEvent.click(await screen.findByRole("button", { name: /^Eliminar$/ }))
    await waitFor(() => expect(eliminarPapeleraAction).toHaveBeenCalledWith({ tipo: "proyecto", id: "p1" }))
    await waitFor(() => expect(screen.queryByRole("link", { name: "Escuela de ejemplo" })).toBeNull())
  })
})

describe("secciones del plan", () => {
  it("recuerda la sección cerrada para esa persona", () => {
    const proyecto = { id: "p1", name: "Escuela de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-12-31" }
    const props = { filas: [fila("PENDIENTE")], proyectos: [proyecto], entregables: [], enfocar: null, onDetalles: () => undefined, actorId: "ana" }
    const { unmount } = render(<PlanCompacto {...props} />)
    expect(screen.getByText("1 proyecto · 1 abierta")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Ocultar Marketing" }))
    expect(screen.queryByRole("link", { name: "Escuela de ejemplo" })).toBeNull()
    expect(localStorage.getItem("planer-secciones:ana")).toContain("MARKETING")
    unmount()
    render(<PlanCompacto {...props} />)
    expect(screen.queryByRole("link", { name: "Escuela de ejemplo" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Expandir todo" }))
    expect(screen.getByRole("link", { name: "Escuela de ejemplo" })).toBeTruthy()
  })
})

describe("estado de la actividad", () => {
  it("deja en solo lectura la tarea de un compañero y muestra el alta del equipo", () => {
    render(
      <PlanCompacto
        filas={[{ ...fila("PENDIENTE"), puedeEditar: false, puedeMarcar: false, puedeComentar: true }]}
        proyectos={[{ id: "p1", name: "Escuela de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-12-31", puedeEditar: false, puedeCrear: true }]}
        entregables={[]}
        enfocar={null}
        onDetalles={() => undefined}
      />,
    )
    const marca = screen.getByRole("button", { name: "Marcar hecha Parrilla" })
    expect(marca.hasAttribute("disabled")).toBe(true)
    fireEvent.click(marca)
    fireEvent.click(screen.getByRole("button", { name: "Pendiente" }))
    expect(guardarCeldaAction).not.toHaveBeenCalled()
    expect(screen.queryByRole("button", { name: "Arrastrar Parrilla" })).toBeNull()
    expect(screen.getByPlaceholderText("Escriba y pulse Enter")).toBeTruthy()
    expect(screen.getByPlaceholderText("+ Entregable y Enter")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Más de Escuela de ejemplo" }))
    expect(screen.getByRole("menuitem", { name: "Crear tareas desde texto" })).toBeTruthy()
  })

  it("un agente edita la urgencia aunque la fila no se pueda arrastrar", () => {
    guardarCeldaAction.mockResolvedValue({ ok: true })
    render(
      <PlanCompacto
        filas={[fila("PENDIENTE")]}
        proyectos={[{ id: "p1", name: "Escuela de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-12-31", puedeEditar: false }]}
        entregables={[]}
        enfocar={null}
        onDetalles={() => undefined}
      />,
    )
    const nodo = document.querySelector("[data-arrastre='t1']")
    expect(nodo?.getAttribute("role")).toBeNull()
    expect(nodo?.getAttribute("aria-disabled")).toBeNull()
    expect(screen.queryByRole("button", { name: "Arrastrar Parrilla" })).toBeNull()
    const chip = screen.getByRole("button", { name: "Urgencia de Parrilla" })
    expect(chip.hasAttribute("disabled")).toBe(false)
    fireEvent.keyDown(chip, { key: "Enter" })
    fireEvent.click(screen.getByRole("menuitem", { name: "Urgente" }))
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", urgencia: "URGENTE" })
  })

  it("abre el popover y marca hecha desde pendiente en un clic", async () => {
    guardarCeldaAction.mockResolvedValue({ ok: true })
    renderPlan("PENDIENTE")
    fireEvent.click(screen.getByRole("button", { name: "Pendiente" }))
    expect(screen.getByRole("menu", { name: "Estado de Parrilla" })).toBeTruthy()
    fireEvent.click(screen.getByRole("menuitem", { name: "Hecha" }))
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", status: "HECHA" })
    expect(screen.getByRole("button", { name: "Hecha" })).toBeTruthy()
    expect(screen.getAllByLabelText("Avance 100%").length).toBeGreaterThan(0)
  })

  it("la palomita pasa de pendiente a hecha y de hecha a pendiente", async () => {
    guardarCeldaAction.mockResolvedValue({ ok: true })
    renderPlan("PENDIENTE")
    fireEvent.click(screen.getByRole("button", { name: "Marcar hecha Parrilla" }))
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", status: "HECHA" })
    cleanup()
    guardarCeldaAction.mockClear()
    renderPlan("HECHA")
    fireEvent.click(screen.getByRole("button", { name: "Volver a pendiente Parrilla" }))
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", status: "PENDIENTE" })
    expect(screen.getByRole("button", { name: "Pendiente" })).toBeTruthy()
  })

  it("desde en curso el popover elige hecha y un error vuelve atrás con aviso", async () => {
    guardarCeldaAction.mockResolvedValue({ ok: false, error: "No se pudo guardar." })
    renderPlan("EN_CURSO")
    fireEvent.click(screen.getByRole("button", { name: "En curso" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Hecha" }))
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", status: "HECHA" })
    await waitFor(() => expect(screen.getByRole("button", { name: "En curso" })).toBeTruthy())
    expect(toast.error).toHaveBeenCalledWith("No se pudo guardar.")
    fireEvent.click(screen.getByRole("button", { name: "En curso" }))
    fireEvent.keyDown(document, { key: "Escape" })
    expect(screen.queryByRole("menu")).toBeNull()
  })

  it("crea un KPI desde el selector, fija y quita la fecha, asigna y elimina", async () => {
    guardarCeldaAction.mockResolvedValue({ ok: true })
    reordenarPlanAction.mockResolvedValue({ ok: true })
    crearKpiPlanAction.mockResolvedValue({ ok: true, kpi: { id: "k1", nombre: "Tasa de ejemplo", unidad: "sesiones", meta: null, actual: null, origen: "area" } })
    eliminarActividadPlanAction.mockResolvedValue({ ok: true, foto: { id: "t1" }, hijas: [] })
    render(
      <PlanCompacto
        filas={[fila("PENDIENTE"), { ...fila("PENDIENTE", "t2"), actividad: "Edición", parentId: null }]}
        proyectos={[{ id: "p1", name: "Escuela de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-12-31" }]}
        entregables={[]}
        responsables={[{ id: "u1", name: "Valeria Ejemplo", teams: ["MARKETING"] }]}
        enfocar={null}
        onDetalles={() => undefined}
      />,
    )
    fireEvent.click(screen.getAllByRole("button", { name: "KPI de éxito" })[0])
    fireEvent.click(screen.getByRole("button", { name: "+ Nuevo KPI" }))
    fireEvent.change(screen.getByLabelText("Nombre del KPI nuevo"), { target: { value: "Tasa de ejemplo" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar KPI nuevo" }))
    expect(crearKpiPlanAction).toHaveBeenCalledWith({ tareaId: "t1", nombre: "Tasa de ejemplo", meta: "", unidad: "" })
    fireEvent.click(screen.getAllByRole("button", { name: "Inicio" })[0])
    expect(screen.getByLabelText("Elegir inicio")).toBeTruthy()
    fireEvent.change(screen.getByLabelText("Elegir inicio"), { target: { value: "2026-12-01" } })
    fireEvent.keyDown(screen.getByLabelText("Elegir inicio"), { key: "Enter" })
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaInicio: "2026-12-01" })
    expect(screen.queryByLabelText("Elegir inicio")).toBeNull()
    fireEvent.click(screen.getAllByRole("button", { name: "Inicio" })[0])
    fireEvent.click(screen.getByRole("button", { name: "Quitar inicio" }))
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaInicio: null })
    fireEvent.click(screen.getAllByRole("button", { name: "Responsables: Sin asignar" })[0])
    fireEvent.click(screen.getByRole("button", { name: "Valeria Ejemplo" }))
    fireEvent.click(screen.getByRole("button", { name: "Guardar responsables" }))
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", assigneeIds: ["u1"] })
    fireEvent.keyDown(screen.getByRole("button", { name: "Arrastrar Edición" }), { key: "ArrowUp" })
    expect(reordenarPlanAction).toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Eliminar Parrilla" }))
    fireEvent.click(screen.getByRole("button", { name: "Confirmar eliminar" }))
    expect(eliminarActividadPlanAction).toHaveBeenCalledWith({ id: "t1", subtareas: "soltar" })
  })

  it("cierra KPI y responsable con Escape o un clic fuera, y el arrastre reordena", async () => {
    reordenarPlanAction.mockResolvedValue({ ok: true })
    render(
      <PlanCompacto
        filas={[fila("PENDIENTE"), { ...fila("PENDIENTE", "t2"), actividad: "Edición" }]}
        proyectos={[{ id: "p1", name: "Escuela de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-12-31" }]}
        entregables={[]}
        responsables={[{ id: "u1", name: "Valeria Ejemplo", teams: ["MARKETING"] }]}
        enfocar={null}
        onDetalles={() => undefined}
      />,
    )
    const filaArrastre = document.querySelector("[data-arrastre='t1']")
    expect(filaArrastre?.getAttribute("role")).toBeNull()
    expect(filaArrastre?.getAttribute("aria-disabled")).toBeNull()
    expect(screen.getByRole("button", { name: "Arrastrar Parrilla" }).getAttribute("aria-roledescription")).toBe("draggable")
    fireEvent.click(screen.getAllByRole("button", { name: "KPI de éxito" })[0])
    expect(screen.getByRole("listbox", { name: "Elegir KPI" })).toBeTruthy()
    fireEvent.keyDown(document, { key: "Escape" })
    expect(screen.queryByRole("listbox", { name: "Elegir KPI" })).toBeNull()
    expect(document.activeElement).toBe(screen.getAllByRole("button", { name: "KPI de éxito" })[0])
    fireEvent.click(screen.getAllByRole("button", { name: "KPI de éxito" })[0])
    fireEvent.click(screen.getByRole("button", { name: "+ Nuevo KPI" }))
    fireEvent.keyDown(screen.getByLabelText("Nombre del KPI nuevo"), { key: "Escape" })
    expect(screen.queryByLabelText("Nombre del KPI nuevo")).toBeNull()
    fireEvent.click(screen.getAllByRole("button", { name: "KPI de éxito" })[0])
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole("listbox", { name: "Elegir KPI" })).toBeNull()
    const responsable = screen.getAllByRole("button", { name: "Responsables: Sin asignar" })[0]
    fireEvent.click(responsable)
    expect(screen.getByLabelText("Buscar responsable")).toBeTruthy()
    fireEvent.keyDown(document, { key: "Escape" })
    expect(screen.queryByLabelText("Buscar responsable")).toBeNull()
    expect(document.activeElement).toBe(responsable)
    fireEvent.click(responsable)
    fireEvent.mouseDown(document.body)
    expect(screen.queryByLabelText("Buscar responsable")).toBeNull()
    document.querySelectorAll<HTMLElement>("[data-arrastre]").forEach((nodo, indice) => {
      const top = indice * 48
      nodo.getBoundingClientRect = () => ({ x: 0, y: top, top, left: 0, bottom: top + 40, right: 600, width: 600, height: 40, toJSON() { return {} } })
    })
    const mango = screen.getByRole("button", { name: "Arrastrar Parrilla" })
    fireEvent.pointerDown(mango, { pointerId: 1, isPrimary: true, button: 0, clientX: 12, clientY: 12 })
    fireEvent.pointerMove(document, { pointerId: 1, isPrimary: true, clientX: 12, clientY: 70 })
    fireEvent.pointerUp(document, { pointerId: 1, isPrimary: true, clientX: 12, clientY: 70 })
    await waitFor(() => expect(reordenarPlanAction).toHaveBeenCalled())
    // dnd-kit swallows the next click for 50ms after a drop.
    await new Promise((resolver) => setTimeout(resolver, 60))
  })

  it("guarda la fecha sin perderla al calendario nativo, aísla las pistas y no tapa Mover", async () => {
    guardarCeldaAction.mockResolvedValue({ ok: true })
    renderPlan("PENDIENTE")
    const inicio = screen.getByRole("button", { name: "Inicio" })
    const caja = inicio.parentElement
    expect(caja?.classList.contains("group/fecha")).toBe(true)
    expect(caja?.classList.contains("group")).toBe(false)
    const pista = caja?.querySelector("span")
    expect(pista?.className).toContain("group-hover/fecha:block")
    expect(pista?.className.includes("group-hover:block")).toBe(false)
    const fin = screen.getByRole("button", { name: "Fin" })
    expect(fin.parentElement?.classList.contains("group/fecha")).toBe(true)
    expect(fin.parentElement).not.toBe(caja)
    fireEvent.click(inicio)
    expect(inicio.parentElement?.className).toContain("z-40")
    expect(inicio.parentElement?.querySelector("span")?.className).not.toContain("group-hover/fecha")
    expect(screen.getByRole("button", { name: "Guardar inicio" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Cancelar inicio" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Quitar inicio" })).toBeTruthy()
    const campo = screen.getByLabelText("Elegir inicio") as HTMLInputElement
    campo.focus()
    fireEvent.mouseDown(document.documentElement)
    fireEvent.mouseDown(campo.closest("[data-arrastre]") as HTMLElement)
    campo.focus()
    await waitFor(() => expect(screen.getByLabelText("Elegir inicio")).toBeTruthy())
    expect(guardarCeldaAction).not.toHaveBeenCalled()
    fireEvent.change(campo, { target: { value: "2026-12-08" } })
    fireEvent.keyDown(campo, { key: "Enter" })
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaInicio: "2026-12-08" })
    expect(screen.queryByLabelText("Elegir inicio")).toBeNull()
    guardarCeldaAction.mockClear()
    fireEvent.click(screen.getByRole("button", { name: "Inicio" }))
    const otra = screen.getByLabelText("Elegir inicio") as HTMLInputElement
    otra.focus()
    otra.value = "2026-12-05"
    otra.blur()
    otra.value = "2026-12-05"
    fireEvent.mouseDown(screen.getByRole("link", { name: "Parrilla" }))
    await waitFor(() => expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaInicio: "2026-12-05" }))
    guardarCeldaAction.mockClear()
    fireEvent.click(screen.getByRole("button", { name: "Inicio" }))
    fireEvent.click(screen.getByRole("button", { name: "Cancelar inicio" }))
    expect(guardarCeldaAction).not.toHaveBeenCalled()
    expect(screen.queryByLabelText("Elegir inicio")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Inicio" }))
    fireEvent.keyDown(screen.getByLabelText("Elegir inicio"), { key: "Escape" })
    expect(guardarCeldaAction).not.toHaveBeenCalled()
    expect(screen.queryByLabelText("Elegir inicio")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Fin" }))
    fireEvent.keyDown(screen.getByLabelText("Elegir fin"), { key: "Enter" })
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaFin: "2026-12-20" })
    guardarCeldaAction.mockClear()
    fireEvent.click(screen.getByRole("button", { name: "Fin" }))
    fireEvent.click(screen.getByRole("button", { name: "Guardar fin" }))
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaFin: "2026-12-20" })
    guardarCeldaAction.mockClear()
    fireEvent.click(screen.getByRole("button", { name: "Fin" }))
    fireEvent.click(screen.getByRole("button", { name: "Quitar fin" }))
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaFin: null })
    const basura = screen.getByRole("button", { name: "Eliminar Parrilla" })
    const mover = screen.getByRole("button", { name: "Mover" })
    expect(basura.classList.contains("absolute")).toBe(false)
    expect(mover.className).toContain("whitespace-nowrap")
    expect(basura.parentElement).not.toBe(mover.parentElement)
    const filaDom = basura.closest("[data-arrastre]") as HTMLElement
    expect(filaDom.style.gridTemplateColumns.trim().endsWith("28px")).toBe(true)
  })

  it("Enter no guarda una fecha vacía o incompleta", () => {
    guardarCeldaAction.mockResolvedValue({ ok: true })
    renderPlan("PENDIENTE")
    fireEvent.click(screen.getByRole("button", { name: "Inicio" }))
    const campo = screen.getByLabelText("Elegir inicio")
    const vacio = createEvent.keyDown(campo, { key: "Enter" })
    fireEvent(campo, vacio)
    expect(vacio.defaultPrevented).toBe(false)
    expect(guardarCeldaAction).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Elegir inicio")).toBeTruthy()
    fireEvent.change(campo, { target: { value: "2026-13-40" } })
    const incompleto = createEvent.keyDown(screen.getByLabelText("Elegir inicio"), { key: "Enter" })
    fireEvent(screen.getByLabelText("Elegir inicio"), incompleto)
    expect(incompleto.defaultPrevented).toBe(false)
    expect(guardarCeldaAction).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Elegir inicio")).toBeTruthy()
  })

  it("el nombre, las notas y el clip abren la página de la tarea", () => {
    render(
      <PlanCompacto
        filas={[{ ...fila("PENDIENTE"), adjuntos: 2, observaciones: [{ id: "n1", autorId: "u1", autor: "Ana", cuerpo: "Nota", createdAt: "2026-11-30T12:00:00.000Z" }] }]}
        proyectos={[{ id: "p1", name: "Escuela de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-12-31" }]}
        entregables={[]}
        enfocar={null}
        onDetalles={() => undefined}
      />,
    )
    expect(screen.getByRole("link", { name: "Parrilla" }).getAttribute("href")).toBe("/plan/tarea/t1")
    const abrir = screen.getByTestId("abrir-tarea-t1")
    expect(abrir.getAttribute("href")).toBe("/plan/tarea/t1")
    expect(abrir.textContent).toContain("2")
    expect(screen.queryByTestId("abrir-notas-t1")).toBeNull()
  })

  it("muestra la fecha en la celda, acepta texto y no borra con un check vacío", async () => {
    guardarCeldaAction.mockResolvedValue({ ok: true })
    render(
      <PlanCompacto
        filas={[{ ...fila("PENDIENTE"), inicio: "2026-12-16" }]}
        proyectos={[{ id: "p1", name: "Escuela de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-12-31" }]}
        entregables={[]}
        enfocar={null}
        onDetalles={() => undefined}
      />,
    )
    const inicio = screen.getByRole("button", { name: "Inicio" })
    expect(inicio.textContent).toMatch(/16 dic/)
    expect(inicio.className).toContain("text-emerald-600")
    expect(inicio.getAttribute("title")).toBe("16/12/2026")
    fireEvent.click(inicio)
    fireEvent.change(screen.getByLabelText("Elegir inicio"), { target: { value: "20/12/2026" } })
    expect(guardarCeldaAction).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getByLabelText("Elegir inicio"), { key: "Enter" })
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaInicio: "2026-12-20" })
    await waitFor(() => expect(screen.getByRole("button", { name: "Inicio" }).textContent).toMatch(/20 dic/))
    guardarCeldaAction.mockClear()
    fireEvent.click(screen.getByRole("button", { name: "Inicio" }))
    fireEvent.change(screen.getByLabelText("Elegir inicio"), { target: { value: "5/1/27" } })
    fireEvent.keyDown(screen.getByLabelText("Elegir inicio"), { key: "Enter" })
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaInicio: "2027-01-05" })
    guardarCeldaAction.mockClear()
    fireEvent.click(screen.getByRole("button", { name: "Fin" }))
    fireEvent.change(screen.getByLabelText("Elegir fin"), { target: { value: "20/1" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar fin" }))
    expect(guardarCeldaAction).not.toHaveBeenCalled()
    expect(screen.getByText("Escribe una fecha completa (dd/mm/aaaa)")).toBeTruthy()
    expect(screen.getByLabelText("Elegir fin")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Quitar fin" }))
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaFin: null })
    guardarCeldaAction.mockResolvedValue({ ok: false, error: "No se pudo guardar." })
    fireEvent.click(screen.getByRole("button", { name: "Inicio" }))
    fireEvent.change(screen.getByLabelText("Elegir inicio"), { target: { value: "1/2/2026" } })
    fireEvent.keyDown(screen.getByLabelText("Elegir inicio"), { key: "Enter" })
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No se pudo guardar."))
  })

  it("no guarda el año hasta confirmar la fecha completa", () => {
    guardarCeldaAction.mockResolvedValue({ ok: true })
    renderPlan("PENDIENTE")
    fireEvent.click(screen.getByRole("button", { name: "Inicio" }))
    let escrito = ""
    for (const caracter of "20/12/2026") {
      escrito += caracter
      fireEvent.change(screen.getByLabelText("Elegir inicio"), { target: { value: escrito } })
      expect(guardarCeldaAction).not.toHaveBeenCalled()
      expect(screen.getByLabelText("Elegir inicio")).toBeTruthy()
    }
    fireEvent.keyDown(screen.getByLabelText("Elegir inicio"), { key: "Enter" })
    expect(guardarCeldaAction).toHaveBeenCalledTimes(1)
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaInicio: "2026-12-20" })
    guardarCeldaAction.mockClear()
    fireEvent.click(screen.getByRole("button", { name: "Inicio" }))
    fireEvent.change(screen.getByLabelText("Elegir inicio"), { target: { value: "20122026" } })
    expect((screen.getByLabelText("Elegir inicio") as HTMLInputElement).value).toBe("20/12/2026")
    fireEvent.keyDown(screen.getByLabelText("Elegir inicio"), { key: "Enter" })
    expect(guardarCeldaAction).toHaveBeenCalledTimes(1)
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaInicio: "2026-12-20" })
    guardarCeldaAction.mockClear()
    fireEvent.click(screen.getByRole("button", { name: "Inicio" }))
    fireEvent.change(screen.getByLabelText("Elegir inicio"), { target: { value: "10/02/2027" } })
    fireEvent.keyDown(screen.getByLabelText("Elegir inicio"), { key: "Enter" })
    expect(guardarCeldaAction).toHaveBeenCalledWith({ id: "t1", fechaInicio: "2027-02-10" })
    guardarCeldaAction.mockClear()
    fireEvent.click(screen.getByRole("button", { name: "Inicio" }))
    fireEvent.change(screen.getByLabelText("Elegir inicio"), { target: { value: "1/1/202" } })
    fireEvent.keyDown(screen.getByLabelText("Elegir inicio"), { key: "Enter" })
    expect(guardarCeldaAction).not.toHaveBeenCalled()
    expect(screen.getByText("Escribe una fecha completa (dd/mm/aaaa)")).toBeTruthy()
    expect(screen.getByLabelText("Elegir inicio")).toBeTruthy()
  })

  it("abre el criterio, oculta el grupo vacío y marca vencida la fecha", async () => {
    guardarCeldaAction.mockResolvedValue({ ok: true })
    render(
      <PlanCompacto
        filas={[{ ...fila("PENDIENTE"), entregableId: "e1", fin: "2020-01-01" }]}
        proyectos={[{ id: "p1", name: "Escuela de ejemplo", team: "MARKETING", area: "Marketing", inicio: "2026-11-01", fin: "2026-12-31" }]}
        entregables={[{ id: "e1", proyectoId: "p1", nombre: "Pieza uno", fecha: null, orden: 0, observaciones: [], enlaces: [] }]}
        enfocar={null}
        onDetalles={() => undefined}
      />,
    )
    expect(screen.queryByText("Sin entregable")).toBeNull()
    expect(screen.getByLabelText("Nuevo entregable")).toBeTruthy()
    expect(screen.getByTestId("enlaces-entregable-e1")).toBeTruthy()
    fireEvent.click(screen.getByTestId("enlaces-entregable-e1"))
    expect(screen.getByTestId("nuevo-enlace")).toBeTruthy()
    expect(screen.getByRole("button", { name: (nombre) => nombre === "Fin" }).className).toContain("text-orange-600")
    expect(screen.getByRole("button", { name: (nombre) => nombre === "Inicio" }).className).toContain("text-[#98A2B3]")
    expect(screen.getByTestId("abrir-tarea-t1").getAttribute("href")).toBe("/plan/tarea/t1")
    fireEvent.click(screen.getByRole("button", { name: "Inicio del entregable" }))
    expect(screen.getByLabelText("Elegir inicio del entregable")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: (nombre) => nombre === "Fin" }))
    fireEvent.change(screen.getByLabelText("Elegir fin"), { target: { value: "01/01/1999" } })
    fireEvent.keyDown(screen.getByLabelText("Elegir fin"), { key: "Enter" })
    expect(guardarCeldaAction).not.toHaveBeenCalled()
    expect(screen.getByText("El año tiene que estar entre 2000 y 2100.")).toBeTruthy()
  })

  it("edita el KPI de operación en la fila", async () => {
    guardarCeldaAction.mockResolvedValue({ ok: true })
    renderPlan("PENDIENTE")
    expect(screen.getByRole("button", { name: "+ KPI operación" }).className).toContain("group-hover:flex")
    fireEvent.click(screen.getByRole("button", { name: "+ KPI operación" }))
    expect(screen.getByTestId("popover-kpi").className).toContain("fixed")
    fireEvent.change(screen.getByLabelText("KPI de operación"), { target: { value: "Publicar a tiempo" } })
    fireEvent.change(screen.getByLabelText("Unidad de KPI de operación"), { target: { value: "piezas" } })
    fireEvent.keyDown(screen.getByLabelText("Unidad de KPI de operación"), { key: "Enter" })
    await waitFor(() => expect(guardarCeldaAction).toHaveBeenCalledWith(expect.objectContaining({ kpiOperacion: "Publicar a tiempo", kpiOperacionUnidad: "piezas" })))
  })
})
