import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { filasExportables } from "@/lib/xlsx-minimo"
import { filtrarPlan, type FilaPlan } from "@/lib/plan-trabajo"
import { diferenciasTarea, fotoTarea, textoHistorial } from "@/lib/tarea-historial"
import { combinarAsignaciones, ordenarParaTi, type PiezaParaTi } from "@/lib/para-ti"
import { etiquetaUrgencia, ordenarPorUrgencia, urgenciaDeTexto } from "@/lib/urgencia"

const base = {
  proyectoId: "p",
  proyecto: "Escuela",
  area: "Marketing",
  team: "MARKETING",
  responsableId: null,
  responsable: "Sin asignar",
  participantes: [],
  estado: "PENDIENTE" as const,
  bloqueo: "",
  notaRol: "",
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
  parentId: null,
  orden: 0,
  puedeEditar: true,
  puedeRegistrar: false,
}

function fila(id: string, urgencia: string | null, orden = 0): FilaPlan {
  return { ...base, id, actividad: id, urgencia, orden }
}

describe("urgencia de la tarea", () => {
  it("la migración solo agrega el enum y la columna opcional", () => {
    const sql = readFileSync("prisma/migrations/20261207050000_tarea_urgencia/migration.sql", "utf8")
    expect(sql).toContain('CREATE TYPE "Urgencia" AS ENUM')
    expect(sql).toContain("'URGENTE'")
    expect(sql).toContain("'SIGUIENTE'")
    expect(sql).toContain("'DESPUES'")
    expect(sql).toContain('ADD COLUMN "urgencia"')
    expect(sql.toLowerCase()).not.toContain("drop ")
    expect(sql.toLowerCase()).not.toContain("update ")
    expect(sql.toLowerCase()).not.toContain("not null")
  })

  it("ordena urgente, siguiente, después y al final las que no tienen", () => {
    const orden = ordenarPorUrgencia([
      fila("sin", null, 1),
      fila("despues", "DESPUES", 4),
      fila("urgente-b", "URGENTE", 3),
      fila("siguiente", "SIGUIENTE", 2),
      fila("urgente-a", "URGENTE", 1),
    ]).map((item) => item.id)
    expect(orden).toEqual(["urgente-a", "urgente-b", "siguiente", "despues", "sin"])
  })

  it("filtra por urgencia y deja leer la etiqueta exportada", () => {
    const filas = [fila("a", "URGENTE"), fila("b", null), fila("c", "DESPUES")]
    expect(filtrarPlan(filas, { urgencia: "URGENTE" }).map((item) => item.id)).toEqual(["a"])
    expect(filtrarPlan(filas, { urgencia: "SIN" }).map((item) => item.id)).toEqual(["b"])
    expect(urgenciaDeTexto("Después")).toBe("DESPUES")
    expect(urgenciaDeTexto("Sin urgencia")).toBeNull()
    expect(urgenciaDeTexto("prioridad")).toBeNull()
    expect(etiquetaUrgencia("SIGUIENTE")).toBe("Siguiente")
    const libro = filasExportables([{
      proyecto: "Escuela", area: "Marketing", actividad: "Pieza", responsable: "Ana", participantes: [], estado: "Pendiente", bloqueo: "", inicio: "", fin: "", horasEstimadas: "", horasReales: "", kpi: "", urgencia: "Urgente",
    }])
    expect(libro[0]).toContain("Urgencia")
    expect(libro[1]?.at(-1)).toBe("Urgente")
    expect(urgenciaDeTexto(libro[1]?.at(-1))).toBe("URGENTE")
  })

  it("Para ti y Mis tareas dejan las urgentes primero", () => {
    const pieza = (id: string, urgencia: string | null, actualizado: string): PiezaParaTi => ({
      code: id, title: id, tipo: "Tarea", espacio: "Escuela", asignado: "Ana", marca: "", actualizado, assigneeId: "ana", estado: "PENDIENTE", estadoEtiqueta: "Pendiente", sla: null, href: `/proyectos/p`, urgencia,
    })
    const orden = ordenarParaTi([
      pieza("vieja", "URGENTE", "2026-12-01T00:00:00.000Z"),
      pieza("nueva", null, "2026-12-07T00:00:00.000Z"),
      pieza("media", "SIGUIENTE", "2026-12-06T00:00:00.000Z"),
    ]).map((item) => item.code)
    expect(orden).toEqual(["vieja", "media", "nueva"])
    expect(combinarAsignaciones([], [pieza("b", "DESPUES", "2026-12-02T00:00:00.000Z"), pieza("a", "URGENTE", "2026-12-01T00:00:00.000Z")]).map((item) => item.code)).toEqual(["a", "b"])
  })

  it("anota el cambio de urgencia en el historial", () => {
    const antes = fotoTarea({ title: "Pieza", status: "PENDIENTE", urgencia: null })
    const despues = fotoTarea({ title: "Pieza", status: "PENDIENTE", urgencia: "URGENTE" })
    expect(diferenciasTarea(antes, despues)).toEqual([{ campo: "urgencia", valorAnterior: "", valorNuevo: "Urgente" }])
    expect(textoHistorial("urgencia", "", "Urgente")).toMatch(/Definió urgencia/)
    expect(textoHistorial("urgencia", "Urgente", "")).toMatch(/Quitó urgencia/)
  })
})
