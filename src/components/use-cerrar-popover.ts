import { useEffect, useRef } from "react"

type OpcionesCerrarPopover = {
  alClicFuera?: () => void
  ignorarMousedown?: (event: MouseEvent) => boolean
  diferirClicFuera?: boolean
}

export function esCalendarioNativo(event: MouseEvent) {
  const destino = event.target
  if (!(destino instanceof Node)) return true
  if (destino === document.documentElement || destino === document.body) return true
  return !document.documentElement.contains(destino)
}

export function useCerrarPopover(abierto: boolean, cerrar: () => void, opciones?: OpcionesCerrarPopover) {
  const caja = useRef<HTMLElement | null>(null)
  const disparador = useRef<HTMLButtonElement | null>(null)
  const cerrarRef = useRef(cerrar)
  const opcionesRef = useRef(opciones)
  cerrarRef.current = cerrar
  opcionesRef.current = opciones
  useEffect(() => {
    if (!abierto) return
    let timer = 0
    function actuar() {
      const fuera = opcionesRef.current?.alClicFuera
      if (fuera) fuera()
      else cerrarRef.current()
    }
    function fuera(event: MouseEvent) {
      const nodo = event.target as Node
      if (caja.current?.contains(nodo) || disparador.current?.contains(nodo)) return
      if (opcionesRef.current?.ignorarMousedown?.(event)) return
      if (opcionesRef.current?.diferirClicFuera) {
        window.clearTimeout(timer)
        timer = window.setTimeout(() => {
          const entrada = caja.current?.querySelector("input[type='date']")
          if (entrada instanceof HTMLInputElement && document.activeElement === entrada) return
          actuar()
        }, 0)
        return
      }
      actuar()
    }
    function tecla(event: KeyboardEvent) {
      if (event.key !== "Escape") return
      event.preventDefault()
      window.clearTimeout(timer)
      cerrarRef.current()
      disparador.current?.focus()
    }
    document.addEventListener("mousedown", fuera)
    document.addEventListener("keydown", tecla)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("mousedown", fuera)
      document.removeEventListener("keydown", tecla)
    }
  }, [abierto])
  return { caja, disparador }
}
