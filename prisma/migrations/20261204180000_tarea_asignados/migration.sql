CREATE TABLE "TareaAsignacion" (
    "id" TEXT NOT NULL,
    "tareaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "TareaAsignacion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TareaAsignacion_tareaId_userId_key" ON "TareaAsignacion"("tareaId", "userId");
CREATE INDEX "TareaAsignacion_userId_idx" ON "TareaAsignacion"("userId");

ALTER TABLE "TareaAsignacion" ADD CONSTRAINT "TareaAsignacion_tareaId_fkey" FOREIGN KEY ("tareaId") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TareaAsignacion" ADD CONSTRAINT "TareaAsignacion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "TareaAsignacion" ("id", "tareaId", "userId", "orden")
SELECT 'asg_' || "id", "id", "assigneeId", 0
FROM "Tarea"
WHERE "assigneeId" IS NOT NULL
ON CONFLICT ("tareaId", "userId") DO NOTHING;
