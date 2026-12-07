import { expect, test, type Page } from "@playwright/test"

const capturas = "/opt/cursor/artifacts"
const base = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:38471"

type Sesion = { email: string; password: string; tarea: string; titulo: string }

function sesion(prefijo: "AGENTE" | "LIDER"): Sesion | null {
  const email = process.env[`PLAYWRIGHT_${prefijo}_EMAIL`] || ""
  const password = process.env[`PLAYWRIGHT_${prefijo}_PASSWORD`] || ""
  const tarea = process.env[`PLAYWRIGHT_${prefijo}_TAREA`] || ""
  const titulo = process.env[`PLAYWRIGHT_${prefijo}_TITULO`] || ""
  if (!email || !password || !tarea || !titulo) return null
  return { email, password, tarea, titulo }
}

async function entrar(page: Page, email: string, password: string) {
  const csrf = await page.request.get("/api/auth/csrf")
  const { csrfToken } = await csrf.json() as { csrfToken: string }
  const ingreso = await page.request.post("/api/auth/callback/credenciales", {
    form: { csrfToken, email, password, callbackUrl: `${base}/plan` },
  })
  expect(ingreso.status()).toBeLessThan(400)
}

test.describe("urgencia en el plan", () => {
  test.describe.configure({ mode: "serial" })

  test("un agente activa el chip con clic y con teclado aunque no pueda arrastrar", async ({ page }) => {
    const datos = sesion("AGENTE")
    test.skip(!datos, "Sin usuario agente de la ronda 54b")
    if (!datos) return
    await entrar(page, datos.email, datos.password)
    await page.goto("/plan")
    await page.getByRole("button", { name: "Mis tareas" }).click()
    const fila = page.locator(`[data-arrastre="${datos.tarea}"]`)
    await expect(fila).toBeVisible()
    await expect(fila).not.toHaveAttribute("role", "button")
    await expect(fila).not.toHaveAttribute("aria-disabled", "true")
    await expect(page.getByRole("button", { name: `Arrastrar ${datos.titulo}` })).toHaveCount(0)
    const chip = fila.locator(`button[aria-label^="Urgencia de ${datos.titulo}"]`)
    await expect(chip).toBeEnabled()
    await fila.scrollIntoViewIfNeeded()
    await page.mouse.move(0, 0)
    await expect(chip).toHaveCSS("opacity", "0")
    await page.screenshot({ path: `${capturas}/round54b-plan-sin-hover.png`, fullPage: false })
    await fila.hover()
    await expect(chip).toHaveCSS("opacity", "1")
    await expect(chip).toContainText("Urgencia")
    await page.screenshot({ path: `${capturas}/round54b-plan-hover.png`, fullPage: false })
    await chip.focus()
    await page.keyboard.press("Enter")
    const menu = page.getByRole("menu", { name: `Elegir urgencia de ${datos.titulo}` })
    await expect(menu).toBeVisible()
    await menu.getByRole("menuitem", { name: "Urgente" }).focus()
    const guardado = page.waitForResponse((respuesta) => respuesta.url().includes("/plan") && respuesta.request().method() === "POST")
    await page.keyboard.press("Enter")
    await guardado
    await expect(chip).toContainText("Urgente")
    await page.goto(`/plan/tarea/${datos.tarea}`)
    const detalle = page.getByRole("button", { name: new RegExp(`^Urgencia de ${datos.titulo}`) })
    await expect(detalle).toContainText("Urgente")
    await detalle.click()
    await page.getByRole("menuitem", { name: "Sin urgencia" }).click()
    const historial = page.locator("#historial")
    await expect(historial.getByText(/Quitó urgencia/)).toBeVisible()
    await historial.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${capturas}/round54b-historial.png`, fullPage: false })
  })

  test("un líder arrastra la fila y el historial se refresca al guardar", async ({ page }) => {
    const datos = sesion("LIDER")
    test.skip(!datos, "Sin usuario líder de la ronda 54b")
    if (!datos) return
    await entrar(page, datos.email, datos.password)
    await page.goto("/plan")
    await page.getByRole("button", { name: "Mis tareas" }).click()
    const fila = page.locator(`[data-arrastre="${datos.tarea}"]`)
    await expect(fila).toBeVisible()
    await expect(fila).not.toHaveAttribute("aria-disabled", "true")
    await expect(page.getByRole("button", { name: `Arrastrar ${datos.titulo}`, exact: true })).toBeVisible()
    const chip = fila.locator(`button[aria-label^="Urgencia de ${datos.titulo}"]`)
    await fila.hover()
    await chip.click()
    const guardado = page.waitForResponse((respuesta) => respuesta.url().includes("/plan") && respuesta.request().method() === "POST")
    await page.getByRole("menuitem", { name: "Siguiente" }).click()
    await guardado
    await expect(chip).toContainText("Siguiente")
    await page.goto(`/plan/tarea/${datos.tarea}`)
    await expect(page.locator("#historial").getByText(/Definió urgencia: Siguiente/)).toBeVisible()
  })
})
