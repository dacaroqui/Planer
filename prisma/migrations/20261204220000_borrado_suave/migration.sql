ALTER TABLE "Proyecto" ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "deletedById" TEXT;

ALTER TABLE "Entregable" ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "deletedById" TEXT;

CREATE INDEX "Proyecto_deletedAt_idx" ON "Proyecto"("deletedAt");
CREATE INDEX "Entregable_deletedAt_idx" ON "Entregable"("deletedAt");

ALTER TABLE "Proyecto" ADD CONSTRAINT "Proyecto_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Entregable" ADD CONSTRAINT "Entregable_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
