import { prisma } from "../src/lib/prisma"

const BOALAH = "c790cc382e2977b9a770b9884"
const REDISENO = "c8116df9d2118d2729efd6803"

async function main() {
  const todos = await prisma.proyecto.findMany({ orderBy: [{ orden: "asc" }, { name: "asc" }, { id: "asc" }] })
  const boalah = todos.find((item) => item.id === BOALAH || item.name === "Boalah")
  const rediseno = todos.find((item) => item.id === REDISENO || item.name === "Rediseño Página Web")
  if (!boalah || !rediseno) {
    console.log("No están Boalah y Rediseño Página Web. El orden actual se deja igual.")
    await prisma.$disconnect()
    return
  }
  const resto = todos.filter((item) => item.id !== rediseno.id)
  const indice = resto.findIndex((item) => item.id === boalah.id)
  const ordenado = [...resto.slice(0, indice + 1), rediseno, ...resto.slice(indice + 1)]
  await prisma.$transaction(ordenado.map((item, orden) => prisma.proyecto.update({ where: { id: item.id }, data: { orden } })))
  console.log(`Orden listo: ${rediseno.name} queda justo después de ${boalah.name}.`)
  await prisma.$disconnect()
}

main()
