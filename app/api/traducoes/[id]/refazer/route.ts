import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enfileirar } from "@/lib/traducoes";

/// Depois de um erro, põe a tradução de volta na fila. As partes já
/// traduzidas ficam: ela continua de onde parou.
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const traducao = await prisma.traducao.findUnique({ where: { id }, select: { estado: true } });
  if (!traducao) {
    return NextResponse.json({ erro: "Tradução não encontrada." }, { status: 404 });
  }
  if (traducao.estado === "traduzindo") return NextResponse.json({ ok: true });

  await prisma.traducao.update({
    where: { id },
    data: { estado: "traduzindo", erro: null },
  });
  enfileirar(id);
  return NextResponse.json({ ok: true });
}
