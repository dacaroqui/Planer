-- Empresa Escuela y ruteo configurable. No borra CIFES, Luvania ni Ambas/Transversal.

INSERT INTO "Empresa" ("id", "name", "active", "createdAt")
SELECT 'empresa_escuela', 'Escuela', true, NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM "Empresa" WHERE "name" = 'Escuela'
);

INSERT INTO "CatalogItem" ("id", "kind", "key", "name", "description", "icon", "color", "active", "sortOrder")
SELECT 'marca_escuela', 'MARCA', 'ESCUELA', 'Escuela', '', '', '', true, 4
WHERE NOT EXISTS (
  SELECT 1 FROM "CatalogItem" WHERE "kind" = 'MARCA' AND "key" = 'ESCUELA'
);

CREATE TABLE "RuteoEmpresa" (
    "id" TEXT NOT NULL,
    "empresaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RuteoEmpresa_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RuteoEmpresa_empresaId_userId_key" ON "RuteoEmpresa"("empresaId", "userId");
CREATE INDEX "RuteoEmpresa_empresaId_orden_idx" ON "RuteoEmpresa"("empresaId", "orden");

ALTER TABLE "RuteoEmpresa" ADD CONSTRAINT "RuteoEmpresa_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RuteoEmpresa" ADD CONSTRAINT "RuteoEmpresa_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "RuteoEmpresa" ("id", "empresaId", "userId", "orden")
SELECT 'ruteo_escuela_edwin', e."id", u."id", 0
FROM "Empresa" e
JOIN "User" u ON lower(u."email") = 'edwinlizcano@cifes.edu.co'
WHERE e."name" = 'Escuela'
AND NOT EXISTS (
  SELECT 1 FROM "RuteoEmpresa" r WHERE r."empresaId" = e."id" AND r."userId" = u."id"
);
