-- AlterTable
ALTER TABLE "MensagemTrilha" ADD COLUMN "visual" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Trilha" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookId" TEXT NOT NULL,
    "objetivo" TEXT NOT NULL,
    "contexto" TEXT,
    "estilo" TEXT NOT NULL,
    "etapa" TEXT NOT NULL DEFAULT 'sondando',
    "modo" TEXT NOT NULL DEFAULT 'essencial',
    "mapa" TEXT NOT NULL DEFAULT 'lendo',
    "leitura" TEXT NOT NULL DEFAULT '[]',
    "recursos" TEXT,
    "erro" TEXT,
    "conceitos" TEXT NOT NULL DEFAULT '[]',
    "plano" TEXT NOT NULL DEFAULT '[]',
    "atual" TEXT,
    "rodada" INTEGER NOT NULL DEFAULT 0,
    "sessao" TEXT,
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadaEm" DATETIME NOT NULL,
    CONSTRAINT "Trilha_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Trilha" ("atual", "atualizadaEm", "bookId", "conceitos", "contexto", "criadaEm", "erro", "estilo", "etapa", "id", "objetivo", "plano", "rodada", "sessao") SELECT "atual", "atualizadaEm", "bookId", "conceitos", "contexto", "criadaEm", "erro", "estilo", "etapa", "id", "objetivo", "plano", "rodada", "sessao" FROM "Trilha";
DROP TABLE "Trilha";
ALTER TABLE "new_Trilha" RENAME TO "Trilha";
CREATE UNIQUE INDEX "Trilha_bookId_key" ON "Trilha"("bookId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
