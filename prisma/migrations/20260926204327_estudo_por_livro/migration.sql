-- CreateTable
CREATE TABLE "Artigo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "conteudo" TEXT NOT NULL DEFAULT '',
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" DATETIME NOT NULL,
    CONSTRAINT "Artigo_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MapaMental" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "fonte" TEXT NOT NULL,
    "markdown" TEXT NOT NULL,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MapaMental_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Questionario" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "fonte" TEXT NOT NULL,
    "perguntas" TEXT NOT NULL,
    "respostas" TEXT,
    "acertos" INTEGER,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Questionario_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TarefaEstudo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "fonte" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'rodando',
    "erro" TEXT,
    "resultadoId" TEXT,
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TarefaEstudo_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Artigo_bookId_idx" ON "Artigo"("bookId");

-- CreateIndex
CREATE INDEX "MapaMental_bookId_idx" ON "MapaMental"("bookId");

-- CreateIndex
CREATE INDEX "Questionario_bookId_idx" ON "Questionario"("bookId");

-- CreateIndex
CREATE INDEX "TarefaEstudo_bookId_criadaEm_idx" ON "TarefaEstudo"("bookId", "criadaEm");
