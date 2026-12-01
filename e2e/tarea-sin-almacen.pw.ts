import { readFileSync } from "node:fs"
import { chromium, expect, test } from "@playwright/test"

const datos = JSON.parse(readFileSync("/tmp/ronda31.json", "utf8")) as { email: string; password: string; tareaId: string }
const capturas = "/cursor/stores/store-ec2789dd-d495-4741-a531-10e0ce295e1b/planer/screenshots"

test("la tarea responde 200 aunque Vercel no tenga almacén", async () => {
  const browser = await chromium.launch({
    args: ["--unsafely-treat-insecure-origin-as-secure=http://localhost:38471"],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, baseURL: "http://localhost:38471" })
  try {
    await page.goto("/login")
    await page.getByLabel("Correo").fill(datos.email)
    await page.getByRole("textbox", { name: "Contraseña" }).fill(datos.password)
    await page.getByRole("button", { name: "Ingresar" }).click()
    // Con VERCEL=1 el middleware busca la cookie segura y Auth.js, en http, escribe la normal.
    await expect.poll(async () => (await page.context().cookies()).some((cookie) => cookie.name === "authjs.session-token")).toBe(true)
    const sesion = (await page.context().cookies()).find((cookie) => cookie.name === "authjs.session-token")
    if (sesion) await page.context().addCookies([{ ...sesion, name: "__Secure-authjs.session-token", secure: true }])
    const respuesta = await page.goto(`/plan/tarea/${datos.tareaId}`)
    expect(respuesta?.status()).toBe(200)
    await expect(page.getByTestId("pagina-tarea")).toBeVisible()
    await expect(page.getByText("Se ve el dato y la marca de CIFES.")).toBeVisible()
    await expect(page.getByRole("heading", { name: "Historial" })).toBeVisible()
    await expect(page.getByTestId("aviso-almacen")).toHaveText("La subida de archivos se activa pronto. Mientras tanto, pega el link en Enlaces o en Link del video.")
    await expect(page.getByText("portada.png")).toBeVisible()
    await expect(page.getByRole("img", { name: "portada.png" })).toHaveCount(0)
    await page.screenshot({ path: `${capturas}/round36-tarea-sin-almacen.png`, fullPage: false })
  } finally {
    await browser.close()
  }
})
