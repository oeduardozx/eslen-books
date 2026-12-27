import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

/// Trocar a cor ou escrever a nota de um grifo. Os dois são opcionais; o que
/// não vier fica como está.
const schema = z.object({
  note: z.string().trim().max(4000).nullish(),
  color: z.enum(["amarelo", "verde", "azul", "rosa", "nota"]).optional(),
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
  const { note, color } = dados.data;
  const atualizados = await prisma.highlight.updateMany({
    where: { id },
    data: {
      ...(note !== undefined ? { note: note || null } : {}),
      ...(color ? { color } : {}),
    },
  });

  if (atualizados.count === 0) {
    return NextResponse.json({ erro: "Grifo não encontrado." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const apagados = await prisma.highlight.deleteMany({ where: { id } });

  if (apagados.count === 0) {
    return NextResponse.json({ erro: "Grifo não encontrado." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
