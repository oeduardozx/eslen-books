import { NextResponse } from "next/server";
import { z } from "zod";
import { agendador, doFsrs, paraCartao, paraFsrs } from "@/lib/flashcards";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  frente: z.string().trim().min(1).max(2000).optional(),
  verso: z.string().trim().max(2000).optional(),
  extra: z.string().trim().max(2000).nullable().optional(),
  suspenso: z.boolean().optional(),
  /// Volta a ser novo, como se nunca tivesse sido revisado.
  esquecer: z.literal(true).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json().catch(() => ({})));
  if (!dados.success) {
    return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
  }
  const { id } = await params;
  const atual = await prisma.flashcard.findUnique({ where: { id } });
  if (!atual) return NextResponse.json({ erro: "Cartão não encontrado." }, { status: 404 });

  const { esquecer, extra, ...resto } = dados.data;
  if (
    atual.tipo === "lacuna" &&
    resto.frente !== undefined &&
    !/\{\{[\s\S]+?\}\}/.test(resto.frente)
  ) {
    return NextResponse.json(
      { erro: "Na lacuna, ponha entre {{ }} o trecho que deve sumir." },
      { status: 400 },
    );
  }
  const cartao = await prisma.flashcard.update({
    where: { id },
    data: {
      ...resto,
      ...(extra !== undefined ? { extra: extra || null } : {}),
      ...(esquecer
        ? doFsrs(agendador.forget(paraFsrs(atual), new Date(), true).card)
        : {}),
    },
  });
  return NextResponse.json(paraCartao(cartao));
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await prisma.flashcard.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
