-- Link del video de una pieza. Nace vacío. La tarea guarda el mismo enlace
-- para mostrarlo como evidencia y en el historial.

ALTER TABLE "ContenidoPieza" ADD COLUMN "linkVideo" TEXT;
ALTER TABLE "Tarea" ADD COLUMN "linkVideo" TEXT;
