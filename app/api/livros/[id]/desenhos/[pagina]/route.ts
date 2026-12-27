import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const FRACAO = z.number().min(-0.05).max(1.05);

const TRACO = z.object({
  tipo: z.enum(["caneta", "marca"]),
  cor: z.string().max(40),
  espessura: z.number().min(0.5).max(40),
  pontos: z.array(z.tuple([FRACAO, FRACAO])).min(1).max(5000),
});

const TEXTO = z.object({
  id: z.string().max(40),
  x: FRACAO,
  y: FRACAO,
  texto: z.string().max(2000),
  cor: z.string().max(40),
});

const schema = z.object({
  tracos: z.array(TRACO).max(2000),
  textos: z.array(TEXTO).max(200),
});

/// Grava o desenho inteiro de uma página. Página que ficou vazia sai do
/// banco, para as miniaturas não marcarem desenho que não existe mais.
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string; pagina: string }> },
) {
  const { id, pagina } = await params;
  const numero = Number(pagina);
  if (!Number.isInteger(numero) || numero < 1) {
    return NextResponse.json({ erro: "Página inválida." }, { status: 400 });
  }

  const dados = schema.safeParse(await request.json());
  if (!dados.success) {
    return NextResponse.json({ erro: "Desenho inválido." }, { status: 400 });
  }

  if (!(await prisma.book.findUnique({ where: { id }, select: { id: true } }))) {
    return NextResponse.json({ erro: "Livro não encontrado." }, { status: 404 });
  }

  const vazio = dados.data.tracos.length === 0 && dados.data.textos.length === 0;
  const chave = { bookId_pagina: { bookId: id, pagina: numero } };

  if (vazio) {
    await prisma.desenho.deleteMany({ where: { bookId: id, pagina: numero } });
  } else {
    const json = JSON.stringify(dados.data);
    await prisma.desenho.upsert({
      where: chave,
      create: { bookId: id, pagina: numero, dados: json },
      update: { dados: json },
    });
  }

  return NextResponse.json({ ok: true });
}
