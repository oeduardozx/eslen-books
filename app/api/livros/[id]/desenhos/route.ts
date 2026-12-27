import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/// Todos os desenhos do livro, uma entrada por página que tem algum.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const desenhos = await prisma.desenho.findMany({
    where: { bookId: id },
    select: { pagina: true, dados: true },
    orderBy: { pagina: "asc" },
  });
  return NextResponse.json(
    desenhos.map((d) => ({ pagina: d.pagina, dados: JSON.parse(d.dados) })),
  );
}
