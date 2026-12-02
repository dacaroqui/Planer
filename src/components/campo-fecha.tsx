"use client"

import { useEffect, useState } from "react"
import { fechaVisible, leerFecha, leerHora } from "@/lib/fecha-es"

type Campo = {
  name?: string
  value?: string
  defaultValue?: string
  onChange?: (event: { target: { value: string } }) => void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onBlur?: (event: any) => void
  className?: string
  required?: boolean
  id?: string
  "aria-label"?: string
  "aria-invalid"?: boolean | "true" | "false"
  disabled?: boolean
  placeholder?: string
}

export function CampoFecha({ name, value, defaultValue, onChange, onBlur, className, required, id, disabled, placeholder = "dd/mm/aaaa", ...resto }: Campo) {
  const controlado = value !== undefined
  const [iso, setIso] = useState(value ?? defaultValue ?? "")
  const [texto, setTexto] = useState(fechaVisible(value ?? defaultValue ?? ""))
  useEffect(() => {
    if (!controlado) return
    setIso(value || "")
    setTexto(value ? fechaVisible(value) : "")
  }, [controlado, value])
  function emitir(siguiente: string, aviso: (valor: string) => void) {
    const leido = leerFecha(siguiente)
    if (leido === null) return
    setIso(leido)
    aviso(leido)
  }
  return (
    <>
      {name ? <input type="hidden" name={name} value={controlado ? value || "" : iso} /> : null}
      <input
        id={id}
        aria-label={resto["aria-label"]}
        aria-invalid={resto["aria-invalid"]}
        required={required}
        disabled={disabled}
        inputMode="numeric"
        placeholder={placeholder}
        value={texto}
        className={className}
        onChange={(event) => { setTexto(event.target.value); emitir(event.target.value, (isoNuevo) => onChange?.({ target: { value: isoNuevo } })) }}
        onBlur={(event) => emitir(event.target.value, (isoNuevo) => onBlur?.({ target: { value: isoNuevo } }))}
      />
    </>
  )
}

export function CampoHora({ value, onChange, className, disabled, "aria-label": etiqueta }: { value: string; onChange: (valor: string) => void; className?: string; disabled?: boolean; "aria-label"?: string }) {
  const [texto, setTexto] = useState(value)
  useEffect(() => { setTexto(value) }, [value])
  return (
    <input
      aria-label={etiqueta}
      disabled={disabled}
      inputMode="numeric"
      placeholder="08:00"
      value={texto}
      className={className}
      onChange={(event) => {
        setTexto(event.target.value)
        const hora = leerHora(event.target.value)
        if (hora) onChange(hora)
      }}
    />
  )
}
