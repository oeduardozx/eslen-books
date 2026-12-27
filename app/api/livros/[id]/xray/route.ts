import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { estadoXray, iniciarXray } from "@/lib/xray";

/// O X-Ray do livro (lib/xray.ts).
///
/// GET: os itens, ou em que pé está a geração.
/// POST: faz (ou refaz) o X-Ray pela IA.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return NextResponse.json(await estadoXray(id));
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const livro = await prisma.book.findUnique({ where: { id }, select: { id: true } });
  if (!livro) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }
  iniciarXray(id);
  return NextResponse.json(await estadoXray(id), { status: 202 });
}
