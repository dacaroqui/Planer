import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { PermisoDenegado } from "@/lib/domain"
import { toActor } from "@/lib/actor"
import { guardarTarea } from "@/server/proyectos"
import { puedeAdministrar } from "@/lib/permissions"
import { crearActividadPlan, crearEnlaceEntregable, crearEnlacePlan, crearEntregable, crearKpiPlan, crearObservacionPlan, editarFilaPlan, editarMasivo, eliminarActividadPlan, eliminarEvidencia, eliminarObservacionPlan, guardarEvidencia, guardarLinkVideo, guardarMetaContenido, listarContenidos, listarEntregables, listarPlan, moverActividad, obtenerTareaDetalle, reordenarActividades, reordenarProyectos, restaurarActividadPlan } from "@/server/plan-trabajo"
import { cambiarEquipoProyecto } from "@/server/proyectos"
import { eliminarEnPapelera } from "@/server/papelera"

const SUFIJO = ".plan@cifes.edu.co"

async function persona(nombre: string, rol: "LIDER" | "AGENTE" | "ADMIN", team: "MARKETING" | "DESARROLLO" = "MARKETING") {
  const area = await prisma.area.create({ data: { name: `PlanTrabajo ${nombre} ${Date.now()}` } })
  const user = await prisma.user.create({
    data: {
      name: nombre,
      email: `${nombre.toLowerCase().replaceAll(" ", ".")}${SUFIJO}`,
      role: rol === "ADMIN" ? "ADMINISTRADOR" : "SOLICITANTE",
      areaId: area.id,
      ...(rol === "ADMIN" ? {} : { areaRoles: { create: [{ team, role: rol }] } }),
    },
    include: { areaRoles: true },
  })
  return { actor: toActor(user), id: user.id }
}

beforeEach(async () => {
  await prisma.notification.deleteMany({ where: { user: { email: { endsWith: SUFIJO } } } })
  await prisma.tarea.deleteMany({ where: { createdBy: { email: { endsWith: SUFIJO } } } })
  await prisma.request.deleteMany({ where: { OR: [{ requester: { email: { endsWith: SUFIJO } } }, { empresa: { name: { startsWith: "Empresa plan" } } }] } })
  await prisma.proyecto.deleteMany({ where: { leader: { email: { endsWith: SUFIJO } } } })
  await prisma.areaRole.deleteMany({ where: { user: { email: { endsWith: SUFIJO } } } })
  await prisma.user.deleteMany({ where: { email: { endsWith: SUFIJO } } })
  await prisma.empresa.deleteMany({ where: { name: { startsWith: "Empresa plan" } } })
  await prisma.empresa.deleteMany({ where: { name: { startsWith: "Empresa aviso" } } })
  await prisma.area.deleteMany({ where: { name: { startsWith: "PlanTrabajo " } } })
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe("permisos del plan de trabajo", () => {
  it("un líder ve el proyecto de su área y un agente no edita la fila", async () => {
    const lider = await persona("Líder Plan", "LIDER")
    const agente = await persona("Agente Plan", "AGENTE")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: {
        name: "Escuela de prueba",
        description: "Área: Marketing",
        team: "MARKETING",
        empresaId: empresa.id,
        leaderId: lider.id,
        startsAt: new Date("2026-11-01"),
        targetAt: new Date("2026-11-30"),
      },
    })
    const tarea = await prisma.tarea.create({
      data: {
        title: "Parrilla mensual — Participantes: Valeria — Bloqueo: Aviso",
        projectId: proyecto.id,
        createdById: lider.id,
        status: "PENDIENTE",
      },
    })
    const visto = await listarPlan(lider.actor)
    expect(visto.map((fila) => fila.actividad)).toContain("Parrilla mensual")
    expect(visto.find((fila) => fila.id === tarea.id)?.bloqueo).toBe("Aviso")
    expect(visto.find((fila) => fila.id === tarea.id)?.puedeEditar).toBe(true)
    expect(visto.find((fila) => fila.id === tarea.id)?.puedeMarcar).toBe(true)
    const delAgente = await listarPlan(agente.actor)
    const filaAgente = delAgente.find((fila) => fila.id === tarea.id)
    expect(filaAgente?.puedeEditar ?? false).toBe(false)
    expect(filaAgente?.puedeMarcar ?? false).toBe(false)
    expect(filaAgente?.puedeComentar).toBe(true)
    expect(filaAgente?.puedeCrear).toBe(true)
    await expect(editarFilaPlan(agente.actor, { id: tarea.id, bloqueo: "Otro" })).rejects.toBeInstanceOf(PermisoDenegado)
    await expect(editarFilaPlan(agente.actor, { id: tarea.id, status: "EN_CURSO" })).rejects.toBeInstanceOf(PermisoDenegado)
    expect((await crearObservacionPlan(agente.actor, { tareaId: tarea.id, cuerpo: "Lo vi" })).cuerpo).toBe("Lo vi")
    await editarFilaPlan(lider.actor, { id: tarea.id, status: "HECHA" })
    const hecha = await prisma.tarea.findUniqueOrThrow({ where: { id: tarea.id } })
    expect(hecha.status).toBe("HECHA")
    await editarFilaPlan(lider.actor, { id: tarea.id, status: "EN_CURSO", bloqueo: "Guion" })
    const actual = await prisma.tarea.findUniqueOrThrow({ where: { id: tarea.id } })
    expect(actual.status).toBe("EN_CURSO")
    expect(actual.bloqueo).toBe("Guion")
    expect(actual.title).toContain("Participantes")
  })

  it("avisa al asignar el responsable y niega el plan a quien no ve el proyecto", async () => {
    const lider = await persona("Líder Aviso", "LIDER", "MARKETING")
    const agente = await persona("Agente Aviso", "AGENTE", "MARKETING")
    const ajeno = await persona("Agente Ajeno", "AGENTE", "DESARROLLO")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa aviso ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: {
        name: "Plan aislado",
        team: "MARKETING",
        empresaId: empresa.id,
        leaderId: lider.id,
        startsAt: new Date("2026-11-01"),
        targetAt: new Date("2026-11-30"),
      },
    })
    const tarea = await prisma.tarea.create({
      data: { title: "Crear la pauta", projectId: proyecto.id, createdById: lider.id },
    })
    expect((await listarPlan(ajeno.actor)).map((fila) => fila.id)).not.toContain(tarea.id)
    await expect(editarFilaPlan(ajeno.actor, { id: tarea.id, assigneeId: agente.id })).rejects.toBeInstanceOf(PermisoDenegado)
    await editarFilaPlan(lider.actor, { id: tarea.id, assigneeId: agente.id })
    const aviso = await prisma.notification.findFirst({ where: { userId: agente.id, subject: { contains: "se te asignó" } } })
    expect(aviso?.subject).toContain("Crear la pauta")
    expect(aviso?.href).toBe("/planner")
  })

  it("crea la actividad desde el plan, avisa al responsable y deja el KPI", async () => {
    const lider = await persona("Líder Crea", "LIDER")
    const agente = await persona("Agente Crea", "AGENTE")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan crea ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: {
        name: "Plan con KPI",
        team: "MARKETING",
        empresaId: empresa.id,
        leaderId: lider.id,
        startsAt: new Date("2026-11-01"),
        targetAt: new Date("2026-11-30"),
      },
    })
    const creada = await crearActividadPlan(lider.actor, {
      proyectoId: proyecto.id,
      titulo: "Publicar la parrilla",
      assigneeId: agente.id,
      horasEstimadas: "6",
      kpiNombre: "Piezas",
      kpiMeta: "4",
      kpiUnidad: "videos",
      kpiActual: "1",
      fechaInicio: "2026-11-02",
      fechaFin: "2026-11-20",
    })
    const fila = await prisma.tarea.findUniqueOrThrow({ where: { id: creada.id } })
    expect(fila.assigneeId).toBe(agente.id)
    expect(Number(fila.horasEstimadas)).toBe(6)
    expect(fila.kpiNombre).toBe("Piezas")
    expect(Number(fila.kpiMeta)).toBe(4)
    expect(fila.fechaInicio).toBeTruthy()
    expect(await prisma.notification.findFirst({ where: { userId: agente.id, subject: { contains: "se te asignó" } } })).toBeTruthy()
    await editarFilaPlan(agente.actor, { id: creada.id, soloAvance: true, horasReales: "2", kpiActual: "3" })
    const avance = await prisma.tarea.findUniqueOrThrow({ where: { id: creada.id } })
    expect(Number(avance.horasReales)).toBe(2)
    expect(Number(avance.kpiActual)).toBe(3)
    await editarFilaPlan(agente.actor, { id: creada.id, status: "EN_CURSO" })
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: creada.id } })).status).toBe("EN_CURSO")
  })

  it("quien no lidera crea la actividad a su nombre", async () => {
    const lider = await persona("Líder Aviso Plan", "LIDER")
    const agente = await persona("Agente Aviso Plan", "AGENTE")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan aviso ${Date.now()}` } })
    const tipo = await prisma.requestType.findFirst({ where: { team: "MARKETING" } })
      ?? await prisma.requestType.create({ data: { team: "MARKETING", name: `Plan ${Date.now()}`, description: "Tipo de prueba del plan" } })
    const proyecto = await prisma.proyecto.create({
      data: {
        name: "Plan del agente",
        team: "MARKETING",
        empresaId: empresa.id,
        leaderId: lider.id,
        startsAt: new Date("2026-11-01"),
        targetAt: new Date("2026-11-30"),
      },
    })
    await prisma.request.create({
      data: {
        code: `MKT-PLAN-${Date.now()}`,
        title: "Caso visible del plan",
        description: "Sirve para que el agente vea el proyecto.",
        brand: "CIFES",
        empresaId: empresa.id,
        projectId: proyecto.id,
        priority: "MEDIA",
        prioritySuggested: "MEDIA",
        team: "MARKETING",
        status: "NUEVO",
        typeId: tipo.id,
        areaId: agente.actor.areaId,
        requesterId: agente.id,
        slaStartedAt: new Date(),
        slaTargetMinutes: 60,
      },
    })
    const creada = await crearActividadPlan(agente.actor, {
      proyectoId: proyecto.id,
      titulo: "Grabar el aula",
      assigneeId: lider.id,
    })
    const fila = await prisma.tarea.findUniqueOrThrow({ where: { id: creada.id } })
    expect(fila.assigneeId).toBe(agente.id)
  })

  it("asigna la persona del filtro cuando quien crea puede asignar", async () => {
    const lider = await persona("Líder Filtro", "LIDER")
    const agente = await persona("Agente Filtro", "AGENTE")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan filtro ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: "Plan con filtro", team: "MARKETING", empresaId: empresa.id, leaderId: lider.id, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-11-30") },
    })
    const creada = await crearActividadPlan(lider.actor, { proyectoId: proyecto.id, titulo: "Pieza del filtro", assigneeId: agente.id })
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: creada.id } })).assigneeId).toBe(agente.id)
    const propia = await crearActividadPlan(lider.actor, { proyectoId: proyecto.id, titulo: "Pieza propia" })
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: propia.id } })).assigneeId).toBe(lider.id)
  })

  it("permite borrar al creador, niega a otro agente y deja auditoría", async () => {
    const lider = await persona("Líder Borra", "LIDER")
    const agente = await persona("Agente Borra", "AGENTE")
    const otro = await persona("Otro Borra", "AGENTE")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan borra ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: "Plan para borrar", team: "MARKETING", empresaId: empresa.id, leaderId: lider.id, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-11-30") },
    })
    const creada = await crearActividadPlan(agente.actor, { proyectoId: proyecto.id, titulo: "Pieza borrable" })
    await expect(eliminarActividadPlan(otro.actor, { id: creada.id, subtareas: "soltar" })).rejects.toBeInstanceOf(PermisoDenegado)
    await eliminarActividadPlan(agente.actor, { id: creada.id, subtareas: "soltar" })
    const auditoria = await prisma.auditLog.findFirst({ where: { entityId: creada.id, action: "ELIMINAR" } })
    expect(auditoria?.actorId).toBe(agente.id)
    expect(auditoria?.toValue).toContain("Pieza borrable")
    expect(auditoria?.toValue).toContain("Plan para borrar")
  })

  it("guarda el orden global de los proyectos", async () => {
    const lider = await persona("Líder Orden Proy", "LIDER")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan orden proy ${Date.now()}` } })
    const base = { empresaId: empresa.id, leaderId: lider.id, team: "MARKETING" as const, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-11-30") }
    const primero = await prisma.proyecto.create({ data: { ...base, name: "Alfa orden", orden: 0 } })
    const segundo = await prisma.proyecto.create({ data: { ...base, name: "Beta orden", orden: 1 } })
    const tercero = await prisma.proyecto.create({ data: { ...base, name: "Gamma orden", orden: 2 } })
    await reordenarProyectos(lider.actor, { ids: [segundo.id, primero.id, tercero.id], movidoId: segundo.id })
    const orden = await prisma.proyecto.findMany({ where: { id: { in: [primero.id, segundo.id, tercero.id] } }, orderBy: { orden: "asc" } })
    expect(orden.map((item) => item.name)).toEqual(["Beta orden", "Alfa orden", "Gamma orden"])
  })

  it("reordena y mueve actividades y respeta el permiso del líder", async () => {
    const lider = await persona("Líder Orden", "LIDER")
    const agente = await persona("Agente Orden", "AGENTE")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan orden ${Date.now()}` } })
    const base = { empresaId: empresa.id, leaderId: lider.id, team: "MARKETING" as const, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-11-30") }
    const origen = await prisma.proyecto.create({ data: { ...base, name: "Origen orden" } })
    const destino = await prisma.proyecto.create({ data: { ...base, name: "Destino orden" } })
    const primera = await prisma.tarea.create({ data: { title: "Primera actividad", projectId: origen.id, createdById: lider.id, status: "PENDIENTE", orden: 0, fechaInicio: new Date("2026-11-02") } })
    const segunda = await prisma.tarea.create({ data: { title: "Segunda actividad", projectId: origen.id, createdById: lider.id, status: "PENDIENTE", orden: 1, fechaInicio: new Date("2026-11-03") } })
    await expect(reordenarActividades(agente.actor, [segunda.id, primera.id])).rejects.toBeInstanceOf(PermisoDenegado)
    await reordenarActividades(lider.actor, [segunda.id, primera.id])
    const ordenadas = await prisma.tarea.findMany({ where: { projectId: origen.id }, orderBy: { orden: "asc" } })
    expect(ordenadas.map((item) => item.id)).toEqual([segunda.id, primera.id])
    await expect(moverActividad(agente.actor, { id: primera.id, projectId: destino.id, parentId: null })).rejects.toBeInstanceOf(PermisoDenegado)
    await moverActividad(lider.actor, { id: primera.id, projectId: destino.id, parentId: null })
    const movida = await prisma.tarea.findUniqueOrThrow({ where: { id: primera.id } })
    expect(movida.projectId).toBe(destino.id)
    await moverActividad(lider.actor, { id: primera.id, projectId: origen.id, parentId: segunda.id })
    const anidada = await prisma.tarea.findUniqueOrThrow({ where: { id: primera.id } })
    expect(anidada.parentId).toBe(segunda.id)
    await expect(editarMasivo(agente.actor, { ids: [segunda.id], status: "EN_CURSO" })).rejects.toBeInstanceOf(PermisoDenegado)
    await editarMasivo(lider.actor, { ids: [segunda.id], status: "EN_CURSO" })
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: segunda.id } })).status).toBe("EN_CURSO")
  })

  it("crea el KPI del área, lo vincula y restaura una actividad borrada", async () => {
    const lider = await persona("Líder Kpi Plan", "LIDER")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan kpi ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: "Escuela kpi", description: "Área: Marketing", team: "MARKETING", empresaId: empresa.id, leaderId: lider.id, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-11-30") },
    })
    const tarea = await prisma.tarea.create({ data: { title: "Medir la respuesta", projectId: proyecto.id, createdById: lider.id, status: "PENDIENTE" } })
    const hija = await prisma.tarea.create({ data: { title: "Subtarea de ejemplo", projectId: proyecto.id, createdById: lider.id, status: "PENDIENTE", parentId: tarea.id } })
    const kpi = await crearKpiPlan(lider.actor, { tareaId: tarea.id, nombre: "Tasa de ejemplo", unidad: "sesiones" })
    expect(kpi.origen).toBe("area")
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: tarea.id } })).kpiId).toBe(kpi.id)
    const borrado = await eliminarActividadPlan(lider.actor, { id: tarea.id, subtareas: "borrar" })
    expect(borrado.hijas.map((item) => item.id)).toEqual([hija.id])
    expect(await prisma.tarea.findUnique({ where: { id: tarea.id } })).toBeNull()
    expect(await prisma.tarea.findUnique({ where: { id: hija.id } })).toBeNull()
    await restaurarActividadPlan(lider.actor, borrado)
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: tarea.id } })).kpiId).toBe(kpi.id)
    expect(await prisma.tarea.findUnique({ where: { id: hija.id } })).not.toBeNull()
  })

  it("rechaza una actividad nueva sin proyecto", async () => {
    const lider = await persona("Líder Suelta", "LIDER")
    await expect(guardarTarea(lider.actor, { title: "Actividad suelta", status: "PENDIENTE" })).rejects.toThrow(/proyecto/)
  })

  it("guarda observaciones y enlaces con el mismo permiso de edición", async () => {
    const lider = await persona("Líder Notas", "LIDER")
    const agente = await persona("Agente Notas", "AGENTE")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan notas ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: "Notas de prueba", description: "Área: Marketing", team: "MARKETING", empresaId: empresa.id, leaderId: lider.id, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-12-31") },
    })
    const tarea = await prisma.tarea.create({ data: { title: "Pieza con notas", projectId: proyecto.id, createdById: lider.id, assigneeId: lider.id } })
    expect((await crearObservacionPlan(agente.actor, { tareaId: tarea.id, cuerpo: "Lo vi en el equipo" })).autor).toBe("Agente Notas")
    await expect(guardarEvidencia(agente.actor, { tareaId: tarea.id, nombre: "nota.eml", mime: "message/rfc822", bytes: Buffer.from("From: Ana Ejemplo <ana.ejemplo@cifes.edu.co>\nSubject: Nota\nDate: Mon, 30 Nov 2026 15:00:00 -0500\n\nHola.\n") })).rejects.toBeInstanceOf(PermisoDenegado)
    await expect(crearObservacionPlan(lider.actor, { tareaId: tarea.id, cuerpo: "Llamar al 3104567890" })).rejects.toThrow(/datos personales/)
    const nota = await crearObservacionPlan(lider.actor, { tareaId: tarea.id, cuerpo: "Llamar al 3104567890", revisado: true })
    expect(nota.autor).toBe("Líder Notas")
    const enlace = await crearEnlacePlan(lider.actor, { tareaId: tarea.id, url: "https://figma.com/file/ejemplo", titulo: "Guion" })
    expect(enlace.url).toMatch(/^https:\/\/figma.com/)
    await expect(crearEnlacePlan(lider.actor, { tareaId: tarea.id, url: "ftp://archivos.local/a" })).rejects.toThrow(/http/)
    const visto = await listarPlan(lider.actor)
    expect(visto.find((fila) => fila.id === tarea.id)?.observaciones).toHaveLength(2)
    expect(visto.find((fila) => fila.id === tarea.id)?.enlaces).toHaveLength(1)
    await expect(eliminarObservacionPlan(agente.actor, nota.id)).rejects.toBeInstanceOf(PermisoDenegado)
    await eliminarObservacionPlan(lider.actor, nota.id)
    await crearObservacionPlan(lider.actor, { tareaId: tarea.id, cuerpo: "Queda para el borrado" })
    await prisma.contenidoPieza.create({
      data: { tareaId: tarea.id, codigo: `ZZ-TEST-${Date.now()}`, frente: "ESCUELA_CIFES", tipo: "Video", fechaEntrega: new Date("2026-12-01T12:00:00.000Z") },
    })
    expect(await guardarMetaContenido(lider.actor, { userId: lider.id, proyectoId: proyecto.id, videosPorDia: 4 })).toBe(4)
    const contenidos = await listarContenidos(lider.actor)
    expect(contenidos.find((fila) => fila.tareaId === tarea.id)?.videosPorDia).toBe(4)
    await prisma.tarea.delete({ where: { id: tarea.id } })
    expect(await prisma.tareaObservacion.count({ where: { tareaId: tarea.id } })).toBe(0)
    expect(await prisma.contenidoPieza.count({ where: { tareaId: tarea.id } })).toBe(0)
  })

  it("guarda el criterio y un enlace del entregable", async () => {
    const lider = await persona("Líder Criterio", "LIDER")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan criterio ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: "Criterio de prueba", description: "Área: Marketing", team: "MARKETING", empresaId: empresa.id, leaderId: lider.id, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-12-31") },
    })
    const tarea = await prisma.tarea.create({ data: { title: "Publicar", projectId: proyecto.id, createdById: lider.id } })
    const entregable = await prisma.entregable.create({ data: { proyectoId: proyecto.id, nombre: "Semana de prueba" } })
    await editarFilaPlan(lider.actor, { id: tarea.id, criterioAceptacion: "Queda visible" })
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: tarea.id } })).criterioAceptacion).toBe("Queda visible")
    const enlace = await crearEnlaceEntregable(lider.actor, { entregableId: entregable.id, url: "https://drive.google.com/file/d/1", titulo: "Brief" })
    expect(enlace.titulo).toBe("Brief")
    const lista = await listarEntregables(lider.actor)
    expect(lista.find((item) => item.id === entregable.id)?.enlaces).toHaveLength(1)
  })

  it("anota el historial y guarda una evidencia de correo", async () => {
    const lider = await persona("Líder Evidencia", "LIDER")
    const agente = await persona("Agente Evidencia", "AGENTE")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan evidencia ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: "Evidencias de prueba", description: "Área: Marketing", team: "MARKETING", empresaId: empresa.id, leaderId: lider.id, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-12-31") },
    })
    const creada = await crearActividadPlan(lider.actor, { proyectoId: proyecto.id, titulo: "Armar la pieza ficticia" })
    await editarFilaPlan(lider.actor, { id: creada.id, status: "EN_CURSO" })
    const correo = Buffer.from("From: Ana Ejemplo <ana.ejemplo@cifes.edu.co>\nSubject: Pieza ficticia lista\nDate: Mon, 30 Nov 2026 15:00:00 -0500\n\nHola.\n")
    const evidencia = await guardarEvidencia(lider.actor, { tareaId: creada.id, nombre: "pieza.eml", mime: "message/rfc822", bytes: correo })
    expect(evidencia.eml).toMatchObject({ de: "Ana Ejemplo <ana.ejemplo@cifes.edu.co>", asunto: "Pieza ficticia lista" })
    await editarFilaPlan(lider.actor, { id: creada.id, kpiNombre: "Reproducciones", kpiMeta: "1000", kpiActual: "40", kpiUnidad: "vistas", kpiOperacion: "Publicar a tiempo", kpiOperacionMeta: "3", kpiOperacionActual: "1", kpiOperacionUnidad: "piezas" })
    const vercel = process.env.VERCEL
    process.env.VERCEL = "1"
    try {
      const detalle = await obtenerTareaDetalle(lider.actor, creada.id)
      expect(detalle?.creadaPor).toBe("Líder Evidencia")
      expect(detalle?.almacen).toBe("no configurado")
      expect(detalle?.historial.some((evento) => evento.campo === "creacion")).toBe(true)
      expect(detalle?.historial.some((evento) => evento.campo === "estado" && evento.valorNuevo === "En curso")).toBe(true)
      expect(detalle?.evidencias[0]).toMatchObject({ id: evidencia.id, nombre: "pieza.eml", eml: null })
      expect(detalle?.kpiNombre).toBe("Reproducciones")
      expect(detalle?.kpiOperacion).toBe("Publicar a tiempo")
      expect(detalle?.historial.some((evento) => evento.campo === "kpiExito" && evento.valorNuevo.includes("Reproducciones"))).toBe(true)
      expect(detalle?.historial.some((evento) => evento.campo === "kpiOperacion" && evento.valorNuevo.includes("Publicar a tiempo"))).toBe(true)
    } finally {
      if (vercel === undefined) delete process.env.VERCEL
      else process.env.VERCEL = vercel
    }
    expect((await listarPlan(lider.actor)).find((fila) => fila.id === creada.id)?.adjuntos).toBe(1)
    await expect(eliminarEvidencia(agente.actor, evidencia.id)).rejects.toBeInstanceOf(PermisoDenegado)
    await eliminarEvidencia(lider.actor, evidencia.id)
    expect(await prisma.tareaAdjunto.count({ where: { tareaId: creada.id } })).toBe(0)
  })

  it("no marca hecha una pieza sin el link del video y lo anota al guardarlo", async () => {
    const lider = await persona("Líder Link", "LIDER")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan link ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: "Piezas de prueba", description: "Área: Marketing", team: "MARKETING", empresaId: empresa.id, leaderId: lider.id, startsAt: new Date("2026-12-01"), targetAt: new Date("2026-12-31") },
    })
    const tarea = await prisma.tarea.create({
      data: {
        title: "Video sin enlace",
        projectId: proyecto.id,
        createdById: lider.id,
        status: "PENDIENTE",
        contenido: { create: { codigo: `R33-${Date.now()}`, frente: "ESCUELA_CIFES", tipo: "Video", fechaEntrega: new Date("2026-12-02T12:00:00.000Z") } },
      },
    })
    await expect(editarFilaPlan(lider.actor, { id: tarea.id, status: "HECHA" })).rejects.toThrow(/link del video/)
    const url = await guardarLinkVideo(lider.actor, { tareaId: tarea.id, url: "https://drive.google.com/file/d/ejemplo" })
    expect(url).toMatch(/^https:\/\/drive/)
    await editarFilaPlan(lider.actor, { id: tarea.id, status: "HECHA" })
    const detalle = await obtenerTareaDetalle(lider.actor, tarea.id)
    expect(detalle?.linkVideo).toMatch(/drive\.google/)
    expect(detalle?.estado).toBe("HECHA")
    expect(detalle?.historial.some((evento) => evento.campo === "linkVideo" && evento.usuario === "Líder Link")).toBe(true)
  })

  it("el agente crea en su equipo y solo edita las tareas propias", async () => {
    const lider = await persona("Líder Propia", "LIDER")
    const agente = await persona("Agente Propia", "AGENTE")
    const secundario = await persona("Secundario Propia", "AGENTE")
    const companero = await persona("Compañero Propia", "AGENTE")
    const admin = await persona("Admin Propia", "ADMIN")
    const empresa = await prisma.empresa.create({ data: { name: `Empresa plan propia ${Date.now()}` } })
    const proyecto = await prisma.proyecto.create({
      data: { name: "Plan del agente propio", team: "MARKETING", empresaId: empresa.id, leaderId: lider.id, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-12-31") },
    })
    const otro = await prisma.proyecto.create({
      data: { name: "Plan de producto", team: "DESARROLLO", empresaId: empresa.id, leaderId: admin.id, startsAt: new Date("2026-11-01"), targetAt: new Date("2026-12-31") },
    })
    await expect(crearActividadPlan(agente.actor, { proyectoId: otro.id, titulo: "No es mi equipo" })).rejects.toBeInstanceOf(PermisoDenegado)
    await expect(crearEntregable(agente.actor, { proyectoId: otro.id, nombre: "Entregable ajeno" })).rejects.toBeInstanceOf(PermisoDenegado)
    const creada = await crearActividadPlan(agente.actor, { proyectoId: proyecto.id, titulo: "Grabar la clase" })
    const entregable = await crearEntregable(agente.actor, { proyectoId: proyecto.id, nombre: "Semana propia" })
    expect(entregable.proyectoId).toBe(proyecto.id)
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: creada.id } })).createdById).toBe(agente.id)
    await editarFilaPlan(lider.actor, { id: creada.id, assigneeIds: [agente.id, secundario.id] })
    for (const actor of [agente.actor, secundario.actor]) {
      await editarFilaPlan(actor, { id: creada.id, title: `Grabar la clase ${actor.id.slice(0, 4)}`, status: "EN_CURSO", fechaInicio: "2026-11-03", fechaFin: "2026-11-20", horasEstimadas: "4", horasReales: "1", kpiNombre: "Vistas", kpiMeta: "10", kpiUnidad: "clips", kpiActual: "2", assigneeIds: [agente.id, secundario.id] })
    }
    await editarFilaPlan(lider.actor, { id: creada.id, assigneeIds: [secundario.id] })
    await editarFilaPlan(agente.actor, { id: creada.id, title: "Grabar la clase del creador" })
    await editarFilaPlan(lider.actor, { id: creada.id, assigneeIds: [agente.id, secundario.id] })
    const propia = await prisma.tarea.findUniqueOrThrow({ where: { id: creada.id } })
    expect(propia.status).toBe("EN_CURSO")
    expect(propia.title).toContain("Grabar la clase")
    expect(Number(propia.horasReales)).toBe(1)
    expect(propia.kpiNombre).toBe("Vistas")
    expect((await prisma.tareaAsignacion.findMany({ where: { tareaId: creada.id } })).map((item) => item.userId).sort()).toEqual([agente.id, secundario.id].sort())
    const correo = Buffer.from("From: Ana Ejemplo <ana.ejemplo@cifes.edu.co>\nSubject: Clase lista\nDate: Mon, 30 Nov 2026 15:00:00 -0500\n\nHola.\n")
    await guardarEvidencia(agente.actor, { tareaId: creada.id, nombre: "clase.eml", mime: "message/rfc822", bytes: correo })
    expect((await crearObservacionPlan(agente.actor, { tareaId: creada.id, cuerpo: "Quedó grabada" })).cuerpo).toBe("Quedó grabada")
    const vista = (await listarPlan(companero.actor)).find((fila) => fila.id === creada.id)
    expect(vista?.puedeEditar).toBe(false)
    expect(vista?.puedeMarcar).toBe(false)
    expect(vista?.puedeComentar).toBe(true)
    expect((await crearObservacionPlan(companero.actor, { tareaId: creada.id, cuerpo: "La vi" })).autor).toBe("Compañero Propia")
    await expect(editarFilaPlan(companero.actor, { id: creada.id, status: "HECHA" })).rejects.toBeInstanceOf(PermisoDenegado)
    await expect(editarFilaPlan(companero.actor, { id: creada.id, title: "Otro título" })).rejects.toBeInstanceOf(PermisoDenegado)
    await expect(editarFilaPlan(companero.actor, { id: creada.id, assigneeIds: [companero.id] })).rejects.toBeInstanceOf(PermisoDenegado)
    await expect(guardarEvidencia(companero.actor, { tareaId: creada.id, nombre: "ajena.eml", mime: "message/rfc822", bytes: correo })).rejects.toBeInstanceOf(PermisoDenegado)
    expect(puedeAdministrar(agente.actor)).toBe(false)
    await expect(cambiarEquipoProyecto(agente.actor, proyecto.id, "GROWTH")).rejects.toBeInstanceOf(PermisoDenegado)
    await expect(eliminarEnPapelera(agente.actor, "proyecto", proyecto.id)).rejects.toBeInstanceOf(PermisoDenegado)
    await expect(eliminarEnPapelera(agente.actor, "entregable", entregable.id)).rejects.toBeInstanceOf(PermisoDenegado)
    await editarFilaPlan(lider.actor, { id: creada.id, bloqueo: "Guion" })
    expect((await prisma.tarea.findUniqueOrThrow({ where: { id: creada.id } })).bloqueo).toBe("Guion")
    await editarFilaPlan(admin.actor, { id: creada.id, status: "PENDIENTE" })
    const detalle = await obtenerTareaDetalle(agente.actor, creada.id)
    expect(detalle?.puedeEditar).toBe(true)
    expect(detalle?.puedeComentar).toBe(true)
    expect(detalle?.puedeCrear).toBe(true)
    expect(detalle?.puedeMarcar).toBe(true)
    const ajenoDetalle = await obtenerTareaDetalle(companero.actor, creada.id)
    expect(ajenoDetalle?.puedeEditar).toBe(false)
    expect(ajenoDetalle?.puedeMarcar).toBe(false)
    expect(ajenoDetalle?.puedeComentar).toBe(true)
  })
})
