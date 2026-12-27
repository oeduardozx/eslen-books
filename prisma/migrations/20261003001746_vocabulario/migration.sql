-- CreateTable
CREATE TABLE "Vocabulo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookId" TEXT NOT NULL,
    "palavra" TEXT NOT NULL,
    "frase" TEXT,
    "location" TEXT,
    "definicao" TEXT,
    "cartaoId" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Vocabulo_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Vocabulo_bookId_criadoEm_idx" ON "Vocabulo"("bookId", "criadoEm");

-- CreateIndex
CREATE UNIQUE INDEX "Vocabulo_bookId_palavra_key" ON "Vocabulo"("bookId", "palavra");
