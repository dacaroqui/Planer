import { expect, test } from "@playwright/test"

const capturas = "/opt/cursor/artifacts"

test("el chip de urgencia se cambia en el plan, en Para ti y en la tarea", async ({ page }) => {
  test.skip(!process.env.PLAYWRIGHT_URGENCIA_EMAIL, "Sin usuario de la ronda 54")
  const email = process.env.PLAYWRIGHT_URGENCIA_EMAIL || ""
  const password = process.env.PLAYWRIGHT_URGENCIA_PASSWORD || ""
  const tareaId = process.env.PLAYWRIGHT_URGENCIA_TAREA || ""
  const csrf = await page.request.get("/api/auth/csrf")
  const { csrfToken } = await csrf.json() as { csrfToken: string }
  const ingreso = await page.request.post("/api/auth/callback/credenciales", {
    form: {
      csrfToken,
      email,
      password,
      callbackUrl: `${process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:38471"}/plan`,
    },
  })
  expect(ingreso.status()).toBeLessThan(400)

  await page.goto("/plan")
  await page.getByRole("button", { name: "Mis tareas" }).click()
  const chipPlan = page.getByRole("button", { name: /^Urgencia de Publicar la pieza urgente/ })
  await expect(chipPlan).toBeVisible()
  await chipPlan.click()
  await page.getByRole("menuitem", { name: "Urgente" }).click()
  await expect(chipPlan).toContainText("Urgente")
  await page.screenshot({ path: `${capturas}/round54-plan.png`, fullPage: false })

  await page.goto("/panel?tab=asignaciones")
  const chipParaTi = page.getByRole("button", { name: /^Urgencia de Publicar la pieza urgente/ })
  await expect(chipParaTi).toBeVisible()
  await page.screenshot({ path: `${capturas}/round54-para-ti.png`, fullPage: false })

  await page.goto(`/plan/tarea/${tareaId}`)
  const chipDetalle = page.getByRole("button", { name: /^Urgencia de Publicar la pieza urgente/ })
  await expect(chipDetalle).toBeVisible()
  await chipDetalle.click()
  await page.getByRole("menuitem", { name: "Sin urgencia" }).click()
  await expect(page.getByText(/Quitó urgencia/)).toBeVisible()
  await page.screenshot({ path: `${capturas}/round54-tarea.png`, fullPage: false })
})
