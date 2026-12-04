-- Criterio de aceptación de la actividad, y notas y enlaces del entregable.
-- Las columnas y tablas nuevas nacen vacías. Borrar el entregable borra sus notas y enlaces.

ALTER TABLE "Tarea" ADD COLUMN "criterioAceptacion" TEXT;

CREATE TABLE "EntregableObservacion" (
  "id" TEXT NOT NULL,
  "entregableId" TEXT NOT NULL,
  "autorId" TEXT NOT NULL,
  "cuerpo" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EntregableObservacion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EntregableEnlace" (
  "id" TEXT NOT NULL,
  "entregableId" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "titulo" TEXT,
  "creadoPorId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EntregableEnlace_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EntregableObservacion_entregableId_createdAt_idx" ON "EntregableObservacion"("entregableId", "createdAt");
CREATE INDEX "EntregableEnlace_entregableId_createdAt_idx" ON "EntregableEnlace"("entregableId", "createdAt");

ALTER TABLE "EntregableObservacion" ADD CONSTRAINT "EntregableObservacion_entregableId_fkey" FOREIGN KEY ("entregableId") REFERENCES "Entregable"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EntregableObservacion" ADD CONSTRAINT "EntregableObservacion_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EntregableEnlace" ADD CONSTRAINT "EntregableEnlace_entregableId_fkey" FOREIGN KEY ("entregableId") REFERENCES "Entregable"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EntregableEnlace" ADD CONSTRAINT "EntregableEnlace_creadoPorId_fkey" FOREIGN KEY ("creadoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
