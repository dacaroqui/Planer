-- Correo de invitación pendiente en la tarea. Additive y nullable.
-- Al aceptar la invitación, el mismo transaction pone assigneeId y limpia estas columnas.
-- MetaContenido.pendienteEmail guarda la meta diaria hasta que exista la cuenta.

ALTER TABLE "Tarea" ADD COLUMN "responsablePendienteEmail" TEXT;
ALTER TABLE "Tarea" ADD COLUMN "responsablePendienteNombre" TEXT;

CREATE INDEX "Tarea_responsablePendienteEmail_idx" ON "Tarea"("responsablePendienteEmail");

ALTER TABLE "MetaContenido" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "MetaContenido" ADD COLUMN "pendienteEmail" TEXT;

CREATE UNIQUE INDEX "MetaContenido_pendienteEmail_proyectoId_key" ON "MetaContenido"("pendienteEmail", "proyectoId");
