import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { TEXTO_CUMPLIMIENTO } from "@/lib/entregables"
import { pdfInforme, pdfInformePersona, type InformePdf } from "@/lib/informe-pdf"

const ejemplo: InformePdf = {
  semana: "2026-W48",
  rotulo: "Semana 48 · 23–29 nov 2026",
  desde: "23/11/2026",
  hasta: "29/11/2026",
  cumplimiento: 40,
  formula: TEXTO_CUMPLIMIENTO,
  aTiempo: 1,
  enRiesgo: 0,
  vencidos: 1,
  proyectos: [{
    nombre: "Escuela de ejemplo",
    area: "Marketing",
    porcentaje: 50,
    estado: "En riesgo",
    horasEstimadas: 8,
    horasReales: 3,
    entregables: [{ nombre: "Pieza de ejemplo", porcentaje: 50, estado: "A tiempo", fecha: "20/12/2026" }],
    hechasSemana: ["Publicar la pieza"],
    planeadas: ["Cerrar el guion"],
    vencidas: [],
    kpisVinculados: [{ nombre: "Tasa de respuesta", medida: "Tasa de respuesta · Línea base" }],
  }],
  kpis: [{ nombre: "Asistencia de ejemplo", ambito: "CIFES", medida: "Línea base", estado: "En línea base" }],
}

describe("informe semanal", () => {
  it("genera un PDF con la marca, la semana y el proyecto de ejemplo", async () => {
    const buffer = await pdfInforme(ejemplo)
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-")
    const dir = mkdtempSync(join(tmpdir(), "informe-"))
    const archivo = join(dir, "informe.pdf")
    writeFileSync(archivo, buffer)
    const texto = execFileSync("pdftotext", ["-layout", archivo, "-"], { encoding: "utf8" })
    expect(texto).toContain("CIFES")
    expect(texto).toContain("Luvania")
    expect(texto).toContain("Semana 48 · 23–29 nov 2026")
    expect(texto).not.toContain("Week")
    expect(texto).toContain("Escuela de ejemplo")
    expect(texto).toContain("Asistencia de ejemplo")
    expect(texto).toContain("Línea base")
    expect(texto).toContain("No es el promedio")
    expect(texto).toContain("Tasa de respuesta")
    const info = execFileSync("pdfinfo", [archivo], { encoding: "utf8" })
    const paginas = Number(info.match(/Pages:\s+(\d+)/)?.[1] || 0)
    expect(paginas).toBeGreaterThanOrEqual(3)
  })

  it("genera el PDF de una persona con objetivo, hueco y pieza", async () => {
    const buffer = await pdfInformePersona({
      nombre: "Ana Informe",
      semana: "2026-W50",
      rotulo: "Semana 50 · 7–13 dic 2026",
      desde: "07/12/2026",
      hasta: "13/12/2026",
      termino: [{ titulo: "Publicar la pieza de ejemplo", proyecto: "Campaña de ejemplo", objetivo: "Más piezas de ejemplo", entregable: "Piezas de la semana", kpi: "2 / 5 piezas" }],
      curso: [],
      vencido: [],
      proximo: [{ titulo: "Guion pendiente", proyecto: "Campaña de ejemplo", vence: "2026-12-11" }],
      cumplimiento: { aTiempo: 1, tarde: 0, vencido: 0 },
      huecos: { sinKpi: 1, sinFecha: 0, sinUrgencia: 1 },
      objetivos: [{ titulo: "Más piezas de ejemplo", hechas: 1, total: 2, kpis: [{ nombre: "Piezas publicadas", medida: "2 / 5 piezas", avance: 40 }] }],
      piezas: [{ codigo: "ZZ-55", titulo: "Publicar la pieza de ejemplo", frente: "Escuela CIFES", tipo: "Video", fechaEntrega: "2026-12-08" }],
    })
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-")
    const dir = mkdtempSync(join(tmpdir(), "informe-persona-"))
    const archivo = join(dir, "informe.pdf")
    writeFileSync(archivo, buffer)
    const texto = execFileSync("pdftotext", ["-layout", archivo, "-"], { encoding: "utf8" })
    expect(texto).toContain("Ana Informe")
    expect(texto).toContain("Semana 50 · 7–13 dic 2026")
    expect(texto).not.toContain("Week")
    expect(texto).toContain("Más piezas de ejemplo")
    expect(texto).toContain("Sin KPI 1")
    expect(texto).toContain("ZZ-55")
  })

  it("deja pdfkit fuera del bundle y no usa Helvetica en los estilos", () => {
    const config = readFileSync("next.config.ts", "utf8")
    const ruta = readFileSync("src/app/api/informes/route.ts", "utf8")
    const documento = readFileSync("src/lib/informe-pdf.tsx", "utf8")
    expect(config).toContain("serverExternalPackages")
    expect(config).toContain('"pdfkit"')
    expect(config).toContain('"@react-pdf/renderer"')
    expect(config).toContain('"/api/informes"')
    expect(config).toContain("./src/lib/fonts/**/*")
    expect(config).toContain("./node_modules/pdfkit/js/standard-fonts/**/*")
    expect(ruta).toContain('runtime = "nodejs"')
    expect(documento).toContain('fontStyle: "italic"')
    expect(documento).toContain("fontWeight: 700")
    expect(documento).not.toContain("Helvetica")
  })
})