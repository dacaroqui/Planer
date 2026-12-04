import { isRedirectError } from "next/dist/client/components/redirect-error"
import { isHTTPAccessFallbackError } from "next/dist/client/components/http-access-fallback/http-access-fallback"

function digestDe(error: unknown) {
  if (typeof error !== "object" || error === null || !("digest" in error)) return ""
  return String((error as { digest?: unknown }).digest ?? "")
}

export function esErrorDeNavegacion(error: unknown) {
  if (isRedirectError(error) || isHTTPAccessFallbackError(error)) return true
  const digest = digestDe(error)
  return digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK")
}

export function esRedirectDeLogin(error: unknown) {
  if (!isRedirectError(error) && !digestDe(error).startsWith("NEXT_REDIRECT")) return false
  return digestDe(error).includes("/login")
}

export function relanzarNavegacion(error: unknown): void {
  if (esErrorDeNavegacion(error)) throw error
}
