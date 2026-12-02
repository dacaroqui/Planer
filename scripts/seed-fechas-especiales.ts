import { prisma } from "../src/lib/prisma"
import { sembrarFechasEspeciales } from "../src/server/fechas-especiales"

async function main() {
  const total = await sembrarFechasEspeciales([2026, 2027])
  console.log(`Fechas especiales listas: ${total} (idempotente)`)
  await prisma.$disconnect()
}

main()
