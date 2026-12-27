import { NextResponse } from "next/server";
import { z } from "zod";
import { estadoFluido, iniciarFluido } from "@/lib/fluido";
import { prisma } from "@/lib/prisma";

/// O e-book de um PDF (lib/fluido.ts).
///
/// GET: em que pé está, e o id do e-book quando ele já existe.
/// POST: faz o e-book — ou refaz, por cima do que já existe. Com
/// `{ corrigir: true }`, a IA revisa o português antes.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return NextResponse.json(await estadoFluido(id));
}

const Pedido = z.object({ corrigir: z.boolean().optional() });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const livro = await prisma.book.findUnique({ where: { id }, select: { format: true } });
  if (!livro) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }
  if (livro.format !== "PDF") {
    return NextResponse.json({ erro: "O e-book sai de um PDF." }, { status: 400 });
  }
  const pedido = Pedido.safeParse(await request.json().catch(() => ({})));
  iniciarFluido(id, pedido.success && pedido.data.corrigir === true);
  return NextResponse.json(await estadoFluido(id), { status: 202 });
}
