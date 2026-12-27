-- CreateTable
CREATE TABLE "Categoria" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "ordem" REAL NOT NULL DEFAULT 0,
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Book" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "format" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "coverPath" TEXT,
    "language" TEXT,
    "publisher" TEXT,
    "isbn" TEXT,
    "description" TEXT,
    "publishedAt" TEXT,
    "location" TEXT,
    "percent" REAL NOT NULL DEFAULT 0,
    "totalPages" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'quero_ler',
    "favorite" BOOLEAN NOT NULL DEFAULT false,
    "rating" INTEGER,
    "addedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReadAt" DATETIME,
    "finishedAt" DATETIME,
    "segundosLendo" INTEGER NOT NULL DEFAULT 0,
    "parceiroSessao" TEXT,
    "ordem" REAL NOT NULL DEFAULT 0,
    "categoriaId" TEXT,
    CONSTRAINT "Book_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "Categoria" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Book" ("addedAt", "author", "coverPath", "description", "favorite", "filePath", "fileSize", "finishedAt", "format", "id", "isbn", "language", "lastReadAt", "location", "parceiroSessao", "percent", "publishedAt", "publisher", "rating", "segundosLendo", "status", "title", "totalPages") SELECT "addedAt", "author", "coverPath", "description", "favorite", "filePath", "fileSize", "finishedAt", "format", "id", "isbn", "language", "lastReadAt", "location", "parceiroSessao", "percent", "publishedAt", "publisher", "rating", "segundosLendo", "status", "title", "totalPages" FROM "Book";
DROP TABLE "Book";
ALTER TABLE "new_Book" RENAME TO "Book";
CREATE INDEX "Book_status_idx" ON "Book"("status");
CREATE INDEX "Book_lastReadAt_idx" ON "Book"("lastReadAt");
CREATE INDEX "Book_categoriaId_idx" ON "Book"("categoriaId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Categoria_nome_key" ON "Categoria"("nome");
