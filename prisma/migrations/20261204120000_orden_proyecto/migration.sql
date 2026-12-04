ALTER TABLE "Proyecto" ADD COLUMN "orden" INTEGER NOT NULL DEFAULT 0;

WITH ordenado AS (
  SELECT "id", (ROW_NUMBER() OVER (ORDER BY "name" ASC, "id" ASC) - 1) AS n
  FROM "Proyecto"
)
UPDATE "Proyecto" AS proyecto
SET "orden" = ordenado.n
FROM ordenado
WHERE proyecto."id" = ordenado."id";

CREATE INDEX "Proyecto_orden_idx" ON "Proyecto"("orden");
