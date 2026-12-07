ALTER TABLE "ContenidoPieza" ADD COLUMN "archivada" BOOLEAN NOT NULL DEFAULT false;

CREATE TYPE "TipoFechaEspecial" AS ENUM ('FESTIVO', 'COMERCIAL', 'PROPIA');
CREATE TYPE "EspacioFecha" AS ENUM ('CIFES', 'LUVANIA', 'AMBOS');

CREATE TABLE "FechaEspecial" (
    "id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" "TipoFechaEspecial" NOT NULL,
    "espacio" "EspacioFecha" NOT NULL DEFAULT 'AMBOS',
    "recurrente" BOOLEAN NOT NULL DEFAULT false,
    "nota" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FechaEspecial_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FechaEspecial_fecha_nombre_espacio_key" ON "FechaEspecial"("fecha", "nombre", "espacio");
CREATE INDEX "FechaEspecial_fecha_idx" ON "FechaEspecial"("fecha");
