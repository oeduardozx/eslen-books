import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  location: z.string().min(1).max(500),
  label: z.string().trim().max(200).nullish(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const marcadores = await prisma.bookmark.findMany({
    where: { bookId: id },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(marcadores);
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

  const marcador = await prisma.bookmark.create({
    data: {
      bookId: id,
      location: dados.data.location,
      label: dados.data.label ?? null,
    },
  });

  return NextResponse.json(marcador, { status: 201 });
}
