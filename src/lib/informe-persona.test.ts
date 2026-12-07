import { describe, expect, it } from "vitest"
import type { Actor } from "@/lib/domain"
import { armarInformePersonaDatos, cuboTarea, puedeVerInformePersona, resumenPersona, senalCumplimiento, type TareaCorte } from "@/lib/informe-persona"

const corte = { desde: "2026-12-07", hasta: "2026-12-13" }
const hoy = "2026-12-09"

function actor(parcial: Partial<Actor>): Actor {
  return {
    id: "u",
    email: "ana@cifes.edu.co",
    name: "Ana",
    role: "AGENTE",
    team: "MARKETING",
    areaId: "a",
    active: true,
    isAdmin: false,
    memberships: [{ team: "MARKETING", role: "AGENTE" }],
    ...parcial,
  }
}

function tarea(parcial: Partial<TareaCorte> & Pick<TareaCorte, "id" | "titulo">): TareaCorte {
  return {
    estado: "PENDIENTE",
    hecha: false,
    vence: null,
    cerrada: null,
    urgencia: null,
    proyecto: "Campaña",
    objetivoId: null,
    objetivo: null,
    entregable: null,
    kpiNombre: null,
    kpiActual: null,
    kpiMeta: null,
    kpiUnidad: "",
    personas: ["ana"],
    pieza: null,
    ...parcial,
  }
}

describe("informe por persona", () => {
  it("separa lo terminado, lo en curso, lo vencido y lo próximo", () => {
    expect(cuboTarea(tarea({ id: "1", titulo: "Lista", hecha: true, estado: "HECHA", cerrada: "2026-12-08", vence: "2026-12-08" }), corte, hoy)).toBe("termino")
    expect(cuboTarea(tarea({ id: "2", titulo: "Vieja", hecha: true, estado: "HECHA", cerrada: "2026-11-01" }), corte, hoy)).toBeNull()
    expect(cuboTarea(tarea({ id: "3", titulo: "Atrasada", vence: "2026-12-01" }), corte, hoy)).toBe("vencido")
    expect(cuboTarea(tarea({ id: "4", titulo: "El lunes", vence: "2026-12-07" }), corte, hoy)).toBe("vencido")
    expect(cuboTarea(tarea({ id: "5", titulo: "El viernes", vence: "2026-12-11" }), corte, hoy)).toBe("proximo")
    expect(cuboTarea(tarea({ id: "6", titulo: "Activa", estado: "EN_CURSO" }), corte, hoy)).toBe("curso")
    expect(cuboTarea(tarea({ id: "7", titulo: "Luego", vence: "2026-12-20" }), corte, hoy)).toBeNull()
  })

  it("marca a tiempo, tarde y vencido sin contar dos veces lo que sigue abierto a futuro", () => {
    expect(senalCumplimiento(tarea({ id: "1", titulo: "A", hecha: true, cerrada: "2026-12-08", vence: "2026-12-10" }), corte, hoy)).toBe("a_tiempo")
    expect(senalCumplimiento(tarea({ id: "2", titulo: "B", hecha: true, cerrada: "2026-12-10", vence: "2026-12-08" }), corte, hoy)).toBe("tarde")
    expect(senalCumplimiento(tarea({ id: "3", titulo: "C", vence: "2026-12-08" }), corte, hoy)).toBe("vencido")
    expect(senalCumplimiento(tarea({ id: "4", titulo: "D", vence: "2026-12-12" }), corte, hoy)).toBeNull()
    expect(senalCumplimiento(tarea({ id: "5", titulo: "E", vence: "2026-12-11" }), corte, "2026-12-20")).toBe("vencido")
  })

  it("arma objetivos, huecos, piezas y el resumen de la persona", () => {
    const piezas = armarInformePersonaDatos([
      tarea({ id: "1", titulo: "Publicar", hecha: true, estado: "HECHA", cerrada: "2026-12-08", vence: "2026-12-08", urgencia: "URGENTE", objetivoId: "o1", objetivo: "Más piezas", entregable: "Semana", kpiNombre: "Piezas", kpiActual: 2, kpiMeta: 5, kpiUnidad: "piezas", pieza: { codigo: "ZZ-1", frente: "ESCUELA_CIFES", tipo: "Video", canal: "Instagram", fechaEntrega: "2026-12-08", fechaPublicacion: null } }),
      tarea({ id: "2", titulo: "Guion", estado: "EN_CURSO", vence: "2026-12-11", objetivoId: "o1", objetivo: "Más piezas" }),
      tarea({ id: "3", titulo: "Atraso", vence: "2026-12-01" }),
      tarea({ id: "4", titulo: "Después", vence: "2026-12-20" }),
    ], [{ id: "o1", titulo: "Más piezas", kpis: [{ nombre: "Piezas publicadas", actual: 2, meta: 5, unidad: "piezas" }] }], corte, hoy)
    expect(piezas.termino.map((item) => item.titulo)).toEqual(["Publicar"])
    expect(piezas.termino[0]?.kpi).toBe("2 / 5 piezas")
    expect(piezas.proximo.map((item) => item.titulo)).toEqual(["Guion"])
    expect(piezas.proximo[0]).toMatchObject({ sinKpi: true, sinUrgencia: true, sinFecha: false })
    expect(piezas.vencido.map((item) => item.titulo)).toEqual(["Atraso"])
    expect(piezas.pendientesDespues).toBe(1)
    expect(piezas.huecos).toEqual({ sinKpi: 2, sinFecha: 0, sinUrgencia: 2 })
    expect(piezas.cumplimiento).toEqual({ aTiempo: 1, tarde: 0, vencido: 1 })
    expect(piezas.objetivos).toEqual([{
      id: "o1",
      titulo: "Más piezas",
      hechas: 1,
      total: 2,
      kpis: [{ nombre: "Piezas publicadas", medida: "2 / 5 piezas", avance: 40 }],
    }])
    expect(piezas.piezas.map((item) => item.codigo)).toEqual(["ZZ-1"])
    expect(resumenPersona([
      tarea({ id: "1", titulo: "Publicar", hecha: true, estado: "HECHA", cerrada: "2026-12-08", personas: ["ana", "lina"] }),
      tarea({ id: "2", titulo: "Otra", vence: "2026-12-01", personas: ["lina"] }),
    ], "ana", corte, hoy)).toEqual({ termino: 1, curso: 0, vencido: 0, proximo: 0 })
  })

  it("deja el informe propio al miembro y el de su equipo al líder", () => {
    const ana = actor({ id: "ana" })
    const lina = actor({ id: "lina", name: "Lina", role: "LIDER", isAdmin: false, memberships: [{ team: "MARKETING", role: "LIDER" }] })
    const admin = actor({ id: "admin", role: "ADMINISTRADOR", isAdmin: true, memberships: [] })
    const observador = actor({ role: "OBSERVADOR", memberships: [{ team: "MARKETING", role: "OBSERVADOR" }] })
    const agente = { id: "ana", teams: ["MARKETING" as const], roles: ["AGENTE" as const] }
    const otro = { id: "otto", teams: ["DESARROLLO" as const], roles: ["AGENTE" as const] }
    expect(puedeVerInformePersona(ana, agente)).toBe(true)
    expect(puedeVerInformePersona(ana, otro)).toBe(false)
    expect(puedeVerInformePersona(lina, agente)).toBe(true)
    expect(puedeVerInformePersona(lina, otro)).toBe(false)
    expect(puedeVerInformePersona(admin, otro)).toBe(true)
    expect(puedeVerInformePersona(observador, agente)).toBe(false)
  })
})
