-- Evidencias y historial de la actividad. Las tablas nacen vacías.
-- Quién creó la tarea ya vive en Tarea.createdById.

CREATE TABLE "TareaAdjunto" (
  "id" TEXT NOT NULL,
  "tareaId" TEXT NOT NULL,
  "nombre" TEXT NOT NULL,
  "mime" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "path" TEXT NOT NULL,
  "subidoPorId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TareaAdjunto_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TareaHistorial" (
  "id" TEXT NOT NULL,
  "tareaId" TEXT NOT NULL,
  "campo" TEXT NOT NULL,
  "valorAnterior" TEXT NOT NULL DEFAULT '',
  "valorNuevo" TEXT NOT NULL DEFAULT '',
  "usuarioId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TareaHistorial_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TareaAdjunto_tareaId_createdAt_idx" ON "TareaAdjunto"("tareaId", "createdAt");
CREATE INDEX "TareaHistorial_tareaId_createdAt_idx" ON "TareaHistorial"("tareaId", "createdAt");

ALTER TABLE "TareaAdjunto" ADD CONSTRAINT "TareaAdjunto_tareaId_fkey" FOREIGN KEY ("tareaId") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TareaAdjunto" ADD CONSTRAINT "TareaAdjunto_subidoPorId_fkey" FOREIGN KEY ("subidoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TareaHistorial" ADD CONSTRAINT "TareaHistorial_tareaId_fkey" FOREIGN KEY ("tareaId") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TareaHistorial" ADD CONSTRAINT "TareaHistorial_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
