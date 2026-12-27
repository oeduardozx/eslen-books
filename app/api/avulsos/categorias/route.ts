import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const schema = z.object({ nome: z.string().trim().min(1).max(40) });

export async function POST(request: Request) {
  const dados = schema.safeParse(await request.json().catch(() => ({})));
  if (!dados.success) {
    return NextResponse.json({ erro: "Nome inválido." }, { status: 400 });
  }
  const { nome } = dados.data;
  const existente = await prisma.categoriaArtigo.findUnique({ where: { nome } });
  if (existente) return NextResponse.json(existente);
  const maior = await prisma.categoriaArtigo.aggregate({ _max: { ordem: true } });
  const categoria = await prisma.categoriaArtigo.create({
    data: { nome, ordem: (maior._max.ordem ?? 0) + 1 },
  });
  return NextResponse.json(categoria, { status: 201 });
}
