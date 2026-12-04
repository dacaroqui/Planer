import { DomainError, PermisoDenegado } from "@/lib/domain"
import { MENSAJE_SIN_ONEDRIVE } from "@/lib/adjuntos-permitidos"

export class AdjuntosNoConfigurados extends DomainError {
  readonly status = 503
  constructor() {
    super(MENSAJE_SIN_ONEDRIVE)
    this.name = "AdjuntosNoConfigurados"
  }
}

export function estadoHttpAdjunto(error: unknown): { status: number; error: string } {
  if (error instanceof AdjuntosNoConfigurados) return { status: 503, error: error.message }
  if (error instanceof PermisoDenegado) return { status: 403, error: error.message }
  if (error instanceof DomainError) return { status: 400, error: error.message }
  return { status: 502, error: "No se pudo completar el adjunto." }
}
