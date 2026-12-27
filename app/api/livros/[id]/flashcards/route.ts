import { NextResponse } from "next/server";
import { z } from "zod";
import { baralho } from "@/lib/flashcards-banco";
import { paraCartao } from "@/lib/flashcards";
import { prisma } from "@/lib/prisma";

/// O baralho do livro: todos os cartões e o que é pra hoje.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return NextResponse.json(await baralho(id));
}

const schema = z.object({
  tipo: z.enum(["basica", "lacuna"]),
  frente: z.string().trim().min(1).max(2000),
  verso: z.string().trim().max(2000).default(""),
  extra: z.string().trim().max(2000).nullish(),
  pagina: z.number().int().min(1).nullish(),
});

/// Cartão escrito à mão. Entra no fim da fila dos novos.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json().catch(() => ({})));
  if (!dados.success) {
    return NextResponse.json({ erro: "Cartão inválido." }, { status: 400 });
  }
  const { id } = await params;
  const d = dados.data;
  if (d.tipo === "lacuna" && !/\{\{[\s\S]+?\}\}/.test(d.frente)) {
    return NextResponse.json(
      { erro: "Na lacuna, ponha entre {{ }} o trecho que deve sumir." },
      { status: 400 },
    );
  }
  if (d.tipo === "basica" && !d.verso) {
    return NextResponse.json({ erro: "Falta a resposta." }, { status: 400 });
  }
  const maior = await prisma.flashcard.aggregate({ where: { bookId: id }, _max: { ordem: true } });
  const cartao = await prisma.flashcard.create({
    data: {
      bookId: id,
      tipo: d.tipo,
      frente: d.frente,
      verso: d.verso,
      extra: d.extra || null,
      pagina: d.pagina ?? null,
      fonte: "Escrito por você",
      ordem: (maior._max.ordem ?? 0) + 1,
    },
  });
  return NextResponse.json(paraCartao(cartao), { status: 201 });
}
