-- Urgencia de la tarea, distinta de la prioridad del requerimiento.
-- La columna nace vacía: las tareas que ya existen quedan sin urgencia.
CREATE TYPE "Urgencia" AS ENUM ('URGENTE', 'SIGUIENTE', 'DESPUES');

ALTER TABLE "Tarea" ADD COLUMN "urgencia" "Urgencia";
