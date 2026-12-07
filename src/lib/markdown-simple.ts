export type Trozo = { tipo: "texto" | "fuerte" | "enlace"; texto: string; href?: string }

export type BloqueMarkdown =
  | { tipo: "h"; nivel: 1 | 2 | 3; trozos: Trozo[] }
  | { tipo: "li"; trozos: Trozo[] }
  | { tipo: "p"; trozos: Trozo[] }

function enlaceSeguro(href: string) {
  try {
    const url = new URL(href)
    if (url.protocol !== "https:" && url.protocol !== "http:") return null
    return url.toString()
  } catch {
    return null
  }
}

export function trozosMarkdown(linea: string): Trozo[] {
  const trozos: Trozo[] = []
  const patron = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*/g
  let cursor = 0
  for (const coincidencia of linea.matchAll(patron)) {
    const inicio = coincidencia.index ?? 0
    if (inicio > cursor) trozos.push({ tipo: "texto", texto: linea.slice(cursor, inicio) })
    if (coincidencia[1] && coincidencia[2] && enlaceSeguro(coincidencia[2])) trozos.push({ tipo: "enlace", texto: coincidencia[1], href: enlaceSeguro(coincidencia[2]) || "" })
    else if (coincidencia[3]) trozos.push({ tipo: "fuerte", texto: coincidencia[3] })
    else trozos.push({ tipo: "texto", texto: coincidencia[0] })
    cursor = inicio + coincidencia[0].length
  }
  if (cursor < linea.length) trozos.push({ tipo: "texto", texto: linea.slice(cursor) })
  return trozos.length ? trozos : [{ tipo: "texto", texto: linea }]
}

export function bloquesMarkdown(fuente: string): BloqueMarkdown[] {
  return fuente.replace(/\r\n/g, "\n").split("\n").map((linea) => {
    const titulo = linea.match(/^(#{1,3})\s+(.*)$/)
    if (titulo) return { tipo: "h" as const, nivel: titulo[1].length as 1 | 2 | 3, trozos: trozosMarkdown(titulo[2]) }
    const item = linea.match(/^\s*[-*]\s+(.*)$/)
    if (item) return { tipo: "li" as const, trozos: trozosMarkdown(item[1]) }
    return { tipo: "p" as const, trozos: trozosMarkdown(linea) }
  })
}
