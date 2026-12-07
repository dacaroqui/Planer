import { deflateSync } from "node:zlib"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { DateTime } from "luxon"
import { prisma } from "../src/lib/prisma"
import { hashClave } from "../src/lib/clave"
import { uploadDir } from "../src/lib/files"
import { ZONE } from "../src/lib/time"

function crc(buf: Buffer) {
  let c = 0xffffffff
  for (const byte of buf) {
    c ^= byte
    for (let i = 0; i < 8; i += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  const salida = Buffer.alloc(4)
  salida.writeUInt32BE((~c) >>> 0)
  return salida
}

function chunk(tipo: string, data: Buffer) {
  const nombre = Buffer.from(tipo)
  const largo = Buffer.alloc(4)
  largo.writeUInt32BE(data.length)
  return Buffer.concat([largo, nombre, data, crc(Buffer.concat([nombre, data]))])
}

function png(ancho: number, alto: number, color: [number, number, number]) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(ancho, 0)
  ihdr.writeUInt32BE(alto, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const filas = Buffer.alloc(alto * (1 + ancho * 3))
  for (let y = 0; y < alto; y += 1) {
    const inicio = y * (1 + ancho * 3)
    for (let x = 0; x < ancho; x += 1) {
      const p = inicio + 1 + x * 3
      filas[p] = color[0]
      filas[p + 1] = color[1]
      filas[p + 2] = color[2]
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(filas)),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

function pdfSimple(texto: string) {
  const stream = `BT /F1 16 Tf 36 100 Td (${texto}) Tj ET`
  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 180] /Contents 4 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ]
  let cuerpo = "%PDF-1.4\n"
  const offsets = [0]
  objetos.forEach((objeto, indice) => {
    offsets.push(cuerpo.length)
    cuerpo += `${indice + 1} 0 obj\n${objeto}\nendobj\n`
  })
  const xref = cuerpo.length
  let tabla = `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i < offsets.length; i += 1) tabla += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`
  cuerpo += `${tabla}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(cuerpo)
}

const pdf = pdfSimple("Guion ficticio de CIFES")

const eml = Buffer.from("From: Ana Ejemplo <ana.ejemplo@cifes.edu.co>\nSubject: Pieza ficticia lista\nDate: Mon, 30 Nov 2026 15:00:00 -0500\n\nLa pieza de ejemplo ya está lista.\n")

async function main() {
  const correo = "ronda31@cifes.edu.co"
  const clave = "clave-ronda-31"
  await prisma.tareaAdjunto.deleteMany({ where: { tarea: { createdBy: { email: correo } } } })
  await prisma.tareaHistorial.deleteMany({ where: { tarea: { createdBy: { email: correo } } } })
  await prisma.tareaEnlace.deleteMany({ where: { tarea: { createdBy: { email: correo } } } })
  await prisma.tarea.deleteMany({ where: { OR: [{ createdBy: { email: correo } }, { assignee: { email: { in: ["oscar.ronda31@cifes.edu.co", "marco.ronda31@cifes.edu.co"] } } }] } })
  await prisma.user.deleteMany({ where: { email: { in: ["oscar.ronda31@cifes.edu.co", "marco.ronda31@cifes.edu.co"] } } })
  await prisma.proyecto.deleteMany({ where: { OR: [{ leader: { email: correo } }, { empresa: { name: { startsWith: "Empresa ronda 31" } } }] } })
  await prisma.empresa.deleteMany({ where: { name: { startsWith: "Empresa ronda 31" } } })
  await prisma.user.deleteMany({ where: { email: correo } })
  const area = await prisma.area.create({ data: { name: `Ronda 31 ${Date.now()}` } })
  const usuario = await prisma.user.create({
    data: {
      name: "Ana Ejemplo",
      email: correo,
      role: "ADMINISTRADOR",
      areaId: area.id,
      passwordHash: await hashClave(clave),
    },
  })
  const empresa = await prisma.empresa.create({ data: { name: `Empresa ronda 31 ${Date.now()}` } })
  const proyecto = await prisma.proyecto.create({
    data: {
      name: "Escuela de ejemplo",
      description: "Área: Marketing",
      team: "MARKETING",
      empresaId: empresa.id,
      leaderId: usuario.id,
      startsAt: new Date("2026-11-01T12:00:00.000Z"),
      targetAt: new Date("2026-12-31T12:00:00.000Z"),
    },
  })
  await prisma.proyecto.update({
    where: { id: proyecto.id },
    data: { notas: "# Guion de la escuela\n\nLa **marca** se ve en la pieza.\n\n- Dato\n- Color\n\n[Referencia](https://cifes.edu.co)" },
  })
  await prisma.proyectoEnlace.create({ data: { proyectoId: proyecto.id, url: "https://www.figma.com/file/ejemplo-tablero", titulo: "Tablero de Figma", creadoPorId: usuario.id } })
  await prisma.proyectoEnlace.create({ data: { proyectoId: proyecto.id, url: "https://teams.microsoft.com/l/channel/ejemplo", titulo: "Canal de Teams", creadoPorId: usuario.id } })
  const entregable = await prisma.entregable.create({ data: { proyectoId: proyecto.id, nombre: "Semana de ejemplo" } })
  const tarea = await prisma.tarea.create({
    data: {
      title: "Pieza ficticia de colorimetría",
      projectId: proyecto.id,
      createdById: usuario.id,
      assigneeId: usuario.id,
      entregableId: entregable.id,
      status: "EN_CURSO",
      fechaInicio: new Date("2026-12-01T12:00:00.000Z"),
      dueDate: new Date("2026-12-16T12:00:00.000Z"),
      criterioAceptacion: "Se ve el dato y la marca de CIFES.",
      kpiNombre: "Reproducciones",
      kpiMeta: 1000,
      kpiUnidad: "vistas",
      kpiActual: 40,
      kpiOperacion: "Publicar a tiempo",
      kpiOperacionMeta: 3,
      kpiOperacionUnidad: "piezas",
      kpiOperacionActual: 1,
      linkVideo: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    },
  })
  await prisma.tarea.create({
    data: {
      title: "Seguimiento de la pieza",
      projectId: proyecto.id,
      createdById: usuario.id,
      assigneeId: usuario.id,
      entregableId: entregable.id,
      status: "PENDIENTE",
    },
  })
  await prisma.tareaHistorial.create({
    data: { tareaId: tarea.id, campo: "estado", valorAnterior: "Pendiente", valorNuevo: "En curso", usuarioId: usuario.id },
  })
  await prisma.tareaEnlace.create({
    data: { tareaId: tarea.id, url: "https://drive.google.com/file/d/ejemplo-ficticio", titulo: "Brief de ejemplo", creadoPorId: usuario.id },
  })
  const dir = path.join(uploadDir(), "evidencias", tarea.id)
  await mkdir(dir, { recursive: true })
  const archivos = [
    { nombre: "portada.png", mime: "image/png", bytes: png(240, 120, [22, 88, 176]) },
    { nombre: "guion.pdf", mime: "application/pdf", bytes: pdf },
    { nombre: "correo.eml", mime: "message/rfc822", bytes: eml },
  ]
  for (const archivo of archivos) {
    const clave = `${tarea.id}/ronda31-${archivo.nombre}`
    await writeFile(path.join(uploadDir(), "evidencias", clave), archivo.bytes)
    await prisma.tareaAdjunto.create({
      data: { tareaId: tarea.id, nombre: archivo.nombre, mime: archivo.mime, size: archivo.bytes.length, path: clave, subidoPorId: usuario.id },
    })
  }
  const oscar = await prisma.user.create({
    data: { name: "Oscar Ejemplo", email: "oscar.ronda31@cifes.edu.co", role: "SOLICITANTE", areaId: area.id },
  })
  const marco = await prisma.user.create({
    data: { name: "Marco Ejemplo", email: "marco.ronda31@cifes.edu.co", role: "SOLICITANTE", areaId: area.id },
  })
  const contenidos = await prisma.proyecto.create({
    data: {
      name: "Contenidos diciembre",
      description: "Área: Marketing",
      team: "MARKETING",
      empresaId: empresa.id,
      leaderId: usuario.id,
      startsAt: new Date("2026-12-01T12:00:00.000Z"),
      targetAt: new Date("2026-12-31T12:00:00.000Z"),
    },
  })
  const semana = await prisma.entregable.create({
    data: { proyectoId: contenidos.id, nombre: "Semana 1 · diciembre", orden: 0, fechaInicio: new Date("2026-12-01T12:00:00.000Z"), fechaCompromiso: new Date("2026-12-06T12:00:00.000Z") },
  })
  const hoy = DateTime.now().setZone(ZONE)
  const dia = (delta: number) => hoy.plus({ days: delta }).toISODate() || "2026-12-01"
  const piezas: { codigo: string; titulo: string; responsableId: string | null; email: string | null; nombre: string | null; dia: string; frente: string; tipo: string; estado: "PENDIENTE" | "HECHA"; link: string | null }[] = [
    { codigo: "R32-1", titulo: "Apertura de la escuela", responsableId: usuario.id, email: null, nombre: null, dia: dia(0), frente: "ESCUELA_CIFES", tipo: "Video", estado: "PENDIENTE", link: null },
    { codigo: "R34-YT", titulo: "Clase publicada en YouTube", responsableId: oscar.id, email: null, nombre: null, dia: dia(0), frente: "YOUTUBE_CIFES", tipo: "Video", estado: "HECHA", link: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
    { codigo: "R34-DR", titulo: "Carrusel en Drive", responsableId: usuario.id, email: null, nombre: null, dia: dia(0), frente: "ESCUELA_CIFES", tipo: "Carrusel", estado: "PENDIENTE", link: "https://drive.google.com/file/d/1ejemploDriveFicticio/view" },
    { codigo: "R34-AT", titulo: "Foto atrasada de Luvania", responsableId: oscar.id, email: null, nombre: null, dia: dia(-1), frente: "LUVANIA", tipo: "Foto", estado: "PENDIENTE", link: null },
    { codigo: "R32-3", titulo: "Guion de Valeria", responsableId: null, email: "valeria.ronda31@cifes.edu.co", nombre: "Valeria", dia: dia(1), frente: "LUVANIA", tipo: "Video", estado: "PENDIENTE", link: null },
    { codigo: "R35-MA", titulo: "Pieza de Marco con un título largo que se corta en dos líneas", responsableId: marco.id, email: null, nombre: null, dia: dia(2), frente: "LUVANIA", tipo: "Video", estado: "PENDIENTE", link: null },
  ]
  for (const pieza of piezas) {
    await prisma.tarea.create({
      data: {
        title: pieza.titulo,
        projectId: contenidos.id,
        createdById: usuario.id,
        assigneeId: pieza.responsableId,
        responsablePendienteEmail: pieza.email,
        responsablePendienteNombre: pieza.nombre,
        entregableId: semana.id,
        status: pieza.estado,
        linkVideo: pieza.link,
        dueDate: new Date(`${pieza.dia}T12:00:00.000Z`),
        contenido: {
          create: {
            codigo: pieza.codigo,
            frente: pieza.frente,
            tipo: pieza.tipo,
            canal: "Instagram",
            fechaEntrega: new Date(`${pieza.dia}T12:00:00.000Z`),
            linkVideo: pieza.link,
          },
        },
      },
    })
  }
  const salida = { email: correo, password: clave, tareaId: tarea.id, proyectoId: proyecto.id, proyecto: proyecto.name }
  await writeFile("/tmp/ronda31.json", JSON.stringify(salida))
  console.log(JSON.stringify(salida))
  await prisma.$disconnect()
}

main()
