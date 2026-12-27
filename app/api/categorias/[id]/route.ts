import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  nome: z.string().trim().min(1).max(60).optional(),
  ordem: z.number().finite().optional(),
});

/// Renomear ou mudar a posição da seção.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
  }
  const { id } = await params;

  if (dados.data.nome) {
    const outra = await prisma.categoria.findFirst({
      where: { nome: dados.data.nome, NOT: { id } },
    });
    if (outra) {
      return NextResponse.json(
        { erro: "Já existe uma categoria com esse nome." },
        { status: 409 },
      );
    }
  }

  const atualizadas = await prisma.categoria.updateMany({
    where: { id },
    data: dados.data,
  });
  if (atualizadas.count === 0) {
    return NextResponse.json({ erro: "Categoria não encontrada." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

/// Apagar a categoria não apaga livro nenhum: eles voltam para o topo, sem
/// categoria.
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await prisma.book.updateMany({ where: { categoriaId: id }, data: { categoriaId: null } });
  const apagadas = await prisma.categoria.deleteMany({ where: { id } });
  if (apagadas.count === 0) {
    return NextResponse.json({ erro: "Categoria não encontrada." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
