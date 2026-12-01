import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"

const datos = JSON.parse(readFileSync("/tmp/ronda31.json", "utf8")) as { email: string; password: string; proyectoId: string }
const capturas = "/cursor/stores/store-ec2789dd-d495-4741-a531-10e0ce295e1b/planer/screenshots"

test("la página del proyecto reúne la documentación", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 })
  await page.goto("/login")
  await page.getByLabel("Correo").fill(datos.email)
  await page.getByRole("textbox", { name: "Contraseña" }).fill(datos.password)
  await page.getByRole("button", { name: "Ingresar" }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
  await page.goto(`/proyectos/${datos.proyectoId}`)
  const seccion = page.getByTestId("documentacion")
  await expect(seccion.getByRole("heading", { name: "Documentación" })).toBeVisible()
  await expect(seccion.getByText("Guion de la escuela")).toBeVisible()
  await expect(seccion.getByRole("link", { name: "Tablero de Figma" })).toBeVisible()
  await expect(seccion.getByRole("link", { name: "Canal de Teams" })).toBeVisible()
  await expect(seccion.getByRole("link", { name: "Brief de ejemplo" })).toBeVisible()
  await expect(seccion.getByText("portada.png")).toBeVisible()
  await expect(seccion.getByRole("link", { name: "Link del video" })).toBeVisible()
  await seccion.screenshot({ path: `${capturas}/round38-documentacion.png` })
})
