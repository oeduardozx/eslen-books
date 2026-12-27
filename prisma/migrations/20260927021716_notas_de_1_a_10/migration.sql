-- AlterTable
ALTER TABLE "ArtigoAvulso" ADD COLUMN "nota" INTEGER;

-- As notas de livro eram estrelas de 1 a 5; na escala de 1 a 10, dobram.
UPDATE "Book" SET "rating" = "rating" * 2 WHERE "rating" IS NOT NULL;
