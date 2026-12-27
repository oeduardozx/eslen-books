import { NextResponse } from "next/server";
import { z } from "zod";
import { corrigirResposta, type Pergunta } from "@/lib/estudo";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const q = await prisma.questionario.findUnique({ where: { id } });
  if (!q) {
    return NextResponse.json({ erro: "Questionário não encontrado." }, { status: 404 });
  }
  return NextResponse.json({
    ...q,
    perguntas: JSON.parse(q.perguntas),
    respostas: q.respostas ? JSON.parse(q.respostas) : [],
  });
}

const resposta = z.object({
  resposta: z.union([z.number().int(), z.string().max(4000)]).nullable(),
  nota: z.enum(["certo", "quase", "errado"]).nullable().optional(),
  comentario: z.string().max(2000).nullable().optional(),
});

const schema = z.object({
  respostas: z.array(resposta).max(50),
  acertos: z.number().int().min(0).nullable().optional(),
});

/// Guarda o andamento: as respostas dadas até agora e, no fim, os acertos.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
  }
  const { id } = await params;
  await prisma.questionario.updateMany({
    where: { id },
    data: {
      respostas: JSON.stringify(dados.data.respostas),
      ...(dados.data.acertos !== undefined ? { acertos: dados.data.acertos } : {}),
    },
  });
  return NextResponse.json({ ok: true });
}

/// Corrige uma resposta aberta com a IA.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = z
    .object({ indice: z.number().int().min(0), resposta: z.string().trim().min(1).max(4000) })
    .safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Escreva uma resposta primeiro." }, { status: 400 });
  }
  const { id } = await params;
  const q = await prisma.questionario.findUnique({
    where: { id },
    include: { book: { select: { title: true, author: true } } },
  });
  if (!q) {
    return NextResponse.json({ erro: "Questionário não encontrado." }, { status: 404 });
  }
  const pergunta = (JSON.parse(q.perguntas) as Pergunta[])[dados.data.indice];
  if (!pergunta || pergunta.tipo !== "aberta") {
    return NextResponse.json({ erro: "Pergunta não encontrada." }, { status: 404 });
  }
  try {
    const correcao = await corrigirResposta(q.book, pergunta, dados.data.resposta);
    return NextResponse.json(correcao);
  } catch (e) {
    return NextResponse.json(
      { erro: e instanceof Error ? e.message : "Não deu para corrigir agora." },
      { status: 502 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await prisma.questionario.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
