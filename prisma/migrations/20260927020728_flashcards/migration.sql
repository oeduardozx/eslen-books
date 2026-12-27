-- CreateTable
CREATE TABLE "Flashcard" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'basica',
    "frente" TEXT NOT NULL,
    "verso" TEXT NOT NULL DEFAULT '',
    "extra" TEXT,
    "pagina" INTEGER,
    "fonte" TEXT,
    "ordem" REAL NOT NULL DEFAULT 0,
    "suspenso" BOOLEAN NOT NULL DEFAULT false,
    "due" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stability" REAL NOT NULL DEFAULT 0,
    "difficulty" REAL NOT NULL DEFAULT 0,
    "elapsedDays" INTEGER NOT NULL DEFAULT 0,
    "scheduledDays" INTEGER NOT NULL DEFAULT 0,
    "learningSteps" INTEGER NOT NULL DEFAULT 0,
    "reps" INTEGER NOT NULL DEFAULT 0,
    "lapses" INTEGER NOT NULL DEFAULT 0,
    "state" INTEGER NOT NULL DEFAULT 0,
    "lastReview" DATETIME,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Flashcard_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RevisaoFlashcard" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cardId" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "nota" INTEGER NOT NULL,
    "state" INTEGER NOT NULL,
    "due" DATETIME NOT NULL,
    "stability" REAL NOT NULL,
    "difficulty" REAL NOT NULL,
    "elapsedDays" INTEGER NOT NULL,
    "lastElapsedDays" INTEGER NOT NULL,
    "scheduledDays" INTEGER NOT NULL,
    "learningSteps" INTEGER NOT NULL,
    "revisadoEm" DATETIME NOT NULL,
    "duracaoMs" INTEGER,
    CONSTRAINT "RevisaoFlashcard_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Flashcard" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Flashcard_bookId_due_idx" ON "Flashcard"("bookId", "due");

-- CreateIndex
CREATE INDEX "RevisaoFlashcard_bookId_revisadoEm_idx" ON "RevisaoFlashcard"("bookId", "revisadoEm");

-- CreateIndex
CREATE INDEX "RevisaoFlashcard_cardId_revisadoEm_idx" ON "RevisaoFlashcard"("cardId", "revisadoEm");
