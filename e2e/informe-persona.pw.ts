import { expect, test, type Page } from "@playwright/test"

const capturas = "/opt/cursor/artifacts"
const base = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:38471"

function datos() {
  const admin = process.env.PLAYWRIGHT_INFORME_ADMIN_EMAIL || ""
  const clave = process.env.PLAYWRIGHT_INFORME_PASSWORD || ""
  const agente = process.env.PLAYWRIGHT_INFORME_AGENTE_EMAIL || ""
  const proyecto = process.env.PLAYWRIGHT_INFORME_PROYECTO || ""
  const ana = process.env.PLAYWRIGHT_INFORME_ANA || ""
  const otro = process.env.PLAYWRIGHT_INFORME_OTRO || ""
  if (!admin || !clave || !agente || !proyecto || !ana || !otro) return null
  return { admin, clave, agente, proyecto, ana, otro }
}

async function entrar(page: Page, email: string, password: string) {
  const csrf = await page.request.get("/api/auth/csrf")
  const { csrfToken } = await csrf.json() as { csrfToken: string }
  const ingreso = await page.request.post("/api/auth/callback/credenciales", {
    form: { csrfToken, email, password, callbackUrl: `${base}/informes` },
  })
  expect(ingreso.status()).toBeLessThan(400)
}

async function captura(page: Page, selector: string, archivo: string, movil: boolean) {
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1366, height: 900 })
  await page.locator(selector).scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${capturas}/${archivo}`, fullPage: false })
}

test("el informe general y el de una persona", async ({ page }) => {
  const env = datos()
  test.skip(!env, "Sin usuarios del informe")
  if (!env) return
  const general = `/informes?semana=2026-W50&proyecto=${env.proyecto}`
  const deAna = `${general}&persona=${env.ana}`

  await entrar(page, env.admin, env.clave)
  await page.goto(general)
  await expect(page.getByRole("heading", { name: "Informe semanal" })).toBeVisible()
  await expect(page.getByTestId("informe-general")).toBeVisible()
  await expect(page.getByRole("link", { name: /Ana Ejemplo/ })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Campaña de ejemplo" })).toBeVisible()
  await captura(page, "[data-testid=informe-general]", "round55-general-desktop.png", false)
  await captura(page, "[data-testid=informe-general]", "round55-general-mobile.png", true)

  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto(deAna)
  await expect(page.getByRole("heading", { name: "Ana Ejemplo" })).toBeVisible()
  await expect(page.getByTestId("rotulo-semana")).toContainText("Semana 50 · 7–13 dic 2026")
  await expect(page.getByLabel("Semana").locator("option:checked")).toHaveText("Semana 50 · 7–13 dic 2026")
  await expect(page.getByRole("heading", { name: "Cómo va cada objetivo" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Más piezas publicadas" })).toBeVisible()
  await expect(page.getByText("2 / 5 piezas").first()).toBeVisible()
  await expect(page.getByRole("link", { name: "Publicar el reel" })).toBeVisible()
  await expect(page.getByText("Sin KPI").first()).toBeVisible()
  await expect(page.getByText("R55-1")).toBeVisible()
  await page.getByRole("heading", { name: "Ana Ejemplo" }).scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${capturas}/round55-persona-semana.png`, fullPage: false })
  await captura(page, "[data-testid=informe-persona]", "round55-admin-persona-desktop.png", false)
  await captura(page, "[data-testid=informe-persona]", "round55-admin-persona-mobile.png", true)

  await page.context().clearCookies()
  await entrar(page, env.agente, env.clave)
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto(deAna)
  await expect(page.getByRole("heading", { name: "Ana Ejemplo" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Publicar el reel" })).toBeVisible()
  await expect(page.getByText("Grabar el viernes")).toBeVisible()
  await captura(page, "[data-testid=informe-persona]", "round55-miembro-desktop.png", false)
  await captura(page, "[data-testid=informe-persona]", "round55-miembro-mobile.png", true)

  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto(`${general}&persona=${env.otro}`)
  await expect(page.getByText("No puede ver el informe de esa persona")).toBeVisible()
  await expect(page.getByTestId("informe-persona")).toHaveCount(0)
})
