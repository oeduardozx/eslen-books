import { NextResponse } from "next/server";
import type { Grade, ReviewLog, State } from "ts-fsrs";
import { agendador, doFsrs, paraCartao, paraFsrs } from "@/lib/flashcards";
import { prisma } from "@/lib/prisma";

/// Desfaz a última resposta do cartão (Ctrl+Z na revisão): o FSRS volta o
/// cartão ao estado de antes, pela própria revisão guardada.
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const [atual, ultima] = await Promise.all([
    prisma.flashcard.findUnique({ where: { id } }),
    prisma.revisaoFlashcard.findFirst({ where: { cardId: id }, orderBy: { revisadoEm: "desc" } }),
  ]);
  if (!atual || !ultima) {
    return NextResponse.json({ erro: "Nada para desfazer." }, { status: 404 });
  }

  const log: ReviewLog = {
    rating: ultima.nota as Grade,
    state: ultima.state as State,
    due: ultima.due,
    stability: ultima.stability,
    difficulty: ultima.difficulty,
    elapsed_days: ultima.elapsedDays,
    last_elapsed_days: ultima.lastElapsedDays,
    scheduled_days: ultima.scheduledDays,
    learning_steps: ultima.learningSteps,
    review: ultima.revisadoEm,
  };
  const anterior = agendador.rollback(paraFsrs(atual), log);

  const [atualizado] = await prisma.$transaction([
    prisma.flashcard.update({ where: { id }, data: doFsrs(anterior) }),
    prisma.revisaoFlashcard.delete({ where: { id: ultima.id } }),
  ]);
  return NextResponse.json(paraCartao(atualizado));
}
