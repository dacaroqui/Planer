export const REDES = ["IG", "TikTok", "Facebook", "YouTube", "LinkedIn", "otra"] as const
export type RedPublicacion = (typeof REDES)[number]

export function redDeUrl(url: string): RedPublicacion {
  const texto = url.toLowerCase()
  if (texto.includes("instagram.com") || texto.includes("instagr.am")) return "IG"
  if (texto.includes("tiktok.com")) return "TikTok"
  if (texto.includes("facebook.com") || texto.includes("fb.com") || texto.includes("fb.watch")) return "Facebook"
  if (texto.includes("youtube.com") || texto.includes("youtu.be")) return "YouTube"
  if (texto.includes("linkedin.com")) return "LinkedIn"
  return "otra"
}

export function fechaVisible(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso
  const [anio, mes, dia] = iso.slice(0, 10).split("-")
  return `${dia}/${mes}/${anio}`
}

export function leerFecha(texto: string) {
  const valor = texto.trim()
  if (!valor) return ""
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor
  const partes = valor.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/)
  if (!partes) return null
  const dia = partes[1].padStart(2, "0")
  const mes = partes[2].padStart(2, "0")
  const iso = `${partes[3]}-${mes}-${dia}`
  const fecha = new Date(`${iso}T12:00:00.000Z`)
  if (fecha.getUTCFullYear() !== Number(partes[3]) || fecha.getUTCMonth() + 1 !== Number(mes) || fecha.getUTCDate() !== Number(dia)) return null
  return iso
}

export function leerHora(texto: string) {
  const valor = texto.trim()
  const partes = valor.match(/^(\d{1,2}):(\d{2})$/)
  if (!partes) return null
  const hora = Number(partes[1])
  const minuto = Number(partes[2])
  if (hora > 23 || minuto > 59) return null
  return `${String(hora).padStart(2, "0")}:${partes[2]}`
}
