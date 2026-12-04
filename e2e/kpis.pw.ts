import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"

const datos = JSON.parse(readFileSync("/tmp/ronda31.json", "utf8")) as { email: string; password: string; tareaId: string }
const capturas = "/cursor/stores/store-ec2789dd-d495-4741-a531-10e0ce295e1b/planer/screenshots"

test("el plan y la tarea muestran el KPI de éxito y el de operación", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto("/login")
  await page.getByLabel("Correo").fill(datos.email)
  await page.getByRole("textbox", { name: "Contraseña" }).fill(datos.password)
  await page.getByRole("button", { name: "Ingresar" }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
  await page.goto("/plan")
  const fila = page.locator("[data-arrastre]").filter({ hasText: "Pieza ficticia de colorimetría" })
  await expect(fila.getByRole("button", { name: /KPI de éxito/ })).toBeVisible()
  await expect(fila.getByRole("button", { name: /KPI de operación/ })).toBeVisible()
  await page.screenshot({ path: `${capturas}/round37-filas.png`, fullPage: false })
  const vacia = page.locator("[data-arrastre]").filter({ hasText: "Seguimiento de la pieza" })
  await vacia.hover()
  await expect(vacia.getByRole("button", { name: "+ KPI operación" })).toBeVisible()
  await page.screenshot({ path: `${capturas}/round37-hover.png`, fullPage: false })
  await page.goto(`/plan/tarea/${datos.tareaId}`)
  await expect(page.getByRole("button", { name: /Reproducciones/ })).toBeVisible()
  await expect(page.getByRole("button", { name: /Publicar a tiempo/ })).toBeVisible()
  await page.screenshot({ path: `${capturas}/round37-tarea.png`, fullPage: false })
})
