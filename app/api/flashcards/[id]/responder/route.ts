import { NextResponse } from "next/server";
import type { Grade } from "ts-fsrs";
import { z } from "zod";
import { agendador, doFsrs, paraCartao, paraFsrs } from "@/lib/flashcards";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  nota: z.number().int().min(1).max(4),
  duracaoMs: z.number().int().min(0).max(3_600_000).optional(),
});

/// Grava a resposta: o FSRS calcula quando o cartão volta, e a revisão fica
/// guardada com o estado de antes (para desfazer).
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json().catch(() => ({})));
  if (!dados.success) {
    return NextResponse.json({ erro: "Resposta inválida." }, { status: 400 });
  }
  const { id } = await params;
  const atual = await prisma.flashcard.findUnique({ where: { id } });
  if (!atual) return NextResponse.json({ erro: "Cartão não encontrado." }, { status: 404 });

  const agora = new Date();
  const { card, log } = agendador.next(paraFsrs(atual), agora, dados.data.nota as Grade);

  const [atualizado] = await prisma.$transaction([
    prisma.flashcard.update({ where: { id }, data: doFsrs(card) }),
    prisma.revisaoFlashcard.create({
      data: {
        cardId: id,
        bookId: atual.bookId,
        nota: log.rating,
        state: log.state,
        due: log.due,
        stability: log.stability,
        difficulty: log.difficulty,
        elapsedDays: log.elapsed_days,
        lastElapsedDays: log.last_elapsed_days,
        scheduledDays: log.scheduled_days,
        learningSteps: log.learning_steps,
        revisadoEm: log.review,
        duracaoMs: dados.data.duracaoMs ?? null,
      },
    }),
  ]);
  return NextResponse.json(paraCartao(atualizado));
}
