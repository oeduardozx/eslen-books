-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ArtigoAvulso" (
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
    "nota" INTEGER,
    "ordem" REAL NOT NULL DEFAULT 0,
    "categoriaId" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" DATETIME NOT NULL,
    CONSTRAINT "ArtigoAvulso_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "CategoriaArtigo" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ArtigoAvulso" ("abertoEm", "atualizadoEm", "autor", "categoriaId", "conteudo", "criadoEm", "duracao", "erro", "estado", "favorito", "fonteUrl", "id", "idiomaOriginal", "lidoEm", "nota", "origem", "original", "progresso", "resumo", "titulo") SELECT "abertoEm", "atualizadoEm", "autor", "categoriaId", "conteudo", "criadoEm", "duracao", "erro", "estado", "favorito", "fonteUrl", "id", "idiomaOriginal", "lidoEm", "nota", "origem", "original", "progresso", "resumo", "titulo" FROM "ArtigoAvulso";
DROP TABLE "ArtigoAvulso";
ALTER TABLE "new_ArtigoAvulso" RENAME TO "ArtigoAvulso";
CREATE INDEX "ArtigoAvulso_categoriaId_idx" ON "ArtigoAvulso"("categoriaId");
CREATE INDEX "ArtigoAvulso_criadoEm_idx" ON "ArtigoAvulso"("criadoEm");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- A ordem de hoje (mais novo primeiro) vira o ponto de partida.
UPDATE "ArtigoAvulso" SET "ordem" = (
  SELECT COUNT(*) FROM "ArtigoAvulso" AS b WHERE b."criadoEm" > "ArtigoAvulso"."criadoEm"
);
