export type DiaHorario = {
  dia: number
  trabaja: boolean
  inicio: string
  fin: string
  notas: string
}

export const DIAS_SEMANA = [
  { dia: 1, corto: "Lun", largo: "lunes" },
  { dia: 2, corto: "Mar", largo: "martes" },
  { dia: 3, corto: "Mié", largo: "miércoles" },
  { dia: 4, corto: "Jue", largo: "jueves" },
  { dia: 5, corto: "Vie", largo: "viernes" },
  { dia: 6, corto: "Sáb", largo: "sábado" },
  { dia: 7, corto: "Dom", largo: "domingo" },
] as const

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

export function horarioBase(): DiaHorario[] {
  return DIAS_SEMANA.map(({ dia }) => ({
    dia,
    trabaja: dia <= 5,
    inicio: "08:00",
    fin: "17:00",
    notas: "",
  }))
}

export function horaVisible(valor: string) {
  const [hora, minuto] = valor.split(":")
  if (!hora || !minuto) return valor
  return `${Number(hora)}:${minuto}`
}

export function resumenHorario(dias: DiaHorario[]) {
  const activos = [...dias].filter((dia) => dia.trabaja).sort((a, b) => a.dia - b.dia)
  if (activos.length === 0) return "Sin días laborales"
  const grupos: { desde: number; hasta: number; inicio: string; fin: string }[] = []
  for (const dia of activos) {
    const ultimo = grupos.at(-1)
    if (ultimo && ultimo.hasta + 1 === dia.dia && ultimo.inicio === dia.inicio && ultimo.fin === dia.fin) ultimo.hasta = dia.dia
    else grupos.push({ desde: dia.dia, hasta: dia.dia, inicio: dia.inicio, fin: dia.fin })
  }
  const texto = grupos.map((grupo) => {
    const desde = DIAS_SEMANA.find((dia) => dia.dia === grupo.desde)?.corto || ""
    const hasta = DIAS_SEMANA.find((dia) => dia.dia === grupo.hasta)?.corto || ""
    const rango = grupo.desde === grupo.hasta ? desde : `${desde}–${hasta}`
    return `${rango} ${horaVisible(grupo.inicio)}–${horaVisible(grupo.fin)}`
  }).join(" · ")
  const notas = [...new Set(activos.map((dia) => dia.notas.trim()).filter(Boolean))]
  return notas.length ? `${texto} · ${notas.join(", ")}` : texto
}

export function diaSemanaIso(iso: string) {
  const fecha = new Date(`${iso}T12:00:00Z`)
  if (Number.isNaN(fecha.getTime())) return 0
  const dia = fecha.getUTCDay()
  return dia === 0 ? 7 : dia
}

export function trabajaEseDia(dias: DiaHorario[], iso: string) {
  if (dias.length === 0) return true
  const dia = dias.find((item) => item.dia === diaSemanaIso(iso))
  return dia ? dia.trabaja : true
}

export function validarHorario(dias: DiaHorario[]) {
  if (dias.length !== 7) throw new Error("Indique los siete días.")
  const vistos = new Set<number>()
  return [...dias].map((dia) => {
    const numero = Number(dia.dia)
    if (!Number.isInteger(numero) || numero < 1 || numero > 7 || vistos.has(numero)) throw new Error("El día no es válido.")
    vistos.add(numero)
    const inicio = (dia.inicio || "08:00").trim()
    const fin = (dia.fin || "17:00").trim()
    if (!HORA.test(inicio) || !HORA.test(fin)) throw new Error("Use una hora válida.")
    if (dia.trabaja && inicio >= fin) throw new Error("La hora de salida es anterior a la de entrada.")
    return { dia: numero, trabaja: Boolean(dia.trabaja), inicio, fin, notas: (dia.notas || "").trim().slice(0, 80) }
  }).sort((a, b) => a.dia - b.dia)
}
