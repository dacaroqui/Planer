import { z } from "zod"

export const MENSAJE_IA_NO_CONFIGURADA = "La generación con IA no está configurada"
export const LIMITE_TEXTO = 8000
export const MINIMO_TEXTO = 20
export const TOPE_TAREAS = 20
export const MODELO_TAREAS = "google/gemini-2.5-flash"

const texto = z.string().catch("")

export const esquemaPropuesta = z.object({
  entregables: z.array(z.object({ nombre: texto })).catch([]),
  tareas: z.array(z.object({
    titulo: texto,
    descripcion: texto,
    entregable: texto,
    responsable: texto,
    fechaInicio: texto,
    fechaFin: texto,
    kpiExitoNombre: texto,
    kpiExitoMeta: texto,
    kpiExitoUnidad: texto,
    kpiOperacionNombre: texto,
    kpiOperacionMeta: texto,
    kpiOperacionUnidad: texto,
  })).catch([]),
})

export type CrudoPropuesta = z.infer<typeof esquemaPropuesta>

export type TareaLista = {
  titulo: string
  descripcion: string
  entregable: string
  responsableId: string
  fechaInicio: string
  fechaFin: string
  kpiExitoNombre: string
  kpiExitoMeta: string
  kpiExitoUnidad: string
  kpiOperacionNombre: string
  kpiOperacionMeta: string
  kpiOperacionUnidad: string
}

export type PersonaArea = { id: string; name: string }

const cupos = new Map<string, number[]>()
const VENTANA = 10 * 60 * 1000
const TOPE_CUPOS = 8

export function reiniciarCupos() {
  cupos.clear()
}

export function tomarCupo(userId: string, ahora = Date.now()) {
  const previos = (cupos.get(userId) || []).filter((marca) => ahora - marca < VENTANA)
  if (previos.length >= TOPE_CUPOS) {
    cupos.set(userId, previos)
    return false
  }
  previos.push(ahora)
  cupos.set(userId, previos)
  return true
}

function normalizarNombre(valor: string) {
  return valor.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim()
}

export function coincidirPersona(sugerido: string, personas: PersonaArea[]) {
  const busca = normalizarNombre(sugerido)
  if (busca.length < 3) return ""
  const exacto = personas.find((persona) => normalizarNombre(persona.name) === busca)
  if (exacto) return exacto.id
  const contiene = personas.filter((persona) => {
    const nombre = normalizarNombre(persona.name)
    return nombre.includes(busca) || busca.includes(nombre)
  })
  if (contiene.length === 1) return contiene[0].id
  const primero = busca.split(" ")[0]
  if (primero.length < 3) return ""
  const porNombre = personas.filter((persona) => normalizarNombre(persona.name).split(" ").includes(primero))
  return porNombre.length === 1 ? porNombre[0].id : ""
}

function fechaDentro(valor: string, inicio: string, fin: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return ""
  if (valor < inicio) return inicio
  if (valor > fin) return fin
  return valor
}

function medida(valor: string) {
  const limpio = valor.trim().replace(",", ".")
  if (!limpio) return ""
  const numero = Number(limpio)
  return Number.isFinite(numero) ? String(numero) : ""
}

export function normalizarPropuesta(crudo: CrudoPropuesta, contexto: { inicio: string; fin: string; personas: PersonaArea[] }): TareaLista[] {
  return crudo.tareas.slice(0, TOPE_TAREAS).flatMap((tarea) => {
    const titulo = tarea.titulo.trim().slice(0, 160)
    if (titulo.length < 3) return []
    let fechaInicio = fechaDentro(tarea.fechaInicio.trim(), contexto.inicio, contexto.fin)
    let fechaFin = fechaDentro(tarea.fechaFin.trim(), contexto.inicio, contexto.fin)
    if (fechaInicio && fechaFin && fechaInicio > fechaFin) [fechaInicio, fechaFin] = [fechaFin, fechaInicio]
    return [{
      titulo,
      descripcion: tarea.descripcion.trim().slice(0, 2000),
      entregable: tarea.entregable.trim().slice(0, 120),
      responsableId: coincidirPersona(tarea.responsable, contexto.personas),
      fechaInicio,
      fechaFin,
      kpiExitoNombre: tarea.kpiExitoNombre.trim().slice(0, 80),
      kpiExitoMeta: medida(tarea.kpiExitoMeta),
      kpiExitoUnidad: tarea.kpiExitoUnidad.trim().slice(0, 40),
      kpiOperacionNombre: tarea.kpiOperacionNombre.trim().slice(0, 80),
      kpiOperacionMeta: medida(tarea.kpiOperacionMeta),
      kpiOperacionUnidad: tarea.kpiOperacionUnidad.trim().slice(0, 40),
    }]
  })
}

export function propuestaDemostracion(personas: PersonaArea[], inicio: string, fin: string): CrudoPropuesta {
  return {
    entregables: [{ nombre: "Piezas de la semana" }],
    tareas: [
      {
        titulo: "Grabar la clase de color",
        descripcion: "Una toma corta con la marca visible.",
        entregable: "Piezas de la semana",
        responsable: personas[0]?.name || "",
        fechaInicio: inicio,
        fechaFin: fin,
        kpiExitoNombre: "Reproducciones",
        kpiExitoMeta: "1000",
        kpiExitoUnidad: "vistas",
        kpiOperacionNombre: "Publicar a tiempo",
        kpiOperacionMeta: "3",
        kpiOperacionUnidad: "piezas",
      },
      {
        titulo: "Revisar el guion",
        descripcion: "Dejar el texto listo para grabar.",
        entregable: "Piezas de la semana",
        responsable: "Alguien que no existe",
        fechaInicio: "1999-01-01",
        fechaFin: "2099-01-01",
        kpiExitoNombre: "",
        kpiExitoMeta: "",
        kpiExitoUnidad: "",
        kpiOperacionNombre: "",
        kpiOperacionMeta: "",
        kpiOperacionUnidad: "",
      },
    ],
  }
}

export function promptTareas(input: { proyecto: string; inicio: string; fin: string; personas: string[]; entregables: string[]; texto: string }) {
  return [
    "Propón entregables y tareas concretas para este proyecto de CIFES. Escribe en español, con títulos breves.",
    `Proyecto: ${input.proyecto}`,
    `Las fechas deben estar entre ${input.inicio} y ${input.fin}, en formato AAAA-MM-DD.`,
    `Personas del área. Usa un nombre exacto de esta lista o deja el responsable vacío: ${input.personas.join(", ") || "ninguna"}.`,
    `Entregables que ya existen: ${input.entregables.join(", ") || "ninguno"}. Puedes proponer otros.`,
    "El KPI de éxito es el resultado (vistas, leads). El KPI de operación es el ritmo (piezas, entregas). Si no aplica, déjalo vacío. Las metas van como texto.",
    "Texto del proyecto:",
    input.texto.trim(),
  ].join("\n")
}
