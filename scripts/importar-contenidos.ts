import "dotenv/config"
import { readFileSync } from "node:fs"
import { prisma } from "../src/lib/prisma"
import { destinoResponsable, enriquecerPiezas, filasDesdeCsv, llenarVacios, lunesDe, nombreEntregable, resumenAsignacion, type PiezaImportada } from "../src/lib/contenidos"

function argumento(nombre: string) {
  const indice = process.argv.indexOf(nombre)
  return indice >= 0 ? process.argv[indice + 1] || "" : ""
}

function argumentos(nombre: string) {
  const valores: string[] = []
  process.argv.forEach((item, indice) => { if (item === nombre && process.argv[indice + 1]) valores.push(process.argv[indice + 1]) })
  return valores
}

function leer(ruta: string) {
  return readFileSync(ruta, "utf8")
}

async function main() {
  const dry = process.argv.includes("--dry-run")
  const marcar = new Set(argumento("--marcar-hecho").split(",").map((item) => item.trim()).filter(Boolean))
  const briefs = argumento("--briefs").split(",").map((item) => item.trim()).filter(Boolean).map(leer)
  const overrides: Record<string, string> = {}
  for (const par of argumentos("--responsable")) {
    const corte = par.split("=")
    if (corte.length === 2) overrides[corte[0].trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()] = corte[1].trim()
  }
  const ruta = process.argv.slice(2).find((item) => !item.startsWith("--") && !["--briefs", "--marcar-hecho", "--responsable"].includes(process.argv[process.argv.indexOf(item) - 1]))
  if (!ruta) {
    console.error("Uso: npx tsx scripts/importar-contenidos.ts piezas.csv [--briefs a.csv,b.csv] [--dry-run] [--marcar-hecho ZZ-1,ZZ-2] [--responsable 'Nombre=correo']")
    process.exit(1)
  }
  const leido = filasDesdeCsv(leer(ruta))
  const piezas = enriquecerPiezas(leido.piezas, briefs)
  const usuarios = await prisma.user.findMany({ where: { active: true, deactivatedAt: null }, select: { id: true, name: true, email: true } })
  const destinos = piezas.map((pieza) => destinoResponsable(pieza.responsable, usuarios, overrides))
  const resumenGente = resumenAsignacion(destinos)
  const luneses = [...new Set(piezas.map((pieza) => lunesDe(pieza.fechaEntrega)))].sort()
  const resumen = {
    piezas: piezas.length,
    errores: leido.errores,
    frentes: contar(piezas, (pieza) => pieza.frente),
    personas: resumenGente.personas,
    semanas: contar(piezas, (pieza) => nombreEntregable(pieza.fechaEntrega, luneses.indexOf(lunesDe(pieza.fechaEntrega)) + 1)),
    sinCoincidencia: resumenGente.sinCoincidencia,
    ambiguos: resumenGente.ambiguos,
    invitacionesPendientes: destinos.filter((item) => item.tipo === "pendiente").length,
  }
  console.log(JSON.stringify(resumen, null, 2))
  if (dry) return
  const lider = await prisma.user.findFirst({
    where: { active: true, deactivatedAt: null, OR: [{ role: "ADMINISTRADOR" }, { areaRoles: { some: { team: "MARKETING", role: "LIDER" } } }] },
    orderBy: { createdAt: "asc" },
  })
  const empresa = await prisma.empresa.findFirst({ where: { active: true }, orderBy: { name: "asc" } })
  if (!lider || !empresa) throw new Error("Hace falta una empresa activa y un líder de Marketing o un administrador.")
  const fechas = piezas.map((pieza) => pieza.fechaEntrega).sort()
  const proyecto = await prisma.proyecto.upsert({
    where: { id: (await prisma.proyecto.findFirst({ where: { name: "Contenidos diciembre" }, select: { id: true } }))?.id || "nuevo-contenidos" },
    create: {
      name: "Contenidos diciembre",
      description: "Área: Marketing",
      team: "MARKETING",
      empresaId: empresa.id,
      leaderId: lider.id,
      startsAt: new Date(`${fechas[0] || "2026-11-30"}T12:00:00.000Z`),
      targetAt: new Date(`${fechas.at(-1) || "2026-12-31"}T12:00:00.000Z`),
    },
    update: {},
  }).catch(async () => prisma.proyecto.create({
    data: {
      name: "Contenidos diciembre",
      description: "Área: Marketing",
      team: "MARKETING",
      empresaId: empresa.id,
      leaderId: lider.id,
      startsAt: new Date(`${fechas[0] || "2026-11-30"}T12:00:00.000Z`),
      targetAt: new Date(`${fechas.at(-1) || "2026-12-31"}T12:00:00.000Z`),
    },
  }))
  for (const [indice, pieza] of piezas.entries()) {
    const destino = destinos[indice]
    const nombre = nombreEntregable(pieza.fechaEntrega, luneses.indexOf(lunesDe(pieza.fechaEntrega)) + 1)
    const entregable = await prisma.entregable.upsert({
      where: { id: (await prisma.entregable.findFirst({ where: { proyectoId: proyecto.id, nombre }, select: { id: true } }))?.id || `nuevo-${nombre}` },
      create: { proyectoId: proyecto.id, nombre, orden: luneses.indexOf(lunesDe(pieza.fechaEntrega)) },
      update: {},
    }).catch(async () => {
      const ya = await prisma.entregable.findFirst({ where: { proyectoId: proyecto.id, nombre } })
      return ya || prisma.entregable.create({ data: { proyectoId: proyecto.id, nombre, orden: luneses.indexOf(lunesDe(pieza.fechaEntrega)) } })
    })
    const actual = await prisma.contenidoPieza.findUnique({ where: { codigo: pieza.codigo }, include: { tarea: true } })
    if (!actual) {
      const tarea = await prisma.tarea.create({
        data: {
          title: pieza.titulo,
          projectId: proyecto.id,
          createdById: lider.id,
          assigneeId: destino?.tipo === "usuario" ? destino.usuario.id : null,
          responsablePendienteEmail: destino?.tipo === "pendiente" ? destino.email : null,
          responsablePendienteNombre: destino?.tipo === "pendiente" ? destino.nombre : null,
          entregableId: entregable.id,
          status: marcar.has(pieza.codigo) ? "HECHA" : "PENDIENTE",
          dueDate: new Date(`${pieza.fechaEntrega}T12:00:00.000Z`),
          contenido: { create: datosPieza(pieza) },
        },
      })
      console.log(`creada ${pieza.codigo} ${tarea.id}`)
      continue
    }
    const patch = llenarVacios({
      canal: actual.canal,
      formato: actual.formato,
      semana: actual.semana,
      origen: actual.origen,
      guion: actual.guion,
      referenciaUrl: actual.referenciaUrl,
      kpiExito: actual.kpiExito,
      notas: actual.notas,
      fase: actual.fase,
    }, {
      canal: pieza.canal,
      formato: pieza.formato,
      semana: pieza.semana,
      origen: pieza.origen,
      guion: pieza.guion,
      referenciaUrl: pieza.referenciaUrl,
      kpiExito: pieza.kpiExito,
      notas: pieza.notas,
    })
    if (Object.keys(patch).length > 0) await prisma.contenidoPieza.update({ where: { id: actual.id }, data: patch })
    console.log(`actualizada ${pieza.codigo} campos ${Object.keys(patch).join(", ") || "ninguno"}`)
  }
}

function datosPieza(pieza: PiezaImportada) {
  return {
    codigo: pieza.codigo,
    frente: pieza.frente,
    tipo: pieza.tipo,
    canal: pieza.canal,
    formato: pieza.formato || null,
    fechaEntrega: new Date(`${pieza.fechaEntrega}T12:00:00.000Z`),
    fechaPublicacion: pieza.fechaPublicacion ? new Date(`${pieza.fechaPublicacion}T12:00:00.000Z`) : null,
    semana: pieza.semana || null,
    origen: pieza.origen || null,
    guion: pieza.guion || null,
    referenciaUrl: pieza.referenciaUrl || null,
    kpiExito: pieza.kpiExito || null,
    notas: pieza.notas || null,
  }
}

function contar(piezas: PiezaImportada[], clave: (pieza: PiezaImportada) => string) {
  return piezas.reduce<Record<string, number>>((total, pieza) => {
    const nombre = clave(pieza)
    total[nombre] = (total[nombre] || 0) + 1
    return total
  }, {})
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
}).finally(async () => {
  await prisma.$disconnect()
})
