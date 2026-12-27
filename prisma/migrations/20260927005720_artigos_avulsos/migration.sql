-- CreateTable
CREATE TABLE "ArtigoAvulso" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "titulo" TEXT NOT NULL,
    "resumo" TEXT,
    "conteudo" TEXT NOT NULL DEFAULT '',
    "origem" TEXT NOT NULL DEFAULT 'escrito',
    "original" TEXT,
    "fonteUrl" TEXT,
    "autor" TEXT,
    "duracao" INTEGER,
    "idiomaOriginal" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'pronto',
    "erro" TEXT,
    "progresso" REAL NOT NULL DEFAULT 0,
    "lidoEm" DATETIME,
    "abertoEm" DATETIME,
    "favorito" BOOLEAN NOT NULL DEFAULT false,
    "categoriaId" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" DATETIME NOT NULL,
    CONSTRAINT "ArtigoAvulso_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "CategoriaArtigo" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CategoriaArtigo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "ordem" REAL NOT NULL DEFAULT 0,
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "ArtigoAvulso_categoriaId_idx" ON "ArtigoAvulso"("categoriaId");

-- CreateIndex
CREATE INDEX "ArtigoAvulso_criadoEm_idx" ON "ArtigoAvulso"("criadoEm");

-- CreateIndex
CREATE UNIQUE INDEX "CategoriaArtigo_nome_key" ON "CategoriaArtigo"("nome");
