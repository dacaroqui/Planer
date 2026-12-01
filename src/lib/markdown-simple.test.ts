import { describe, expect, it } from "vitest"
import { bloquesMarkdown } from "@/lib/markdown-simple"

describe("markdown simple", () => {
  it("lee título, negrita, lista y enlace", () => {
    const bloques = bloquesMarkdown("# Guion\n\nLa **marca** se ve.\n- Dato\n[Referencia](https://cifes.edu.co)")
    expect(bloques[0]).toMatchObject({ tipo: "h", nivel: 1 })
    expect(bloques[2].trozos.some((trozo) => trozo.tipo === "fuerte" && trozo.texto === "marca")).toBe(true)
    expect(bloques[3]).toMatchObject({ tipo: "li" })
    expect(bloques[4].trozos[0]).toMatchObject({ tipo: "enlace", href: "https://cifes.edu.co/" })
  })
})
