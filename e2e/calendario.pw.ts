import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"
import { DateTime } from "luxon"
import { colorAnillo } from "../src/lib/contenidos"

const datos = JSON.parse(readFileSync("/tmp/ronda31.json", "utf8")) as { email: string; password: string }
const capturas = "/cursor/stores/store-ec2789dd-d495-4741-a531-10e0ce295e1b/planer/screenshots"

test("el calendario muestra anillos, miniaturas y lo atrasado", async ({ page }) => {
  const hoy = DateTime.now().setZone("America/Bogota").toISODate() || ""
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto("/login")
  await page.getByLabel("Correo").fill(datos.email)
  await page.getByRole("textbox", { name: "Contraseña" }).fill(datos.password)
  await page.getByRole("button", { name: "Ingresar" }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
  await page.goto("/plan")
  await page.getByTestId("toggle-contenidos").click()
  await expect(page.getByTestId("calendario-contenidos")).toBeVisible()
  await expect(page.getByTestId("resumen-semana")).toContainText(/Hechas/)
  await expect(page.getByTestId(`columna-${hoy}`)).toBeVisible()
  await expect(page.getByTestId("pieza-R34-YT").locator("img")).toBeVisible()
  const hora = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "America/Bogota" }).format(new Date()))
  await expect(page.locator("[data-testid^='tarjeta-']", { hasText: "Ana Ejemplo" }).locator(`[data-anillo=${colorAnillo(0, 3, hora)}]`)).toBeVisible()
  await expect(page.locator("[data-testid^='tarjeta-']", { hasText: "Oscar Ejemplo" }).locator("[data-anillo=ambar]")).toBeVisible()
  await expect(page.getByTestId("pieza-R32-1")).toContainText("sin evidencia")
  await page.screenshot({ path: `${capturas}/round34-calendario.png`, fullPage: false })
  await page.getByTestId("tarjetas-persona").screenshot({ path: `${capturas}/round34-anillos.png` })
  await page.getByTestId("pieza-R34-YT").scrollIntoViewIfNeeded()
  await page.getByTestId(`columna-${hoy}`).screenshot({ path: `${capturas}/round34-miniaturas.png` })
  await page.getByTestId("semana-anterior").click()
  await expect(page.getByTestId("pieza-R34-AT")).toContainText("sin evidencia")
  await expect(page.getByText(/\d+ atrasado/).first()).toBeVisible()
  await page.screenshot({ path: `${capturas}/round34-atrasado.png`, fullPage: false })
  await page.getByTestId("hoy").click()
  await page.setViewportSize({ width: 700, height: 900 })
  const desborda = await page.getByTestId("calendario-contenidos").evaluate((el) => el.scrollWidth > el.clientWidth + 8)
  expect(desborda).toBe(true)
  await page.screenshot({ path: `${capturas}/round34-movil.png`, fullPage: false })
})
