import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const categorias = await prisma.categoria.findMany({
    orderBy: [{ ordem: "asc" }, { criadaEm: "asc" }],
    select: { id: true, nome: true, ordem: true },
  });
  return NextResponse.json(categorias);
}

const schema = z.object({ nome: z.string().trim().min(1).max(60) });

/// Cria uma categoria no fim da lista. Nome repetido (sem ligar para
/// maiúsculas) devolve a que já existe, em vez de erro.
export async function POST(request: Request) {
  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Dê um nome à categoria." }, { status: 400 });
  }
  const nome = dados.data.nome;

  const todas = await prisma.categoria.findMany({ select: { id: true, nome: true, ordem: true } });
  const igual = todas.find((c) => c.nome.toLowerCase() === nome.toLowerCase());
  if (igual) return NextResponse.json(igual);

  const ultima = Math.max(0, ...todas.map((c) => c.ordem));
  const categoria = await prisma.categoria.create({
    data: { nome, ordem: ultima + 1 },
    select: { id: true, nome: true, ordem: true },
  });
  return NextResponse.json(categoria, { status: 201 });
}
