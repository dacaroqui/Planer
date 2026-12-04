"use client"

import Link from "next/link"

export default function ErrorTarea({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <h1 className="font-heading text-3xl text-[#15122A]">No se pudo abrir la tarea</h1>
      <p className="mt-3 text-sm text-[#3d4a63]">Esta vista falló. El plan sigue disponible.</p>
      <div className="mt-6 flex justify-center gap-2">
        <button type="button" className="h-9 rounded-lg bg-[#1658B0] px-3 text-sm font-medium text-white" onClick={() => reset()}>Reintentar</button>
        <Link href="/plan" className="inline-flex h-9 items-center rounded-lg border border-[#E4E7EC] px-3 text-sm text-[#1658B0]">Volver al plan</Link>
      </div>
    </div>
  )
}
