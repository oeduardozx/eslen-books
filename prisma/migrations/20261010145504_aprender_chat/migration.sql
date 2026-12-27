-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_MensagemTrilha" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "trilhaId" TEXT NOT NULL,
    "papel" TEXT NOT NULL,
    "texto" TEXT NOT NULL DEFAULT '',
    "quiz" TEXT,
    "resposta" INTEGER,
    "etapa" TEXT NOT NULL,
    "conceito" TEXT,
    "concluiu" BOOLEAN NOT NULL DEFAULT false,
    "visual" TEXT,
    "tipo" TEXT NOT NULL DEFAULT 'texto',
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MensagemTrilha_trilhaId_fkey" FOREIGN KEY ("trilhaId") REFERENCES "Trilha" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_MensagemTrilha" ("conceito", "concluiu", "criadaEm", "etapa", "id", "papel", "quiz", "resposta", "texto", "trilhaId", "visual") SELECT "conceito", "concluiu", "criadaEm", "etapa", "id", "papel", "quiz", "resposta", "texto", "trilhaId", "visual" FROM "MensagemTrilha";
DROP TABLE "MensagemTrilha";
ALTER TABLE "new_MensagemTrilha" RENAME TO "MensagemTrilha";
CREATE INDEX "MensagemTrilha_trilhaId_criadaEm_idx" ON "MensagemTrilha"("trilhaId", "criadaEm");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
