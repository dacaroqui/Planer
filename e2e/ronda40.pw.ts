import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"

const datos = JSON.parse(readFileSync("/tmp/ronda31.json", "utf8")) as { email: string; password: string; proyectoId: string }
const capturas = "/cursor/stores/store-ec2789dd-d495-4741-a531-10e0ce295e1b/planer/screenshots"

test("horario y tareas desde texto", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/login")
  await page.getByLabel("Correo").fill(datos.email)
  await page.getByRole("textbox", { name: "Contraseña" }).fill(datos.password)
  await page.getByRole("button", { name: "Ingresar" }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))

  await page.goto("/personas")
  const persona = page.locator("details").filter({ hasText: "Ana Ejemplo" }).filter({ hasText: "Ronda 31" }).first()
  await persona.getByRole("button", { name: "Horario de Ana Ejemplo" }).click()
  await persona.getByLabel("Nota viernes").fill("medio tiempo")
  await page.screenshot({ path: `${capturas}/round40-horario.png`, fullPage: false })
  await persona.getByRole("button", { name: "Guardar horario" }).click()
  await expect(persona.getByRole("button", { name: "Horario de Ana Ejemplo" })).toContainText("Lun–Vie 8:00–17:00")

  await page.goto("/plan")
  const fila = page.locator("[data-arrastre]").filter({ hasText: "Pieza ficticia de colorimetría" })
  await fila.getByLabel("Horario de Ana Ejemplo").hover()
  await expect(fila.getByText("Lun–Vie 8:00–17:00 · medio tiempo")).toBeVisible()
  await page.screenshot({ path: `${capturas}/round40-plan-horario.png`, fullPage: false })

  const escuela = page.locator("section").filter({ has: page.getByRole("link", { name: "Escuela de ejemplo" }) }).first()
  await escuela.getByRole("button", { name: "Crear tareas desde texto" }).click()
  await expect(page.getByRole("dialog", { name: "Crear tareas desde texto" })).toBeVisible()
  await page.screenshot({ path: `${capturas}/round40-modal.png`, fullPage: false })
  await page.getByLabel("Descripción para generar tareas").fill("Hay que grabar la clase de color y revisar el guion de la escuela antes de publicar.")
  await page.getByRole("button", { name: "Generar" }).click()
  await expect(page.getByTestId("vista-previa-tareas")).toBeVisible()
  await expect(page.getByLabel("Título 1")).toHaveValue("Grabar la clase de color")
  await page.screenshot({ path: `${capturas}/round40-previa.png`, fullPage: false })
})
