-- CreateTable
CREATE TABLE "Trilha" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookId" TEXT NOT NULL,
    "objetivo" TEXT NOT NULL,
    "contexto" TEXT,
    "estilo" TEXT NOT NULL,
    "etapa" TEXT NOT NULL DEFAULT 'mapeando',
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

-- CreateTable
CREATE TABLE "MensagemTrilha" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "trilhaId" TEXT NOT NULL,
    "papel" TEXT NOT NULL,
    "texto" TEXT NOT NULL DEFAULT '',
    "quiz" TEXT,
    "resposta" INTEGER,
    "etapa" TEXT NOT NULL,
    "conceito" TEXT,
    "concluiu" BOOLEAN NOT NULL DEFAULT false,
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MensagemTrilha_trilhaId_fkey" FOREIGN KEY ("trilhaId") REFERENCES "Trilha" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Trilha_bookId_key" ON "Trilha"("bookId");

-- CreateIndex
CREATE INDEX "MensagemTrilha_trilhaId_criadaEm_idx" ON "MensagemTrilha"("trilhaId", "criadaEm");
