ALTER TABLE "Proyecto" ADD COLUMN "notas" TEXT;

CREATE TABLE "ProyectoEnlace" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "titulo" TEXT,
    "creadoPorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProyectoEnlace_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProyectoAdjunto" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "path" TEXT NOT NULL,
    "subidoPorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProyectoAdjunto_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProyectoHistorial" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "campo" TEXT NOT NULL,
    "valorAnterior" TEXT NOT NULL DEFAULT '',
    "valorNuevo" TEXT NOT NULL DEFAULT '',
    "usuarioId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProyectoHistorial_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProyectoEnlace_proyectoId_createdAt_idx" ON "ProyectoEnlace"("proyectoId", "createdAt");
CREATE INDEX "ProyectoAdjunto_proyectoId_createdAt_idx" ON "ProyectoAdjunto"("proyectoId", "createdAt");
CREATE INDEX "ProyectoHistorial_proyectoId_createdAt_idx" ON "ProyectoHistorial"("proyectoId", "createdAt");

ALTER TABLE "ProyectoEnlace" ADD CONSTRAINT "ProyectoEnlace_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProyectoEnlace" ADD CONSTRAINT "ProyectoEnlace_creadoPorId_fkey" FOREIGN KEY ("creadoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProyectoAdjunto" ADD CONSTRAINT "ProyectoAdjunto_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProyectoAdjunto" ADD CONSTRAINT "ProyectoAdjunto_subidoPorId_fkey" FOREIGN KEY ("subidoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProyectoHistorial" ADD CONSTRAINT "ProyectoHistorial_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProyectoHistorial" ADD CONSTRAINT "ProyectoHistorial_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
