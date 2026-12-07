import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"

const datos = JSON.parse(readFileSync("/tmp/ronda31.json", "utf8")) as { email: string; password: string }
const capturas = "/cursor/stores/store-ec2789dd-d495-4741-a531-10e0ce295e1b/planer/screenshots"

test("el check pide el link del video y la tarea lo muestra como evidencia", async ({ page }) => {
  await page.goto("/login")
  await page.getByLabel("Correo").fill(datos.email)
  await page.getByRole("textbox", { name: "Contraseña" }).fill(datos.password)
  await page.getByRole("button", { name: "Ingresar" }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
  await page.goto("/plan")
  await page.getByTestId("toggle-contenidos").click()
  const pieza = page.getByTestId("pieza-R32-1")
  await expect(pieza).toBeVisible()
  await pieza.getByRole("button", { name: "Marcar hecha R32-1" }).click()
  await expect(pieza.getByText("Pega el link del video como evidencia")).toBeVisible()
  await page.screenshot({ path: `${capturas}/round33-sin-link.png`, fullPage: false })
  await pieza.getByLabel("Link del video de R32-1").fill("https://drive.google.com/file/d/ejemplo-video")
  await pieza.getByLabel("Link del video de R32-1").press("Enter")
  await expect(pieza.getByRole("link", { name: "Abrir link del video de R32-1" })).toBeVisible()
  await page.screenshot({ path: `${capturas}/round33-con-link.png`, fullPage: false })
  await pieza.getByRole("link", { name: "Apertura de la escuela" }).click()
  await expect(page.getByTestId("link-video")).toBeVisible()
  await expect(page.getByText(/Agregó el link del video/)).toBeVisible()
  await page.locator("#evidencias").screenshot({ path: `${capturas}/round33-tarea-link.png` })
})
