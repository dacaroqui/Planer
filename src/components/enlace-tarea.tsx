"use client"

import { createContext, useContext, type MouseEvent, type ReactNode } from "react"

type ApiCajon = {
  abrir: (id: string) => void
  registrar: (ids: string[]) => void
}

const CajonContexto = createContext<ApiCajon | null>(null)

export function ProveedorCajon({ value, children }: { value: ApiCajon; children: ReactNode }) {
  return <CajonContexto.Provider value={value}>{children}</CajonContexto.Provider>
}

export function useCajon() {
  return useContext(CajonContexto)
}

export function EnlaceTarea({
  id,
  className,
  children,
  title,
  "data-testid": testId,
  "aria-label": etiqueta,
  onAbrir,
}: {
  id: string
  className?: string
  children: ReactNode
  title?: string
  "data-testid"?: string
  "aria-label"?: string
  onAbrir?: () => void
}) {
  const cajon = useCajon()
  function alClic(event: MouseEvent<HTMLAnchorElement>) {
    if (!cajon || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    onAbrir?.()
    cajon.abrir(id)
  }
  return (
    <a href={`/plan/tarea/${id}`} title={title} data-testid={testId} aria-label={etiqueta} className={className} onClick={alClic}>
      {children}
    </a>
  )
}
