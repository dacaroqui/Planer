import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  coincidirResponsable,
  contarVideos,
  diasHabiles,
  enriquecerPiezas,
  filasDesdeCsv,
  llenarVacios,
  lunesDe,
  marcaEnlace,
  progresoPersona,
  progresoSemana,
  urlPublica,
} from "@/lib/contenidos"

const csv = readFileSync("fixtures/contenidos-zz.csv", "utf8")
const cifes = readFileSync("fixtures/brief-cifes-zz.csv", "utf8")
const luvania = readFileSync("fixtures/brief-luvania-zz.csv", "utf8")

describe("importación de contenidos", () => {
  it("lee el fixture ficticio y tolera acentos en los encabezados", () => {
    const { piezas, errores } = filasDesdeCsv(csv)
    expect(errores).toEqual([])
    expect(piezas).toHaveLength(20)
    expect(piezas[0]).toMatchObject({ codigo: "ZZ-1", frente: "ESCUELA_CIFES", tipo: "Video", fechaEntrega: "2026-11-30", responsable: "Valeria" })
    expect(piezas.find((pieza) => pieza.codigo === "ZZ-5")?.frente).toBe("CIFES_CLINICA")
    expect(piezas.find((pieza) => pieza.codigo === "ZZ-6")?.frente).toBe("LUVANIA_CLINICA")
    expect(piezas.filter((pieza) => pieza.tipo === "Video")).toHaveLength(14)
  })

  it("enriquece el guion por código y no pisa un campo ya lleno", () => {
    const { piezas } = filasDesdeCsv(csv)
    enriquecerPiezas(piezas, [cifes, luvania])
    expect(piezas[0].guion).toMatch(/Guion ficticio/)
    expect(piezas[0].kpiExito).toBe("Reproducciones 1000")
    expect(piezas.find((pieza) => pieza.codigo === "ZZ-6")?.notas).toBe("Nota Luvania")
    const patch = llenarVacios({ titulo: "Ya escrito", guion: "", canal: "Instagram" }, { titulo: "Otro", guion: "Nuevo", canal: "TikTok" })
    expect(patch).toEqual({ guion: "Nuevo" })
  })

  it("empareja por el primer nombre sin acentos y deja fuera al desconocido", () => {
    const usuarios = [{ id: "u1", name: "Valería Ejemplo" }, { id: "u2", name: "Oscar Ejemplo" }]
    expect(coincidirResponsable("valeria", usuarios)?.id).toBe("u1")
    expect(coincidirResponsable("Nadie Inventado", usuarios)).toBeNull()
  })

  it("cuenta solo videos y la meta semanal de lunes a sábado", () => {
    const filas = [
      { tipo: "Video", estado: "HECHA" as const, responsableId: "u1", fechaEntrega: "2026-11-30" },
      { tipo: "Reserva", estado: "HECHA" as const, responsableId: "u1", fechaEntrega: "2026-11-30" },
      { tipo: "Video", estado: "PENDIENTE" as const, responsableId: "u1", fechaEntrega: "2026-11-30" },
    ]
    const delDia = contarVideos(filas, "2026-11-30")
    expect(delDia).toHaveLength(2)
    expect(progresoPersona(delDia.filter((fila) => fila.estado === "HECHA").length, 3)).toMatchObject({ hechos: 1, meta: 3 })
    expect(diasHabiles(lunesDe("2026-11-30"), "2026-12-06")).toBe(6)
    expect(progresoSemana(1, 2, 3, 6)).toMatchObject({ hechos: 1, meta: 36 })
  })

  it("acepta http(s) y reconoce el dominio del enlace", () => {
    expect(urlPublica("https://drive.google.com/file/d/1")).toMatch(/^https:\/\/drive/)
    expect(urlPublica("javascript:alert(1)")).toBeNull()
    expect(marcaEnlace("https://www.figma.com/board/abc")).toBe("figma")
    expect(marcaEnlace("https://youtu.be/abc")).toBe("youtube")
    expect(marcaEnlace("https://ejemplo.com/pieza")).toBe("generico")
  })
})
