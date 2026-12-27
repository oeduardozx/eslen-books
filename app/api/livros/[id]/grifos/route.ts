import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const COR = z.enum(["amarelo", "verde", "azul", "rosa", "nota"]);

/// Um retângulo do grifo no PDF: `[x, y, largura, altura]` em frações da
/// página. Um grifo de várias linhas tem um por linha.
const RETANGULO = z.tuple([
  z.number().min(0).max(1),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
  z.number().min(0).max(1),
]);

const schema = z.object({
  location: z.string().min(1).max(500),
  texto: z.string().trim().min(1).max(4000),
  note: z.string().trim().max(4000).nullish(),
  color: COR.optional(),
  rects: z.array(RETANGULO).min(1).max(200).optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const grifos = await prisma.highlight.findMany({
    where: { bookId: id },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(grifos);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
  }

  const { id } = await params;
  if (!(await prisma.book.findUnique({ where: { id } }))) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }

  const grifo = await prisma.highlight.create({
    data: {
      bookId: id,
      location: dados.data.location,
      texto: dados.data.texto,
      note: dados.data.note || null,
      color: dados.data.color ?? "amarelo",
      rects: dados.data.rects ? JSON.stringify(dados.data.rects) : null,
    },
  });

  return NextResponse.json(grifo, { status: 201 });
}
