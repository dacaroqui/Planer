import { PrismaClient } from "@prisma/client"

const globalForPrisma = globalThis as unknown as { prismaBase?: PrismaClient; prisma?: PrismaClient }

function dondeVivo(where: unknown) {
  return { AND: [where ?? {}, { deletedAt: null }] }
}

function dondeTarea(where: unknown) {
  return {
    AND: [
      where ?? {},
      { OR: [{ projectId: null }, { project: { deletedAt: null } }] },
      { OR: [{ entregableId: null }, { entregable: { deletedAt: null } }] },
    ],
  }
}

function consultasVivas() {
  return {
    async findMany({ args, query }: { args: { where?: unknown; select?: Record<string, unknown> | null }; query: (args: unknown) => Promise<unknown> }) {
      args.where = dondeVivo(args.where)
      return query(args)
    },
    async findFirst({ args, query }: { args: { where?: unknown }; query: (args: unknown) => Promise<unknown> }) {
      args.where = dondeVivo(args.where)
      return query(args)
    },
    async count({ args, query }: { args: { where?: unknown }; query: (args: unknown) => Promise<unknown> }) {
      args.where = dondeVivo(args.where)
      return query(args)
    },
    async aggregate({ args, query }: { args: { where?: unknown }; query: (args: unknown) => Promise<unknown> }) {
      args.where = dondeVivo(args.where)
      return query(args)
    },
    async groupBy({ args, query }: { args: { where?: unknown }; query: (args: unknown) => Promise<unknown> }) {
      args.where = dondeVivo(args.where)
      return query(args)
    },
    async findUnique({ args, query }: { args: { select?: Record<string, unknown> | null }; query: (args: unknown) => Promise<{ deletedAt?: Date | null } | null> }) {
      const pidio = Boolean(args.select?.deletedAt)
      if (args.select) args.select = { ...args.select, deletedAt: true }
      const row = await query(args)
      if (!row || row.deletedAt) return null
      if (args.select && !pidio) {
        const copia = { ...row }
        delete copia.deletedAt
        return copia
      }
      return row
    },
    async findUniqueOrThrow({ args, query }: { args: { select?: Record<string, unknown> | null }; query: (args: unknown) => Promise<{ deletedAt?: Date | null }> }) {
      const pidio = Boolean(args.select?.deletedAt)
      if (args.select) args.select = { ...args.select, deletedAt: true }
      const row = await query(args)
      if (row.deletedAt) throw new Error("No se encontró el registro.")
      if (args.select && !pidio) {
        const copia = { ...row }
        delete copia.deletedAt
        return copia
      }
      return row
    },
  }
}

function consultasTarea() {
  return {
    async findMany({ args, query }: { args: { where?: unknown }; query: (args: unknown) => Promise<unknown> }) {
      args.where = dondeTarea(args.where)
      return query(args)
    },
    async findFirst({ args, query }: { args: { where?: unknown }; query: (args: unknown) => Promise<unknown> }) {
      args.where = dondeTarea(args.where)
      return query(args)
    },
    async count({ args, query }: { args: { where?: unknown }; query: (args: unknown) => Promise<unknown> }) {
      args.where = dondeTarea(args.where)
      return query(args)
    },
    async findUnique({ args, query }: { args: { include?: { project?: unknown; entregable?: unknown } }; query: (args: unknown) => Promise<{ project?: { deletedAt?: Date | null } | null; entregable?: { deletedAt?: Date | null } | null } | null> }) {
      const row = await query(args)
      if (row?.project?.deletedAt || row?.entregable?.deletedAt) return null
      return row
    },
  }
}

function ocultarBorrados(base: PrismaClient) {
  return base.$extends({
    query: {
      proyecto: consultasVivas() as never,
      entregable: consultasVivas() as never,
      tarea: consultasTarea() as never,
    },
  })
}

const prismaBase = globalForPrisma.prismaBase ?? new PrismaClient()

export { prismaBase }
export const prisma = (globalForPrisma.prisma ?? ocultarBorrados(prismaBase)) as unknown as PrismaClient

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaBase = prismaBase
  globalForPrisma.prisma = prisma
}
