import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"

const datos = JSON.parse(readFileSync("/tmp/ronda31.json", "utf8")) as { email: string; password: string; proyectoId: string }
const capturas = "/cursor/stores/store-ec2789dd-d495-4741-a531-10e0ce295e1b/planer/screenshots"

test("publicación, fechas en es-CO y tareas desde texto", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/login")
  await page.getByLabel("Correo").fill(datos.email)
  await page.getByRole("textbox", { name: "Contraseña" }).fill(datos.password)
  await page.getByRole("button", { name: "Ingresar" }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))

  await page.goto("/plan")
  await page.getByTestId("toggle-contenidos").click()
  await page.getByRole("button", { name: "Publicación" }).click()
  await expect(page.getByText(/hechas \d+ · publicadas \d+/).first()).toBeVisible()
  await page.screenshot({ path: `${capturas}/round42-publicacion.png`, fullPage: false })
  const pieza = page.locator("article").filter({ hasText: "Clase publicada en YouTube" })
  await pieza.getByRole("button", { name: /Publicar/ }).click()
  await page.getByLabel(/Link de publicación/).fill("https://www.instagram.com/p/ejemplo-ficticio")
  await page.screenshot({ path: `${capturas}/round42-publicar.png`, fullPage: false })
  await page.getByLabel(/Link de publicación/).press("Enter")
  await expect(pieza.getByRole("link", { name: /Abrir publicación/ })).toBeVisible()

  await page.goto("/personas")
  const persona = page.locator("details").filter({ hasText: "Ana Ejemplo" }).filter({ hasText: "Ronda 31" }).first()
  await persona.getByRole("button", { name: "Horario de Ana Ejemplo" }).click()
  await expect(persona.getByLabel("Inicio lunes")).toHaveValue("08:00")
  await page.screenshot({ path: `${capturas}/round42-hora.png`, fullPage: false })

  await page.goto("/plan")
  await page.getByRole("button", { name: "Más de Escuela de ejemplo" }).click()
  await expect(page.getByRole("menuitem", { name: "Crear tareas desde texto" })).toBeVisible()
  await page.screenshot({ path: `${capturas}/round42-menu.png`, fullPage: false })
  await page.getByRole("menuitem", { name: "Crear tareas desde texto" }).click()
  await page.getByLabel("Descripción para generar tareas").fill("Hay que grabar la clase de color y dejar el guion listo para la escuela.")
  await page.getByRole("button", { name: "Generar" }).click()
  await expect(page.getByLabel("Inicio 1")).toHaveValue(/\d{2}\/\d{2}\/\d{4}/)
  await page.screenshot({ path: `${capturas}/round42-previa.png`, fullPage: false })
})
