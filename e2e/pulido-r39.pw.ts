import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"

const datos = JSON.parse(readFileSync("/tmp/ronda31.json", "utf8")) as { email: string; password: string; proyectoId: string }
const capturas = "/cursor/stores/store-ec2789dd-d495-4741-a531-10e0ce295e1b/planer/screenshots"

test("el plan y la documentación se leen enteros a 1280", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/login")
  await page.getByLabel("Correo").fill(datos.email)
  await page.getByRole("textbox", { name: "Contraseña" }).fill(datos.password)
  await page.getByRole("button", { name: "Ingresar" }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
  await page.goto("/plan")
  const fila = page.locator("[data-arrastre]").filter({ hasText: "Pieza ficticia de colorimetría" })
  const exito = fila.getByRole("button", { name: /KPI de éxito/ })
  await expect(exito).toBeVisible()
  const recortado = await exito.locator("span").evaluate((el) => el.scrollWidth > el.clientWidth + 2)
  expect(recortado).toBe(false)
  await page.screenshot({ path: `${capturas}/round39-filas.png`, fullPage: false })
  const vacia = page.locator("[data-arrastre]").filter({ hasText: "Seguimiento de la pieza" })
  await vacia.hover()
  await expect(vacia.getByRole("button", { name: "+ KPI operación" })).toBeVisible()
  await page.screenshot({ path: `${capturas}/round39-hover.png`, fullPage: false })
  await exito.click()
  await expect(page.getByTestId("popover-kpi")).toBeVisible()
  await page.screenshot({ path: `${capturas}/round39-popover.png`, fullPage: false })
  await page.goto(`/proyectos/${datos.proyectoId}`)
  await expect(page.getByRole("button", { name: "+ Agregar enlace" })).toBeVisible()
  await expect(page.getByLabel("URL del enlace del proyecto")).toHaveCount(0)
  await page.getByTestId("documentacion").screenshot({ path: `${capturas}/round39-documentacion.png` })
})
