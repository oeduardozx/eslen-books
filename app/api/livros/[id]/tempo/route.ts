import { NextResponse } from "next/server";
import { z } from "zod";
import { hojeIso } from "@/lib/estatisticas";
import { prisma } from "@/lib/prisma";

/// O leitor manda pedaços de tempo lido (no máximo dois minutos por vez).
/// Soma no livro — para a velocidade de leitura — e no dia, para o painel.
const schema = z.object({ segundos: z.number().int().min(1).max(120) });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
  }

  const { id } = await params;
  const { segundos } = dados.data;
  const date = hojeIso();

  const atualizados = await prisma.book.updateMany({
    where: { id },
    data: { segundosLendo: { increment: segundos } },
  });
  if (atualizados.count === 0) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }

  await prisma.readingDay.upsert({
    where: { date },
    create: { date, segundos },
    update: { segundos: { increment: segundos } },
  });

  return NextResponse.json({ ok: true });
}
