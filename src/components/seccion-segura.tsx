"use client"

import { Component, type ReactNode } from "react"

export class SeccionSegura extends Component<{ nombre: string; children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false }

  static getDerivedStateFromError() {
    return { fallo: true }
  }

  render() {
    if (this.state.fallo) {
      return <p role="alert" className="rounded-xl border border-[#E4E7EC] bg-white px-4 py-3 text-sm text-[#3d4a63]">No se pudo mostrar {this.props.nombre}. El resto de la tarea sigue disponible.</p>
    }
    return this.props.children
  }
}
