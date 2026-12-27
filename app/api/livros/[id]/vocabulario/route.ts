import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

/// O Vocabulário do livro: as palavras consultadas no dicionário durante a
/// leitura, com a frase em que estavam.
///
/// GET: a lista, da mais recente para a mais antiga.
/// POST: guarda (ou atualiza) uma palavra — o leitor chama ao abrir o
/// dicionário e de novo quando a definição chega.
/// PATCH: `{ id }` faz o flashcard da palavra (frente: a palavra; verso: a
/// definição; a frase do livro vem junto, depois da resposta).
/// DELETE: `?id=` tira da lista.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const palavras = await prisma.vocabulo.findMany({
    where: { bookId: id },
    orderBy: { criadoEm: "desc" },
  });
  return NextResponse.json(palavras);
}

const nova = z.object({
  palavra: z.string().trim().min(1).max(60),
  frase: z.string().trim().max(600).nullish(),
  location: z.string().trim().max(500).nullish(),
  definicao: z.string().trim().max(600).nullish(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = nova.safeParse(await request.json().catch(() => ({})));
  if (!dados.success) {
    return NextResponse.json({ erro: "Palavra inválida." }, { status: 400 });
  }
  const { id } = await params;
  const { palavra, frase, location, definicao } = dados.data;
  const chave = palavra.toLowerCase();
  // Só o que veio: a segunda chamada (com a definição) não apaga a frase.
  const campos = {
    ...(frase ? { frase } : {}),
    ...(location ? { location } : {}),
    ...(definicao ? { definicao } : {}),
  };
  const vocabulo = await prisma.vocabulo.upsert({
    where: { bookId_palavra: { bookId: id, palavra: chave } },
    create: { bookId: id, palavra: chave, ...campos },
    update: campos,
  });
  return NextResponse.json(vocabulo, { status: 201 });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const corpo = z.object({ id: z.string().min(1) }).safeParse(await request.json().catch(() => ({})));
  if (!corpo.success) {
    return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });
  }
  const vocabulo = await prisma.vocabulo.findFirst({ where: { id: corpo.data.id, bookId: id } });
  if (!vocabulo) {
    return NextResponse.json({ erro: "Palavra não encontrada." }, { status: 404 });
  }
  if (vocabulo.cartaoId) return NextResponse.json(vocabulo);

  const maior = await prisma.flashcard.aggregate({ where: { bookId: id }, _max: { ordem: true } });
  const cartao = await prisma.flashcard.create({
    data: {
      bookId: id,
      tipo: "basica",
      frente: `O que quer dizer “${vocabulo.palavra}”?`,
      verso: vocabulo.definicao ?? "Veja no dicionário.",
      // A frase do livro aparece depois da resposta, no post-it.
      extra: vocabulo.frase ? `No livro: “${vocabulo.frase}”` : null,
      fonte: "Vocabulário",
      ordem: (maior._max.ordem ?? 0) + 1,
    },
  });
  const atualizado = await prisma.vocabulo.update({
    where: { id: vocabulo.id },
    data: { cartaoId: cartao.id },
  });
  return NextResponse.json(atualizado);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const vid = new URL(request.url).searchParams.get("id");
  if (!vid) return NextResponse.json({ erro: "Falta o id." }, { status: 400 });
  await prisma.vocabulo.deleteMany({ where: { id: vid, bookId: id } });
  return new NextResponse(null, { status: 204 });
}
