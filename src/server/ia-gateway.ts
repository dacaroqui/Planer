import { generateText, Output } from "ai"
import { DomainError } from "@/lib/domain"
import { esquemaPropuesta, MENSAJE_IA_NO_CONFIGURADA, MODELO_TAREAS, type CrudoPropuesta } from "@/lib/tareas-texto"

export function iaDisponible() {
  if (process.env.IA_DEMO === "1" && !process.env.VERCEL) return true
  if (process.env.AI_GATEWAY_API_KEY?.trim()) return true
  if (process.env.VERCEL_OIDC_TOKEN?.trim()) return true
  if (process.env.VERCEL) return true
  return false
}

export async function generarPropuesta(prompt: string): Promise<CrudoPropuesta> {
  if (!iaDisponible()) throw new DomainError(MENSAJE_IA_NO_CONFIGURADA)
  try {
    const resultado = await generateText({
      model: MODELO_TAREAS,
      output: Output.object({ schema: esquemaPropuesta }),
      prompt,
    })
    if (!resultado.output) throw new DomainError("La generación no devolvió tareas.")
    return resultado.output
  } catch (error) {
    if (error instanceof DomainError) throw error
    const texto = error instanceof Error ? `${error.name} ${error.message}` : String(error)
    if (/GatewayAuthentication|AI_GATEWAY_API_KEY|OIDC|unauthorized|api key|authentication/i.test(texto)) {
      throw new DomainError(MENSAJE_IA_NO_CONFIGURADA)
    }
    console.error(error)
    throw new DomainError("No se pudo generar las tareas. Intente de nuevo.")
  }
}
