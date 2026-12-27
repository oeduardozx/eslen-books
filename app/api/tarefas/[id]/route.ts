import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/// Dispensar o aviso de uma tarefa que deu erro (ou terminou).
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await prisma.tarefaEstudo.deleteMany({ where: { id, NOT: { estado: "rodando" } } });
  return NextResponse.json({ ok: true });
}
