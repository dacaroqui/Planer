import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { alternarHecha, avisoFiltro, deduplicarPersonas, etiquetaPersona, filtrarPlan, moverEnLista, ordenarKpisDisponibles, parsearTituloPlan, presentarTarea, puedeComentarTarea, puedeCrearEnPlan, puedeEditarTareaPropia, puedeEliminarActividad, responsableInicial, textoKpi, textoMedidaKpi, totalesPlan, transicionTareaValida, type FilaPlan } from "@/lib/plan-trabajo"
import { filasExportables, libroXlsx } from "@/lib/xlsx-minimo"

describe("plan de trabajo", () => {
  it("saca participantes, bloqueo y rol del título y deja la actividad limpia", () => {
    const parsed = parsearTituloPlan("Creación de plan de contenidos para escuela. — Rol en Excel: David y Edwin — Participantes: David, Edwin — Bloqueo: Necesitamos el guion")
    expect(parsed.titulo).toBe("Creación de plan de contenidos para escuela.")
    expect(parsed.participantes).toEqual(["David", "Edwin"])
    expect(parsed.bloqueo).toBe("Necesitamos el guion")
    expect(parsed.notaRol).toBe("David y Edwin")
    expect(parsearTituloPlan(parsed.titulo).titulo).toBe(parsed.titulo)
  })

  it("prefiere las columnas cuando ya existen y si no, lee el sufijo", () => {
    const base = {
      id: "t1",
      status: "PENDIENTE" as const,
      dueDate: null,
      assigneeId: null,
      assigneeName: null,
      proyectoId: "p1",
      proyecto: "Escuela Cifes",
      team: "MARKETING" as const,
      description: "Área: Marketing",
      fechaInicio: null,
      puedeEditar: false,
      puedeRegistrar: false,
    }
    const desdeTitulo = presentarTarea({
      ...base,
      title: "Parrilla mensual — Participantes: Valeria — Bloqueo: Aviso",
      participantes: null,
      bloqueo: null,
      notaRol: null,
    })
    expect(desdeTitulo.actividad).toBe("Parrilla mensual")
    expect(desdeTitulo.participantes).toEqual(["Valeria"])
    expect(desdeTitulo.bloqueo).toBe("Aviso")
    const guardado = presentarTarea({
      ...base,
      title: "Parrilla mensual — Participantes: Valeria",
      participantes: "Fernando, Miguel",
      bloqueo: "Grabaciones",
      notaRol: "Fernando",
    })
    expect(guardado.participantes).toEqual(["Fernando", "Miguel"])
    expect(guardado.bloqueo).toBe("Grabaciones")
    expect(guardado.actividad).toBe("Parrilla mensual")
  })

  it("filtra por área, persona, estado, proyecto, sin asignar y bloqueo", () => {
    const filas: FilaPlan[] = [
      fila("a", "Escuela Cifes", "MARKETING", "Marketing", "Parrilla", null, [], "PENDIENTE", ""),
      fila("b", "Escuela Cifes", "MARKETING", "Marketing", "Edición", "u1", ["Valeria"], "EN_CURSO", "Aviso"),
      fila("c", "Dashboard", "DESARROLLO", "Producto", "Repo", null, ["Fernando"], "PENDIENTE", ""),
    ]
    expect(filtrarPlan(filas, { area: "MARKETING" }).map((item) => item.id)).toEqual(["a", "b"])
    expect(filtrarPlan(filas, { area: "DESARROLLO", persona: "valeria" })).toEqual([])
    expect(filtrarPlan(filas, { area: "DESARROLLO" }).map((item) => item.id)).toEqual(["c"])
    expect(filtrarPlan(filas, { persona: "valeria" }).map((item) => item.id)).toEqual(["b"])
    expect(filtrarPlan(filas, { persona: "Hugo" }).map((item) => item.id)).toEqual([])
    expect(filtrarPlan([{ ...filas[1], responsable: "Hugo Pérez", responsableId: "hugo-1" }, { ...filas[0], id: "h2", responsable: "Hugo Gómez", responsableId: "hugo-2" }], { persona: "hugo-1" }).map((item) => item.id)).toEqual(["b"])
    expect(filtrarPlan(filas, { persona: "Sin asignar" }).map((item) => item.id)).toEqual(["a", "c"])
    expect(filtrarPlan(filas, { estado: "EN_CURSO" }).map((item) => item.id)).toEqual(["b"])
    expect(filtrarPlan(filas, { proyecto: "p-b" }).map((item) => item.id)).toEqual(["b"])
    expect(filtrarPlan(filas, { sinAsignar: true }).map((item) => item.id)).toEqual(["a", "c"])
    expect(filtrarPlan(filas, { bloqueadas: true }).map((item) => item.id)).toEqual(["b"])
    const compartida = { ...filas[1], asignados: [{ id: "u1", name: "Valeria" }, { id: "u2", name: "Hugo" }], responsable: "Valeria, Hugo", responsableId: "u1" }
    expect(filtrarPlan([compartida], { persona: "u2" }).map((item) => item.id)).toEqual(["b"])
    expect(filtrarPlan([compartida], { persona: "hugo" }).map((item) => item.id)).toEqual(["b"])
    expect(filtrarPlan([compartida], { sinAsignar: true })).toEqual([])
    expect(filtrarPlan(filas, { q: "repo" }).map((item) => item.id)).toEqual(["c"])
    expect(transicionTareaValida("PENDIENTE", "HECHA")).toBe(true)
    expect(transicionTareaValida("PENDIENTE", "EN_CURSO")).toBe(true)
    expect(transicionTareaValida("EN_CURSO", "HECHA")).toBe(true)
    expect(transicionTareaValida("HECHA", "PENDIENTE")).toBe(true)
    expect(transicionTareaValida("HECHA", "EN_CURSO")).toBe(true)
    expect(alternarHecha("PENDIENTE")).toBe("HECHA")
    expect(alternarHecha("EN_CURSO")).toBe("HECHA")
    expect(alternarHecha("HECHA")).toBe("PENDIENTE")
  })

  it("arma un xlsx con las mismas columnas", () => {
    const libro = libroXlsx(filasExportables([{
      proyecto: "Escuela Cifes",
      area: "Marketing",
      actividad: "Parrilla mensual",
      responsable: "Sin asignar",
      participantes: ["Valeria"],
      estado: "Pendiente",
      bloqueo: "",
      inicio: "2026-11-01",
      fin: "2026-11-30",
      horasEstimadas: "8",
      horasReales: "3",
      kpi: "1 / 4 piezas",
    }]))
    const texto = libro.toString("utf8")
    expect(libro.subarray(0, 2).toString()).toBe("PK")
    expect(texto).toContain("Parrilla mensual")
    expect(texto).toContain("Participantes")
    expect(texto).toContain("Horas est.")
    expect(texto).toContain("1 / 4 piezas")
  })

  it("conserva la fila que deja de coincidir y describe el filtro de persona", () => {
    const filaHugo = fila("b", "Escuela", "MARKETING", "Marketing", "Edición", "hugo", [], "PENDIENTE", "")
    filaHugo.responsable = "Hugo Pérez"
    expect(avisoFiltro(filaHugo, { persona: "otro" }, "Hugo Gómez")).toBe("Guardada. No coincide con el filtro de Persona: Hugo Gómez")
    expect(avisoFiltro({ ...filaHugo, responsableId: "hugo" }, { persona: "hugo" }, "Hugo Pérez")).toBeNull()
  })

  it("calcula responsable, permiso de borrado, orden y personas sin activar", () => {
    expect(responsableInicial("ana", false, "hugo")).toBe("ana")
    expect(responsableInicial("ana", true, "hugo")).toBe("hugo")
    expect(responsableInicial("ana", false, "ana")).toBe("ana")
    const agente = { id: "ana", active: true, isAdmin: false, role: "AGENTE" as const, memberships: [{ team: "MARKETING" as const, role: "AGENTE" as const }] }
    const lider = { ...agente, id: "lider", role: "LIDER" as const, memberships: [{ team: "MARKETING" as const, role: "LIDER" as const }] }
    expect(puedeEliminarActividad(agente, "MARKETING", "ana")).toBe(true)
    expect(puedeEliminarActividad(agente, "MARKETING", "otro")).toBe(false)
    expect(puedeEliminarActividad(lider, "MARKETING", "otro")).toBe(true)
    expect(moverEnLista(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"])
    expect(etiquetaPersona({ name: "Hugo", active: false, tieneClave: false, tareas: 0 })).toBeNull()
    expect(etiquetaPersona({ name: "Hugo", active: false, tieneClave: false, tareas: 2 })).toBe("Hugo (sin activar)")
    expect(etiquetaPersona({ name: "Hugo Pérez", active: true, tieneClave: true, tareas: 0 })).toBe("Hugo Pérez")
    expect(deduplicarPersonas([{ id: "1", name: "Hugo" }, { id: "1", name: "Hugo" }, { id: "2", name: "Hugo" }])).toHaveLength(2)
  })
})

function fila(
  id: string,
  proyecto: string,
  team: string,
  area: string,
  actividad: string,
  responsableId: string | null,
  participantes: string[],
  estado: FilaPlan["estado"],
  bloqueo: string,
): FilaPlan {
  return {
    id,
    proyectoId: `p-${id}`,
    proyecto,
    area,
    team,
    actividad,
    responsableId,
    responsable: responsableId ? "Alguien" : "Sin asignar",
    participantes,
    estado,
    bloqueo,
    notaRol: "",
    parentId: null,
    orden: 0,
    inicio: null,
    fin: null,
    inicioProyecto: null,
    finProyecto: null,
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
    puedeEditar: false,
    puedeRegistrar: false,
  }
}

describe("texto del KPI", () => {
  it("conserva el nombre y dice línea base cuando no hay meta ni valor actual", () => {
    expect(textoKpi({ kpiNombre: "Tasa de respuesta", kpiActual: null, kpiMeta: null, kpiUnidad: "" })).toBe("Tasa de respuesta · Línea base")
    expect(textoKpi({ kpiNombre: "Asistencia", kpiActual: null, kpiMeta: null, kpiUnidad: "sesiones" })).toBe("Asistencia · Línea base · sesiones")
    expect(textoMedidaKpi(null, null, "%")).toBe("Línea base · %")
    expect(textoKpi({ kpiNombre: "Asistencia", kpiActual: 3, kpiMeta: null, kpiUnidad: "sesiones" })).toBe("Asistencia · 3 / — sesiones")
    expect(textoKpi({ kpiNombre: "Asistencia", kpiActual: 1, kpiMeta: 4, kpiUnidad: "piezas" })).toBe("Asistencia · 1 / 4 piezas")
    expect(textoKpi({ kpiNombre: "", kpiActual: null, kpiMeta: null, kpiUnidad: "" })).toBe("")
  })

  it("lista primero los KPIs cuyo nombre coincide con el proyecto", () => {
    const orden = ordenarKpisDisponibles([
      { nombre: "Pruebas Nexo aprobadas" },
      { nombre: "Piezas de Boalah" },
      { nombre: "Leads del área" },
    ], "Boalah")
    expect(orden.delProyecto.map((item) => item.nombre)).toEqual(["Piezas de Boalah"])
    expect(orden.delAmbito.map((item) => item.nombre)).toEqual(["Pruebas Nexo aprobadas", "Leads del área"])
  })

  it("usa los mismos totales de actividades y horas que el informe", () => {
    const filas = [
      { hecha: true, parentId: null, horasEstimadas: 4, horasReales: 1 },
      { hecha: false, parentId: "padre", horasEstimadas: 2, horasReales: 2 },
      { hecha: false, parentId: null, horasEstimadas: 1, horasReales: 0 },
      { hecha: false, parentId: null, horasEstimadas: 1, horasReales: 0 },
    ]
    const plan = totalesPlan(filas)
    const informe = totalesPlan(filas)
    expect(informe).toEqual(plan)
    expect(plan.cumplimiento).toBe(33)
    expect(plan.estimadas).toBe(8)
    expect(plan.reales).toBe(3)
  })
})

describe("migración de asignados", () => {
  it("copia el responsable actual y no borra assigneeId", () => {
    const sql = readFileSync("prisma/migrations/20261204180000_tarea_asignados/migration.sql", "utf8")
    expect(sql).toContain('INSERT INTO "TareaAsignacion"')
    expect(sql).toContain('"assigneeId"')
    expect(sql).toContain("ON CONFLICT")
    expect(sql.toLowerCase()).not.toContain("drop ")
    expect(sql.toLowerCase()).not.toContain("delete from")
  })
})

describe("migración de fechas y KPI", () => {
  it("solo agrega columnas opcionales", () => {
    const sql = readFileSync("prisma/migrations/20261125190000_tarea_fechas_kpi/migration.sql", "utf8")
    for (const columna of ["fechaInicio", "kpiNombre", "kpiMeta", "kpiUnidad", "kpiActual"]) {
      expect(sql).toContain(`ADD COLUMN "${columna}"`)
    }
    expect(sql.toLowerCase()).not.toContain("drop ")
    expect(sql.toLowerCase()).not.toContain("update ")
  })

  it("agrega orden y lo rellena con la fecha de inicio sin borrar filas", () => {
    const sql = readFileSync("prisma/migrations/20261125233000_tarea_orden/migration.sql", "utf8")
    expect(sql).toContain('ADD COLUMN "orden"')
    expect(sql).toContain("fechaInicio")
    expect(sql).toContain("createdAt")
    expect(sql.toLowerCase()).not.toContain("drop ")
    expect(sql.toLowerCase()).not.toContain("delete ")
  })
})

describe("permisos del agente en el plan", () => {
  const base = { active: true, isAdmin: false, role: "SOLICITANTE" as const, memberships: [{ team: "MARKETING" as const, role: "AGENTE" as const }] }
  const agente = { ...base, id: "ana" }
  const companero = { ...base, id: "hugo" }
  const lider = { ...base, id: "lider", role: "SOLICITANTE" as const, memberships: [{ team: "MARKETING" as const, role: "LIDER" as const }] }
  const admin = { ...base, id: "admin", isAdmin: true, role: "ADMINISTRADOR" as const, memberships: [] }
  const tarea = { team: "MARKETING", assigneeIds: ["ana", "camila"], createdById: "david" }

  it("deja crear al agente de su equipo y no al de otro", () => {
    expect(puedeCrearEnPlan(agente, "MARKETING")).toBe(true)
    expect(puedeCrearEnPlan(agente, "DESARROLLO")).toBe(false)
    expect(puedeCrearEnPlan(lider, "MARKETING")).toBe(true)
    expect(puedeCrearEnPlan(admin, "DESARROLLO")).toBe(true)
    expect(puedeCrearEnPlan({ ...agente, active: false }, "MARKETING")).toBe(false)
  })

  it("edita la propia y comenta la del compañero", () => {
    expect(puedeEditarTareaPropia(agente, tarea)).toBe(true)
    expect(puedeEditarTareaPropia({ ...agente, id: "camila" }, tarea)).toBe(true)
    expect(puedeEditarTareaPropia({ ...agente, id: "david" }, tarea)).toBe(true)
    expect(puedeEditarTareaPropia(companero, tarea)).toBe(false)
    expect(puedeEditarTareaPropia(lider, tarea)).toBe(true)
    expect(puedeEditarTareaPropia(admin, { team: "DESARROLLO", assigneeIds: [], createdById: "otro" })).toBe(true)
    expect(puedeComentarTarea(companero, tarea)).toBe(true)
    expect(puedeComentarTarea({ ...agente, id: "ajeno", memberships: [{ team: "DESARROLLO", role: "AGENTE" }] }, { team: "MARKETING", assigneeIds: ["ana"], createdById: "ana" }, ["ana", "hugo"])).toBe(true)
    expect(puedeComentarTarea({ ...agente, id: "ajeno", memberships: [{ team: "DESARROLLO", role: "AGENTE" }] }, { team: "MARKETING", assigneeIds: ["sara"], createdById: "sara" })).toBe(false)
  })
})
