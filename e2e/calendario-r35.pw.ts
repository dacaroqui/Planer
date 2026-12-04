import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"
import { DateTime } from "luxon"

const datos = JSON.parse(readFileSync("/tmp/ronda31.json", "utf8")) as { email: string; password: string }
const capturas = "/cursor/stores/store-ec2789dd-d495-4741-a531-10e0ce295e1b/planer/screenshots"

test("el calendario cabe a 1280 y el link se edita en un popover", async ({ page }) => {
  const hoy = DateTime.now().setZone("America/Bogota").toISODate() || ""
  await page.addInitScript(() => localStorage.removeItem("contenidos-sidebar"))
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/login")
  await page.getByLabel("Correo").fill(datos.email)
  await page.getByRole("textbox", { name: "Contraseña" }).fill(datos.password)
  await page.getByRole("button", { name: "Ingresar" }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
  await page.goto("/plan")
  await page.getByTestId("toggle-contenidos").click()
  await expect(page.getByRole("button", { name: "Expandir menú" })).toBeVisible()
  await expect(page.getByTestId("calendario-contenidos")).toHaveAttribute("data-domingo", "colapsado")
  const ancho = await page.getByTestId(`columna-${hoy}`).evaluate((el) => el.getBoundingClientRect().width)
  expect(ancho).toBeGreaterThanOrEqual(170)
  await expect(page.getByTestId("pieza-R35-MA").getByRole("link")).toHaveAttribute("title", /título largo/)
  await expect(page.getByTestId("pieza-R34-DR")).toContainText("Ver en Drive")
  await expect(page.getByTestId("tarjetas-persona").locator("article")).toHaveCount(4)
  await page.screenshot({ path: `${capturas}/round35-calendario.png`, fullPage: false })
  await page.getByTestId("tarjetas-persona").screenshot({ path: `${capturas}/round35-personas.png` })
  await page.getByTestId("pieza-R32-1").getByRole("button", { name: "Marcar hecha R32-1" }).click()
  const popover = page.getByTestId("popover-link-R32-1")
  await expect(popover).toBeVisible()
  await expect(popover).toContainText("Pega el link del video como evidencia")
  const caja = await popover.evaluate((el) => el.getBoundingClientRect().width)
  expect(caja).toBeGreaterThanOrEqual(320)
  await page.screenshot({ path: `${capturas}/round35-popover.png`, fullPage: false })
  await page.keyboard.press("Escape")
  await expect(popover).toBeHidden()
  await page.getByTestId("semana-anterior").click()
  await expect(page.locator("[data-testid^='tarjeta-']").first()).toContainText(/semana/)
  await expect(page.locator("[data-testid^='tarjeta-']").first()).not.toContainText("hoy")
  await page.screenshot({ path: `${capturas}/round35-semana.png`, fullPage: false })
  await page.getByTestId("hoy").click()
  await page.setViewportSize({ width: 700, height: 900 })
  const desborda = await page.getByTestId("calendario-contenidos").evaluate((el) => el.scrollWidth > el.clientWidth + 8)
  expect(desborda).toBe(true)
  await page.screenshot({ path: `${capturas}/round35-movil.png`, fullPage: false })
})
