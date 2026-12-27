-- CreateTable
CREATE TABLE "Traducao" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "titulo" TEXT,
    "tamanho" INTEGER NOT NULL DEFAULT 0,
    "paginas" INTEGER NOT NULL DEFAULT 0,
    "feitas" INTEGER NOT NULL DEFAULT 0,
    "estado" TEXT NOT NULL DEFAULT 'traduzindo',
    "erro" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" DATETIME NOT NULL
);
