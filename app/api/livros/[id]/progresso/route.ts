import { NextResponse } from "next/server";
import { z } from "zod";
import { registrarDiaDeLeitura } from "@/lib/estatisticas";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  location: z.string().max(500).nullable().optional(),
  percent: z.number().min(0).max(1).optional(),
  totalPages: z.number().int().positive().optional(),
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
  const livro = await prisma.book.findUnique({ where: { id } });
  if (!livro) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }

  const { percent } = dados.data;

  // A situação acompanha a leitura sozinha; quem quiser ajusta na estante.
  let status = livro.status;
  let finishedAt = livro.finishedAt;

  if (percent !== undefined && percent >= 0.99) {
    if (status !== "lido") {
      status = "lido";
      finishedAt = new Date();
    }
  } else if (percent !== undefined && percent > 0 && status === "quero_ler") {
    status = "lendo";
  }

  await prisma.book.update({
    where: { id },
    data: { ...dados.data, status, finishedAt, lastReadAt: new Date() },
  });

  await registrarDiaDeLeitura();

  return NextResponse.json({ ok: true });
}
