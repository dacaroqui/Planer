CREATE TABLE "HorarioDia" (
    "userId" TEXT NOT NULL,
    "dia" INTEGER NOT NULL,
    "trabaja" BOOLEAN NOT NULL DEFAULT true,
    "inicio" TEXT NOT NULL DEFAULT '08:00',
    "fin" TEXT NOT NULL DEFAULT '17:00',
    "notas" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "HorarioDia_pkey" PRIMARY KEY ("userId","dia")
);

ALTER TABLE "HorarioDia" ADD CONSTRAINT "HorarioDia_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
