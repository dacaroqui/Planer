export function textoLlegada(nombres: string[], equipo: string, lideres: string[]) {
  if (nombres.length > 0) return `Llegará a ${nombres.join(", ")} para asignar.`
  const cola = lideres.length > 0 ? `: ${lideres.join(", ")}` : ""
  return `Llegará al líder de ${equipo} para asignar${cola}.`
}
