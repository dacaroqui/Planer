import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  coincidirResponsable,
  destinoResponsable,
  resumenAsignacion,
  contarVideos,
  diasHabiles,
  enriquecerPiezas,
  filasDesdeCsv,
  llenarVacios,
  lunesDe,
  marcaEnlace,
  progresoPersona,
  progresoSemana,
  linkVideoValido,
  miniaturaVideo,
  colorAnillo,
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
    expect(coincidirResponsable("valeria", usuarios).usuario?.id).toBe("u1")
    expect(coincidirResponsable("Nadie Inventado", usuarios).usuario).toBeNull()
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

  it("salta las líneas de título, la hora de la fecha y el KPI menos específico", () => {
    const real = readFileSync("fixtures/produccion-titulo-zz.csv", "utf8")
    const { piezas, errores } = filasDesdeCsv(real)
    expect(errores).toEqual([])
    expect(piezas).toHaveLength(2)
    expect(piezas[0]).toMatchObject({ codigo: "ZZ-T1", fechaEntrega: "2026-12-01", kpiExito: "Reproducciones reales" })
    expect(piezas[1].fechaEntrega).toBe("2026-12-02")
    enriquecerPiezas(piezas, [readFileSync("fixtures/brief-produccion-zz.csv", "utf8")])
    expect(piezas[0].guion).toMatch(/dato ficticio/)
    expect(piezas[0].notas).toMatch(/dato ficticio/)
    expect(piezas[0].referenciaUrl).toMatch(/drive\.google/)
    expect(piezas[0].kpiExito).toBe("Reproducciones reales")
  })

  it("deja sin asignar un nombre ambiguo y usa el correo forzado", () => {
    const usuarios = [
      { id: "a", name: "Oscar Ejemplo", email: "oscar.ejemplo@cifes.edu.co" },
      { id: "b", name: "Oscar Prueba", email: "oscar.prueba@cifes.edu.co" },
      { id: "c", name: "Oscar Alterno", email: "oscar.alterno@cifes.edu.co" },
    ]
    expect(coincidirResponsable("Oscar", usuarios)).toMatchObject({ usuario: null, ambiguo: true })
    expect(coincidirResponsable("Oscar Ejemplo", usuarios).usuario?.id).toBe("a")
    expect(coincidirResponsable("Oscar", usuarios, { oscar: "oscar.alterno@cifes.edu.co" }).usuario?.id).toBe("c")
  })

  it("asigna a un correo de invitación pendiente y no deja sin responsable", () => {
    const usuarios = [
      { id: "o", name: "Oscar", email: "audiovisual2@cifes.edu.co" },
      { id: "p", name: "Oscar prueba", email: "oscarprueba@cifes.edu.co" },
    ]
    const overrides = { valeria: "comunity1@cifes.edu.co", marco: "comunity2@cifes.edu.co" }
    const destinos = [
      destinoResponsable("Valeria", usuarios, overrides),
      destinoResponsable("Marco", usuarios, overrides),
      destinoResponsable("Oscar", usuarios, overrides),
    ]
    expect(destinos[0]).toMatchObject({ tipo: "pendiente", email: "comunity1@cifes.edu.co", nombre: "Valeria" })
    expect(destinos[1]).toMatchObject({ tipo: "pendiente", email: "comunity2@cifes.edu.co", nombre: "Marco" })
    expect(destinos[2]).toMatchObject({ tipo: "usuario", nombre: "Oscar" })
    expect(resumenAsignacion(destinos)).toMatchObject({
      personas: { Valeria: 1, Marco: 1, Oscar: 1 },
      sinAsignar: 0,
      sinCoincidencia: [],
      ambiguos: [],
    })
  })

  it("acepta el link del video solo por https", () => {
    expect(linkVideoValido("https://drive.google.com/file/d/pieza")).toMatch(/^https:\/\/drive/)
    expect(linkVideoValido("https://equipo.sharepoint.com/sites/cifes/video")).toMatch(/sharepoint/)
    expect(linkVideoValido("https://teams.microsoft.com/l/mensaje")).toMatch(/teams/)
    expect(linkVideoValido("https://www.youtube.com/watch?v=pieza")).toMatch(/youtube/)
    expect(linkVideoValido("https://www.instagram.com/reel/pieza")).toMatch(/instagram/)
    expect(linkVideoValido("https://www.tiktok.com/@cifes/video/1")).toMatch(/tiktok/)
    expect(linkVideoValido("http://drive.google.com/file/d/pieza")).toBeNull()
    expect(linkVideoValido("javascript:alert(1)")).toBeNull()
    expect(miniaturaVideo("https://www.youtube.com/watch?v=pieza01")?.src).toBe("https://img.youtube.com/vi/pieza01/mqdefault.jpg")
    expect(miniaturaVideo("https://youtu.be/pieza02")?.src).toContain("pieza02")
    expect(miniaturaVideo("https://drive.google.com/file/d/abc123/view")?.src).toBe("https://drive.google.com/thumbnail?id=abc123")
    expect(miniaturaVideo("https://drive.google.com/file/d/abc123/view")?.origen).toBe("drive")
    expect(miniaturaVideo("https://www.tiktok.com/@cifes/video/1")?.src).toBeNull()
    expect(colorAnillo(3, 3, 9)).toBe("verde")
    expect(colorAnillo(1, 3, 10)).toBe("ambar")
    expect(colorAnillo(0, 3, 15)).toBe("rojo")
    expect(colorAnillo(0, 3, 9)).toBe("ambar")
  })

  it("acepta http(s) y reconoce el dominio del enlace", () => {
    expect(urlPublica("https://drive.google.com/file/d/1")).toMatch(/^https:\/\/drive/)
    expect(urlPublica("javascript:alert(1)")).toBeNull()
    expect(marcaEnlace("https://www.figma.com/board/abc")).toBe("figma")
    expect(marcaEnlace("https://teams.microsoft.com/l/channel/ejemplo")).toBe("teams")
    expect(marcaEnlace("https://youtu.be/abc")).toBe("youtube")
    expect(marcaEnlace("https://ejemplo.com/pieza")).toBe("generico")
  })
})
