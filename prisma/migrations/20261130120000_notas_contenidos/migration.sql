-- Observaciones y enlaces de una actividad, la ficha de contenidos y la meta diaria.
-- No modifica filas existentes. Al borrar la tarea se borran notas, enlaces y la pieza.

CREATE TABLE "TareaObservacion" (
  "id" TEXT NOT NULL,
  "tareaId" TEXT NOT NULL,
  "autorId" TEXT NOT NULL,
  "cuerpo" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TareaObservacion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TareaEnlace" (
  "id" TEXT NOT NULL,
  "tareaId" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "titulo" TEXT,
  "creadoPorId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TareaEnlace_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ContenidoPieza" (
  "id" TEXT NOT NULL,
  "tareaId" TEXT NOT NULL,
  "codigo" TEXT NOT NULL,
  "frente" TEXT NOT NULL,
  "tipo" TEXT NOT NULL,
  "canal" TEXT NOT NULL DEFAULT '',
  "formato" TEXT,
  "fechaEntrega" TIMESTAMP(3) NOT NULL,
  "fechaPublicacion" TIMESTAMP(3),
  "semana" TEXT,
  "fase" TEXT,
  "origen" TEXT,
  "guion" TEXT,
  "referenciaUrl" TEXT,
  "kpiExito" TEXT,
  "notas" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ContenidoPieza_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MetaContenido" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "proyectoId" TEXT NOT NULL,
  "videosPorDia" INTEGER NOT NULL DEFAULT 3,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MetaContenido_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ContenidoPieza_tareaId_key" ON "ContenidoPieza"("tareaId");
CREATE UNIQUE INDEX "ContenidoPieza_codigo_key" ON "ContenidoPieza"("codigo");
CREATE INDEX "ContenidoPieza_frente_fechaEntrega_idx" ON "ContenidoPieza"("frente", "fechaEntrega");
CREATE INDEX "ContenidoPieza_fechaEntrega_idx" ON "ContenidoPieza"("fechaEntrega");
CREATE UNIQUE INDEX "MetaContenido_userId_proyectoId_key" ON "MetaContenido"("userId", "proyectoId");
CREATE INDEX "TareaObservacion_tareaId_createdAt_idx" ON "TareaObservacion"("tareaId", "createdAt");
CREATE INDEX "TareaEnlace_tareaId_createdAt_idx" ON "TareaEnlace"("tareaId", "createdAt");

ALTER TABLE "TareaObservacion" ADD CONSTRAINT "TareaObservacion_tareaId_fkey" FOREIGN KEY ("tareaId") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TareaObservacion" ADD CONSTRAINT "TareaObservacion_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TareaEnlace" ADD CONSTRAINT "TareaEnlace_tareaId_fkey" FOREIGN KEY ("tareaId") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TareaEnlace" ADD CONSTRAINT "TareaEnlace_creadoPorId_fkey" FOREIGN KEY ("creadoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ContenidoPieza" ADD CONSTRAINT "ContenidoPieza_tareaId_fkey" FOREIGN KEY ("tareaId") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MetaContenido" ADD CONSTRAINT "MetaContenido_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MetaContenido" ADD CONSTRAINT "MetaContenido_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
