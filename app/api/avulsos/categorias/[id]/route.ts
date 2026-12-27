import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  nome: z.string().trim().min(1).max(40).optional(),
  ordem: z.number().optional(),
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
  try {
    await prisma.categoriaArtigo.update({ where: { id }, data: dados.data });
  } catch {
    return NextResponse.json({ erro: "Já existe uma categoria com esse nome." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

/// Apagar a categoria não apaga os artigos: eles ficam sem categoria.
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await prisma.categoriaArtigo.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
