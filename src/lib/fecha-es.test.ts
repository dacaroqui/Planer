import { describe, expect, it } from "vitest"
import { fechaVisible, leerFecha, leerHora, redDeUrl } from "@/lib/fecha-es"

describe("fechas en es-CO y redes", () => {
  it("muestra dd/mm/aaaa y hora de 24 horas", () => {
    expect(fechaVisible("2026-12-08")).toBe("08/12/2026")
    expect(leerFecha("08/12/2026")).toBe("2026-12-08")
    expect(leerFecha("8/12/2026")).toBe("2026-12-08")
    expect(leerHora("8:00")).toBe("08:00")
    expect(leerHora("17:00")).toBe("17:00")
    expect(leerHora("25:00")).toBeNull()
  })

  it("detecta la red del enlace", () => {
    expect(redDeUrl("https://www.instagram.com/p/abc")).toBe("IG")
    expect(redDeUrl("https://www.tiktok.com/@cifes/video/1")).toBe("TikTok")
    expect(redDeUrl("https://youtu.be/abc")).toBe("YouTube")
    expect(redDeUrl("https://www.linkedin.com/posts/abc")).toBe("LinkedIn")
    expect(redDeUrl("https://cifes.edu.co/pieza")).toBe("otra")
  })
})
