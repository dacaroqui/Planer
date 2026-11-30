import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"

const datos = JSON.parse(readFileSync("/tmp/ronda31.json", "utf8")) as { email: string; password: string; tareaId: string }
const capturas = "/cursor/stores/store-ec2789dd-d495-4741-a531-10e0ce295e1b/planer/screenshots"

test("la tarea muestra evidencias, historial, el clip y los colores de fecha", async ({ page }) => {
  await page.goto("/login")
  await page.getByLabel("Correo").fill(datos.email)
  await page.getByRole("textbox", { name: "Contraseña" }).fill(datos.password)
  await page.getByRole("button", { name: "Ingresar" }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
  await page.goto(`/plan/tarea/${datos.tareaId}#evidencias`)
  await expect(page.getByRole("heading", { name: "Evidencias" })).toBeVisible()
  await expect(page.getByText("Ana Ejemplo <ana.ejemplo@cifes.edu.co>")).toBeVisible()
  await expect(page.getByText("Pieza ficticia lista")).toBeVisible()
  await expect(page.getByText(/Creada el/)).toBeVisible()
  await expect(page.getByText(/Cambió estado/)).toBeVisible()
  await expect(page.getByRole("button", { name: "Inicio" })).toHaveClass(/text-emerald-600/)
  await expect(page.getByRole("button", { name: "Fin" })).toHaveClass(/text-orange-600/)
  await page.screenshot({ path: `${capturas}/round31-tarea.png`, fullPage: true })
  await page.locator("#evidencias").screenshot({ path: `${capturas}/round31-evidencias.png` })
  await page.goto("/plan")
  await page.getByLabel("Buscar en el plan").fill("Pieza ficticia de colorimetría")
  const fila = page.getByRole("link", { name: "Pieza ficticia de colorimetría", exact: true })
  await expect(fila).toBeVisible()
  await expect(page.getByTestId(`evidencias-${datos.tareaId}`)).toContainText("3")
  await page.locator("section", { has: fila }).screenshot({ path: `${capturas}/round31-fila.png` })
})
