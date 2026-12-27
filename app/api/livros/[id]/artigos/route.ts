import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const schema = z.object({ titulo: z.string().trim().min(1).max(200).default("Sem título") });

/// Artigo novo, em branco, para a pessoa escrever.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json().catch(() => ({})));
  if (!dados.success) {
    return NextResponse.json({ erro: "Título inválido." }, { status: 400 });
  }
  const { id } = await params;
  if (!(await prisma.book.findUnique({ where: { id }, select: { id: true } }))) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }
  const artigo = await prisma.artigo.create({
    data: { bookId: id, titulo: dados.data.titulo },
  });
  return NextResponse.json(artigo, { status: 201 });
}
