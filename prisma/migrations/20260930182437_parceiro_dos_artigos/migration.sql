-- AlterTable
ALTER TABLE "ArtigoAvulso" ADD COLUMN "parceiroSessao" TEXT;

-- CreateTable
CREATE TABLE "MensagemArtigo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "artigoId" TEXT NOT NULL,
    "papel" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "contexto" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MensagemArtigo_artigoId_fkey" FOREIGN KEY ("artigoId") REFERENCES "ArtigoAvulso" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "MensagemArtigo_artigoId_createdAt_idx" ON "MensagemArtigo"("artigoId", "createdAt");
