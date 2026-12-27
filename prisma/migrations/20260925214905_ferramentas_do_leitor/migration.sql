-- CreateTable
CREATE TABLE "Desenho" (
    "bookId" TEXT NOT NULL,
    "pagina" INTEGER NOT NULL,
    "dados" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("bookId", "pagina"),
    CONSTRAINT "Desenho_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MensagemParceiro" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookId" TEXT NOT NULL,
    "papel" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "contexto" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MensagemParceiro_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book" ("id") ON DELETE CASCADE ON UPDATE CASCADE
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
    "parceiroSessao" TEXT
);
INSERT INTO "new_Book" ("addedAt", "author", "coverPath", "description", "favorite", "filePath", "fileSize", "finishedAt", "format", "id", "isbn", "language", "lastReadAt", "location", "percent", "publishedAt", "publisher", "rating", "status", "title", "totalPages") SELECT "addedAt", "author", "coverPath", "description", "favorite", "filePath", "fileSize", "finishedAt", "format", "id", "isbn", "language", "lastReadAt", "location", "percent", "publishedAt", "publisher", "rating", "status", "title", "totalPages" FROM "Book";
DROP TABLE "Book";
ALTER TABLE "new_Book" RENAME TO "Book";
CREATE INDEX "Book_status_idx" ON "Book"("status");
CREATE INDEX "Book_lastReadAt_idx" ON "Book"("lastReadAt");
CREATE TABLE "new_Highlight" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookId" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "note" TEXT,
    "color" TEXT NOT NULL DEFAULT 'amarelo',
    "rects" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revisarEm" DATETIME,
    "intervalo" INTEGER NOT NULL DEFAULT 0,
    "revisoes" INTEGER NOT NULL DEFAULT 0,
    "ultimaRevisao" DATETIME,
    CONSTRAINT "Highlight_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Highlight" ("bookId", "color", "createdAt", "id", "location", "note", "texto") SELECT "bookId", "color", "createdAt", "id", "location", "note", "texto" FROM "Highlight";
DROP TABLE "Highlight";
ALTER TABLE "new_Highlight" RENAME TO "Highlight";
CREATE INDEX "Highlight_bookId_idx" ON "Highlight"("bookId");
CREATE INDEX "Highlight_revisarEm_idx" ON "Highlight"("revisarEm");
CREATE TABLE "new_ReadingDay" (
    "date" TEXT NOT NULL PRIMARY KEY,
    "segundos" INTEGER NOT NULL DEFAULT 0
);
INSERT INTO "new_ReadingDay" ("date") SELECT "date" FROM "ReadingDay";
DROP TABLE "ReadingDay";
ALTER TABLE "new_ReadingDay" RENAME TO "ReadingDay";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "MensagemParceiro_bookId_createdAt_idx" ON "MensagemParceiro"("bookId", "createdAt");
