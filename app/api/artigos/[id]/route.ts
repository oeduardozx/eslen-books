import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const artigo = await prisma.artigo.findUnique({ where: { id } });
  if (!artigo) {
    return NextResponse.json({ erro: "Artigo não encontrado." }, { status: 404 });
  }
  return NextResponse.json(artigo);
}

const schema = z.object({
  titulo: z.string().trim().min(1).max(200).optional(),
  conteudo: z.string().max(400_000).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
  }
  const { id } = await params;
  const atualizados = await prisma.artigo.updateMany({ where: { id }, data: dados.data });
  if (atualizados.count === 0) {
    return NextResponse.json({ erro: "Artigo não encontrado." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await prisma.artigo.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
