-- Metadatos de OneDrive. Las columnas son opcionales: los adjuntos ya guardados siguen igual.
ALTER TABLE "TareaAdjunto" ADD COLUMN "driveItemId" TEXT;
ALTER TABLE "TareaAdjunto" ADD COLUMN "webUrl" TEXT;
